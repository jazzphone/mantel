"""The Dishwasher: what it is doing, read from its watts, and its Done held until someone clears it (phase 39,
docs/phase39/DISHWASHER.md; the rules are hk_core/dishwasher.py and hk_core/power_runs.py).

* WATCHED HERE: ``overlay`` runs ahead of the sessions on every batch of states. Each dishwasher -- Accessories ->
  Dishwasher's list (settings.features.dishwasher), else the one found (hk_core.dishwasher.found) -- has a power_runs.Watch
  fed every sample of its watts, and ticked by a clock (a sensor reports only changes: an end is seen by the clock).
* RUNS KEPT in the `dishwasher_runs` table, so the usual length (time left) survives a restart; at start, and when a
  dishwasher is first watched, its watts' recorder history is replayed (the days since the last run kept, ten at most), so
  a run going on through a restart is the same run and a new house knows its usual run on day one.
* DONE, HELD as Laundry's is (held_done.py, the `dishwasher_done` table): a run that ended is Done, dated at its end, until
  the Clear key (script.dishwasher_done_clear {dishwasher}, through the gateway, for everyone), the next run, or Clear After
  hours (features.dishwasher_clear; 0 is until cleared).
* SHARED as Mantel's own ``sensor.hk_dishwasher``, its attribute `dishwashers` {id: {state, phase, start, ends, left,
  usual, kwh, done, last, runs, trace}}: the block, the sheet, the room's tile and the chip all read that one state.
  Published when what it says changes -- a phase, a minute of the trace -- never for every sample.
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any, Callable

from aiohttp import web

from hk_core import dishwasher as D
from hk_core import power_runs as P
from hk_core import runs as RUNS

from .held_done import HeldDone

log = logging.getLogger("mantel.dishwasher")

LOOK_EVERY = 5.0        # seconds between ticks of the watches, Clear After, the settings
SEED_DAYS = 10          # the recorder history read for a dishwasher Mantel has no runs of
SEED_AGAIN = 60.0       # seconds before the history is asked for again when Home Assistant couldn't answer (still starting)
KEEP = 50               # runs kept per dishwasher
SHOWN = 5               # runs on the sheet ("Last runs")
SCRIPT = "script." + D.CLEAR


class Runs:
    """The runs seen, one row each (machine_id, start, end, kwh, heats, phases, trace)."""

    def __init__(self, db: Any) -> None:
        self.db = db

    def of(self, machine: str) -> list[dict[str, Any]]:
        rows = self.db.execute("SELECT start, end, kwh, heats, phases, trace FROM dishwasher_runs WHERE machine_id = ? "
                               "ORDER BY start DESC LIMIT ?", (machine, KEEP)).fetchall()
        return [{"start": r[0], "end": r[1], "kwh": r[2], "heats": r[3], "phases": json.loads(r[4] or "{}"),
                 "trace": json.loads(r[5] or "[]")} for r in reversed(rows)]

    def add(self, machine: str, run: dict[str, Any]) -> bool:
        """A run, once (by its start); False when it was already kept."""
        with self.db:
            got = self.db.execute("SELECT 1 FROM dishwasher_runs WHERE machine_id = ? AND ABS(start - ?) < 120",
                                  (machine, run["start"])).fetchone()
            if got:
                return False
            self.db.execute("INSERT INTO dishwasher_runs (machine_id, start, end, kwh, heats, phases, trace) VALUES (?,?,?,?,?,?,?)",
                            (machine, run["start"], run["end"], run.get("kwh"), run.get("heats") or 0,
                             json.dumps(run.get("phases") or {}), json.dumps(run.get("trace") or [])))
            self.db.execute("DELETE FROM dishwasher_runs WHERE machine_id = ? AND start NOT IN (SELECT start FROM dishwasher_runs "
                            "WHERE machine_id = ? ORDER BY start DESC LIMIT ?)", (machine, machine, KEEP))
        return True


class Dishwasher:
    def __init__(self, app: web.Application, hub: Any, clock: Callable[[], float]) -> None:
        self.app, self.hub, self.clock = app, hub, clock
        db = app["store"].db
        self.held = HeldDone(db, "dishwasher_done", log)
        self.runs = Runs(db)
        self.saved: list[dict[str, Any]] = []
        self.hours = D.DEFAULT_CLEAR
        self.settings_version = -1
        self.loads: Any = None
        self.dishwashers: list[dict[str, Any]] = []
        self.watches: dict[str, P.Watch] = {}
        self.kwh_at: dict[str, float | None] = {}   # dishwasher -> its energy sensor's reading when the run started
        self.watched: set[str] = set()
        self.seeded: set[str] = set()
        self.seeding: asyncio.Task | None = None
        self.seed_after = 0.0                       # (no history read before this: the last ask failed)
        self.looking: asyncio.Task | None = None
        self.shown: dict[str, Any] | None = None    # what the sensor said last

    # -- what the house has ------------------------------------------------------------------------------------------
    def _look_settings(self) -> bool:
        try:
            store = self.app["settings"].store
            # ITS VERSION FIRST (2026-12-02): the whole house document read and parsed at every batch of the house's
            # changes, by four overlays, was half of Mantel's busy time; it is read only when it changed
            if (store.version("house", "settings") or 0) == self.settings_version:
                return False
            got = store.get("house", "settings")
            version = got.version if got is not None else 0
            self.settings_version = version
            feats = (dict(got.body).get("features") if got is not None else None) or {}
        except Exception:  # noqa: BLE001 -- no settings yet: as they come
            return False
        try:
            saved = D.dishwashers(feats.get("dishwasher"))
        except D.Invalid:
            saved = []
        hours = feats.get("dishwasher_clear", D.DEFAULT_CLEAR)
        hours = hours if isinstance(hours, int) and not isinstance(hours, bool) and hours in D.CLEAR_AFTER else D.DEFAULT_CLEAR
        changed = saved != self.saved or hours != self.hours
        self.saved, self.hours = saved, hours
        return changed

    def _map(self, changed: set[str]) -> bool:
        """The dishwashers again when the registry or the settings changed, or an entity named for one came or went (never
        on how many states there are: Slow-tablets.md, "The server's side"). True when it looked."""
        reg, states = self.hub.registry, self.hub.store.states
        key = (reg.loads, self.settings_version)
        if key == self.loads and (self.saved or not D.may_find(e for e in changed if e not in self.hub.store.ours)):
            return False
        self.loads = key
        if self.saved:
            found = list(self.saved)
        else:
            devices = {d.get("id"): d for d in (reg.device_entries or []) if d.get("id")}
            found = D.found(reg.entries, devices, states)
        if found == self.dishwashers:
            return False
        self.dishwashers = found
        for d in found:
            w = self.watches.get(d["id"])
            if w is None or (w.on, w.heat) != (float(d["on"]), float(d["heat"])):
                self.watches[d["id"]] = P.Watch(d["on"], d["heat"], self.runs.of(d["id"]))
                self.seeded.discard(d["id"])
        for k in set(self.watches) - {d["id"] for d in found}:
            self.watches.pop(k)
        self.watched = {e for d in found for e in (d.get("power"), d.get("energy"), d.get("leak")) if e}
        return True

    # -- watching it -------------------------------------------------------------------------------------------------
    def _ended(self, d: dict[str, Any], runs: list[dict[str, Any]]) -> None:
        """Runs that ended: kept, and the last one Done (dated at its end)."""
        for run in runs:
            e0, e1 = self.kwh_at.pop(d["id"], None), self._energy(d)
            if e0 is not None and e1 is not None and 0 < e1 - e0 < 10:      # (a reading that never moved says nothing)
                run["kwh"] = round(e1 - e0, 3)
            self.runs.add(d["id"], run)
            log.info("%s: Done (a %d min run, %s kWh)", d["id"], round((run["end"] - run["start"]) / 60), run.get("kwh"))
        if runs:
            self.held.hold(d["id"], runs[-1]["end"], "Done")

    def _energy(self, d: dict[str, Any]) -> float | None:
        st = self.hub.store.states.get(d.get("energy") or "")
        return P.number(st.get("s")) if st else None

    def _feed(self, d: dict[str, Any], now: float) -> None:
        w = self.watches.get(d["id"])
        st = self.hub.store.states.get(d["power"])
        if w is None or st is None:
            return
        was = w.run is not None
        self._after(d, w, was, w.feed(now, st.get("s")))

    def _after(self, d: dict[str, Any], w: P.Watch, was: bool, ended: list[dict[str, Any]]) -> None:
        """What a sample or a tick did: runs that ended kept (Done); a run begun clears Done and notes the energy reading."""
        self._ended(d, ended)
        if w.run is not None and not was:
            self.kwh_at[d["id"]] = self._energy(d)
            if self.held.drop(d["id"]):
                log.info("%s: Done cleared (running again)", d["id"])

    def overlay(self, changed: set[str]) -> set[str]:
        """Ahead of the sessions, on every batch: each sample to its watch, the sensor the screens read kept current."""
        try:
            self._look_settings()
        except Exception:  # noqa: BLE001
            log.debug("dishwasher: the settings' look failed", exc_info=True)
        first = D.SENSOR not in self.hub.store.states
        mapped = self._map(changed)
        if not first and not mapped and not (changed & self.watched) and D.SENSOR not in changed:
            return changed
        now = self.clock()
        for d in self.dishwashers:
            if d["power"] in changed or mapped:
                self._feed(d, now)
        return self._publish(changed, now, force=first or D.SENSOR in changed)

    def tick(self) -> None:
        """The clock: each watch's hold and quiet, Clear After, the settings."""
        now, ended = self.clock(), False
        for d in self.dishwashers:
            w = self.watches.get(d["id"])
            if w is not None:
                was = w.run is not None
                got = w.tick(now)
                ended = ended or bool(got) or (w.run is not None) != was
                self._after(d, w, was, got)
        gone = self.held.expire(self.hours, now)
        if ended or gone or self._look_settings() or self._said(now) != self.shown:
            self.hub.on_change({D.SENSOR})
        if (self.seeding is None or self.seeding.done()) and now >= self.seed_after:
            todo = [d for d in self.dishwashers if d["id"] not in self.seeded]
            if todo and getattr(self.hub, "readproxy", None) is not None:
                self.seeding = asyncio.ensure_future(self.seed(todo))

    def _said(self, now: float) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for d in self.dishwashers:
            w = self.watches.get(d["id"])
            if w is None:
                continue
            st = w.state(now)
            past = w.history[-SHOWN:]
            held = self.held.rows.get(d["id"])
            last = past[-1] if past else None
            out[d["id"]] = {
                "name": d["name"], "state": st["state"], "phase": st["phase"], "start": st["start"],
                "ends": st["ends"], "left": round(st["left"] / 60) if st["left"] is not None else None,
                "usual": st["usual"], "kwh": round(st["kwh"], 2) if st.get("kwh") is not None else None, "heats": st.get("heats"),
                "done": {"since": held["since"]} if held else None,
                "last": {"start": last["start"], "end": last["end"], "minutes": round((last["end"] - last["start"]) / 60),
                         "kwh": last.get("kwh")} if last else None,
                "runs": [{"start": r["start"], "minutes": round((r["end"] - r["start"]) / 60), "kwh": r.get("kwh")}
                         for r in reversed(past)],
                # (the minutes gone by: a minute still filling would change the sensor at every tick)
                "trace": (st.get("trace") or [])[:int(st["elapsed"] // P.BIN)] if st["state"] in ("running", "paused")
                else (last or {}).get("trace") if held else None,
            }
        return out

    def _publish(self, changed: set[str], now: float, force: bool = False) -> set[str]:
        states, ours = self.hub.store.states, self.hub.store.ours
        said = self._said(now)
        if not force and said == self.shown and D.SENSOR in states:
            return changed
        self.shown = said
        first = next(iter(said.values()), None)
        word = "off" if first is None else "done" if first["done"] and first["state"] == "off" else first["phase"] \
            if first["state"] == "running" else first["state"]
        ours.add(D.SENSOR)
        states[D.SENSOR] = {"s": word or "off", "a": {"friendly_name": "Dishwasher", "icon": D.ICON, "plumbing": True,
                                                      "clear_after": self.hours, "dishwashers": said}, "lc": now, "lu": now}
        if SCRIPT not in states:
            ours.add(SCRIPT)
            states[SCRIPT] = {"s": "off", "a": {"friendly_name": "Clear the Dishwasher's Done", "icon": D.ICON, "plumbing": True},
                              "lc": now, "lu": now}
            changed = changed | {SCRIPT}
        return changed | {D.SENSOR}

    # -- the recorder's history ------------------------------------------------------------------------------------------
    async def seed(self, todo: list[dict[str, Any]]) -> None:
        """Each dishwasher's watts since its last kept run (SEED_DAYS at most) replayed: the runs found kept, the watch as
        it stands now (a run going on through a restart goes on)."""
        proxy = self.hub.readproxy
        for d in todo:
            now = float(self.clock())
            kept = self.runs.of(d["id"])
            since = max(now - SEED_DAYS * 86400, (kept[-1]["end"] + 60) if kept else 0)

            def iso(t: float) -> str:
                return datetime.fromtimestamp(t, timezone.utc).isoformat()
            try:
                res = await proxy.request({"type": "history/history_during_period", "start_time": iso(since), "end_time": iso(now),
                                           "entity_ids": [d["power"]], "minimal_response": True, "no_attributes": True,
                                           "significant_changes_only": False}, server_read=True)
            except Exception:  # noqa: BLE001 -- Home Assistant not answering yet: ask again in a minute
                log.debug("dishwasher: no history for %s yet", d["power"], exc_info=True)
                self.seed_after = float(self.clock()) + SEED_AGAIN
                continue
            self.seeded.add(d["id"])
            samples = RUNS.changes((res or {}).get(d["power"])) if isinstance(res, dict) else []
            if not samples or self.watches.get(d["id"]) is None:
                continue
            w, found = P.replay(samples, d["on"], d["heat"], kept, until=now)
            for run in found:
                self.runs.add(d["id"], run)
            cur = self.watches[d["id"]]
            if cur.run is not None and w.run is None:
                w.run, w.under, w.over, w.last = cur.run, cur.under, cur.over, cur.last     # (a run begun while it read)
            self.watches[d["id"]] = w
            log.info("%s: %d runs from the recorder's history; usual %s", d["id"], len(found), P.usual(w.history))
        self.hub.on_change({D.SENSOR})

    # -- clearing it -------------------------------------------------------------------------------------------------
    def clear(self, dishwasher: Any) -> dict[str, Any]:
        out = self.held.clear(dishwasher)
        if out["cleared"]:
            self.hub.on_change({D.SENSOR})
        return out

    def status(self) -> dict[str, Any]:
        return {"clear_after_hours": self.hours, "done": sorted(self.held.rows), "watching": [d["id"] for d in self.dishwashers]}

    async def close(self) -> None:
        for t in (self.looking, self.seeding):
            if t is not None:
                t.cancel()


def register(app: web.Application, hub: Any) -> Dishwasher:
    """``app["dishwasher"]``, and its overlay ahead of the sessions on every batch of states."""
    host = Dishwasher(app, hub, lambda: app["clock"]())
    app["dishwasher"] = host
    hub.overlays.append(host.overlay)

    async def look() -> None:
        while True:
            await asyncio.sleep(LOOK_EVERY)
            try:
                host.tick()
            except Exception:  # noqa: BLE001 -- the next look
                log.debug("dishwasher: a look failed", exc_info=True)

    async def start(_app: web.Application) -> None:
        host.looking = asyncio.ensure_future(look())

    async def stop(_app: web.Application) -> None:
        await host.close()
    app.on_startup.append(start)
    app.on_cleanup.append(stop)
    return host
