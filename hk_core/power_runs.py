"""RUNS FROM A POWER SENSOR: what a machine with no integration is doing, read from its watts (phase 39, 2026-11-30, the
Dishwasher; docs/phase39/DISHWASHER.md). Pure: fed samples, it says when a run starts, which phase it is in, when it pauses
and when it ends; and from the runs it has seen, how long one usually takes.

WHAT THE WATTS SAY (a plain dishwasher's circuit, two weeks of samples: tests/fixtures/dishwasher_watts.json):
  * 0 W off; 7-25 W its panel awake, also between steps inside a run for up to 3 min, and 0 W gaps under 30 s inside one
  * 50-60 W the pump; 900-1,000 W the heater, in four blocks a run; about 6 min of pump after the last heat, then it ends
  * single samples of 77-350 W now and then, alone: no run
So a run STARTS when the watts stay over `on` for HOLD (two samples), dated from the first sample over; it ENDS when they stay
under `on` for QUIET, dated from when they fell (Done shows QUIET later, the length is right). A run that falls quiet well
short of its usual length (under PAUSE_SHARE of it) is PAUSED -- a door opened mid-cycle -- for up to PAUSE_HOLD, and goes on
as the same run if the watts come back. A run under SHORT is none.

PHASES by the watts: HEATING over `heat`; DRYING once the run has had its usual number of heat blocks and isn't heating (the
last heat is the final rinse's, the rest is drying); FILLING in a dip to FILL-`on` W inside a run before that (the panel awake while
the water comes in: the house's water meter saw a fill of about a gallon in each such dip before a heat, 2026-11-28); otherwise
WASHING (the pump, draining). Heat blocks closer than
HEAT_GAP are one (a sensor's unavailable sample or a few seconds of pump between).

THE USUAL RUN: the median of the last USUAL_OF runs' lengths and heat blocks, once there are USUAL_MIN.

A Watch keeps its state as plain data (``to_dict`` / ``from_dict``) so a host can save it; Mantel Server's
features/dishwasher.py feeds it every sample and ticks it on a clock (a sensor reports only changes, so an end is seen by the
clock, not by a sample).
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from statistics import median
from typing import Any

ON = 35                 # W: running above this (a dishwasher's panel is 7-25 W, its pump 50-60)
FILL = 5                # W: a dip inside a run from this to `on` is the water coming in (0 W is a pause in the pump)
HEAT = 400              # W: heating above this (a heater is 800-1,500 W)
HOLD = 45.0             # s over `on` before a run starts (two samples: a lone blip is none)
QUIET = 300.0           # s under `on` before a run ends (a run rests up to 3 min between steps)
SHORT = 180.0           # s: a run shorter than this is none
HEAT_GAP = 90.0         # s: heat blocks closer than this are one
PAUSE_SHARE = 0.7       # a run quiet before this share of its usual length is paused, not done
PAUSE_HOLD = 1200.0     # s a pause waits for the watts to come back before the run is done
USUAL_OF = 10           # the usual run: the median of this many of the last runs
USUAL_MIN = 3           # and needs at least this many
BIN = 60.0              # s: a run's trace, one bin a minute
BINS = 240              # (four hours at most)
PHASES = ("washing", "filling", "heating", "drying")


def number(v: Any) -> float | None:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    return n if n == n and abs(n) != float("inf") else None


def usual(runs: Iterable[Mapping[str, Any]]) -> dict[str, Any] | None:
    """{minutes, seconds, heats, kwh} of a usual run: the median of the last USUAL_OF (newest last), None under USUAL_MIN."""
    done = [r for r in runs if r.get("end") is not None and r.get("start") is not None][-USUAL_OF:]
    if len(done) < USUAL_MIN:
        return None
    secs = median(float(r["end"]) - float(r["start"]) for r in done)
    heats = [int(r.get("heats") or 0) for r in done]
    kwh = [float(r["kwh"]) for r in done if number(r.get("kwh")) is not None]
    return {"seconds": secs, "minutes": round(secs / 60), "heats": int(median(heats)) if heats else 0,
            "kwh": round(median(kwh), 2) if kwh else None}


class Watch:
    """One machine's watts, as samples come: ``feed(t, watts)`` for each, ``tick(now)`` on a clock. Both answer the runs that
    ended then (a list of dicts: start, end, heats, kwh, phases {phase: seconds}); ``state(now)`` says what it is doing."""

    def __init__(self, on: float = ON, heat: float = HEAT, runs: Iterable[Mapping[str, Any]] = ()) -> None:
        self.on, self.heat = float(on), float(heat)
        self.history: list[dict[str, Any]] = [dict(r) for r in runs][-USUAL_OF:]
        self.last: tuple[float, float | None] | None = None    # the latest sample (t, watts; None unavailable)
        self.over: float | None = None      # when the watts went over `on` (a run not yet started)
        self.under: float | None = None     # when the watts fell under `on` inside a run
        self.run: dict[str, Any] | None = None

    # -- kept as plain data ------------------------------------------------------------------------------------------
    def to_dict(self) -> dict[str, Any]:
        return {"on": self.on, "heat": self.heat, "history": self.history, "last": list(self.last) if self.last else None,
                "over": self.over, "under": self.under, "run": self.run}

    @classmethod
    def from_dict(cls, d: Mapping[str, Any]) -> "Watch":
        w = cls(d.get("on", ON), d.get("heat", HEAT), d.get("history") or ())
        last = d.get("last")
        w.last = (float(last[0]), number(last[1])) if isinstance(last, (list, tuple)) and len(last) == 2 else None
        w.over, w.under, w.run = d.get("over"), d.get("under"), d.get("run")
        return w

    # -- the samples ---------------------------------------------------------------------------------------------------
    def feed(self, t: float, watts: Any) -> list[dict[str, Any]]:
        """One sample (the reading holds until the next). Answers the runs that ended."""
        ended = self.tick(t)
        w = number(watts)
        self._hold(t)
        self.last = (t, w)
        if w is None:
            return ended                                     # (unavailable: what was, holds)
        r = self.run
        if w >= self.on:
            if r is None:
                if self.over is None:
                    self.over = t
                elif t - self.over >= HOLD:
                    self._start(self.over, t)
            else:
                self.under = None
                r["filling"] = False
                r.pop("paused", None)
                r.pop("snap", None)
                if w >= self.heat and not r["heating"]:
                    hb = r["heat_blocks"]
                    if hb and t - hb[-1][1] <= HEAT_GAP:
                        hb[-1][1] = t                         # (the same block, after a moment's dip)
                    else:
                        hb.append([t, t])
                r["heating"] = w >= self.heat
        else:
            self.over = None
            if r is not None:
                r["heating"] = False
                r["filling"] = w >= FILL
                if self.under is None:
                    self.under = t
                    # (what the run had when it fell quiet: its account if this is its end, not the quiet after)
                    r["snap"] = {"phases": dict(r["phases"]), "wh": r["wh"], "bins": [list(b) for b in r["bins"]]}
        return ended

    def tick(self, now: float) -> list[dict[str, Any]]:
        """The clock: a run started by its hold, paused or ended by its quiet. Answers the runs that ended."""
        if self.run is None:
            if self.over is not None and self.last is not None and (self.last[1] or 0) >= self.on and now - self.over >= HOLD:
                self._start(self.over, now)
            return []
        self._hold(now)
        if self.under is None or now - self.under < QUIET:
            return []
        r, length = self.run, self.under - self.run["start"]
        u = usual(self.history)
        if u and length < PAUSE_SHARE * u["seconds"] and now - self.under < QUIET + PAUSE_HOLD:
            r["paused"] = self.under
            return []
        return self._end(self.under)

    def _start(self, start: float, now: float) -> None:
        self.run = {"start": start, "heat_blocks": [], "heating": False, "filling": False, "phases": {p: 0.0 for p in PHASES},
                    "at": start, "wh": 0.0, "bins": []}
        self.over, self.under = None, None
        w = self.last[1] if self.last else None
        if w is not None and w >= self.heat:
            self.run["heat_blocks"].append([start, start])
            self.run["heating"] = True
        self._hold(now)

    def _hold(self, t: float) -> None:
        """The held reading's energy and phase from the run's last account to t."""
        r = self.run
        if r is None or t <= r["at"]:
            return
        w = self.last[1] if self.last and self.last[1] is not None else 0.0
        if r["heating"] and r["heat_blocks"]:
            r["heat_blocks"][-1][1] = t
        phase = self._phase_now()
        r["phases"][phase] += t - r["at"]
        r["wh"] += w * (t - r["at"]) / 3600.0
        # the trace: each minute's watt-seconds and its seconds in each phase
        a, bins = r["at"], r["bins"]
        while a < t:
            i = int((a - r["start"]) // BIN)
            if i >= BINS:
                break
            b = min(t, r["start"] + (i + 1) * BIN)
            while len(bins) <= i:
                bins.append([0.0] * (1 + len(PHASES)))
            bins[i][0] += w * (b - a)
            bins[i][1 + PHASES.index(phase)] += b - a
            a = b
        r["at"] = t

    def _end(self, end: float) -> list[dict[str, Any]]:
        r = self.run
        self.run, self.under, self.over = None, None, None
        if r is None or end - r["start"] < SHORT:
            return []
        r.update(r.pop("snap", None) or {})
        done = {"start": r["start"], "end": end, "heats": len(r["heat_blocks"]), "kwh": round(r["wh"] / 1000.0, 3),
                "phases": {k: round(v) for k, v in r["phases"].items()}, "trace": trace(r["bins"])}
        self.history = (self.history + [done])[-USUAL_OF:]
        return [done]

    # -- what it is doing ----------------------------------------------------------------------------------------------
    def _phase_now(self) -> str:
        r = self.run
        if r is None:
            return "washing"
        if r["heating"]:
            return "heating"
        u = usual(self.history)
        if u and u["heats"] and len(r["heat_blocks"]) >= u["heats"]:
            return "drying"
        return "filling" if r.get("filling") else "washing"

    def state(self, now: float) -> dict[str, Any]:
        """{state: off | running | paused | offline, phase, start, elapsed (s), left (s, or None), ends (or None), usual}.

        Unavailable is offline only while no run is going (a run rides over a sensor's moment away)."""
        u = usual(self.history)
        r = self.run
        if r is None:
            off = self.last is not None and self.last[1] is None
            return {"state": "offline" if off else "off", "phase": None, "start": None, "elapsed": 0, "left": None,
                    "ends": None, "usual": u}
        elapsed = now - r["start"]
        left = max(0.0, u["seconds"] - elapsed) if u else None
        return {"state": "paused" if r.get("paused") else "running", "phase": self._phase_now(), "start": r["start"],
                "elapsed": elapsed, "left": left, "ends": r["start"] + u["seconds"] if u else None, "usual": u,
                "heats": len(r["heat_blocks"]), "kwh": round(r["wh"] / 1000.0, 3), "trace": trace(r["bins"])}


def trace(bins: list[list[float]]) -> list[list[Any]]:
    """A run's minutes as the screens draw them: [[watts, phase], ...] (the phase it was in most of that minute)."""
    out: list[list[Any]] = []
    for b in bins:
        secs = sum(b[1:])
        if secs <= 0:
            out.append([0, "washing"])
            continue
        out.append([round(b[0] / secs), PHASES[max(range(len(PHASES)), key=lambda k: b[1 + k] if k < len(b) - 1 else 0)]])
    return out


def replay(samples: Iterable[tuple[float, Any]], on: float = ON, heat: float = HEAT,
           runs: Iterable[Mapping[str, Any]] = (), until: float | None = None) -> tuple[Watch, list[dict[str, Any]]]:
    """A Watch fed a recorded history (oldest first), ticked to ``until``: the watch as it stands and the runs it found."""
    w, found = Watch(on, heat, runs), []
    for t, v in samples:
        found += w.feed(float(t), v)
    if until is not None:
        found += w.tick(until)
    return w, found
