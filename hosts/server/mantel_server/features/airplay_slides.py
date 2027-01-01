"""WALK-IN SLIDES ON AIRPLAY SCREENS (hk_core/walk_in.py decides and words them), Mantel's side.

    a screen's room sensor changes (``FeatureHost.hears``) -> somebody walked into an empty room -> the next slide that has
    something to say -> a short silent film of it (cameras/slide_card.py) -> the screen goes back by itself

* **What they say is read ahead** (KEEP_S; while a screen has slides on, in its hours), so a slide waits for nothing but its
  drawing. It is the house's own: its weather and calendars as Mantel's screens have them, its holidays, its Energy page.
* **Everything else comes first.** One that plays anything, or whose speaker has music, is left alone; an alert takes the
  screen from a slide at once (AirplayAlerts.why_not), and a slide on its way to one gives up.
* **One turn for the house** (walk_in.turn): a slide has its turn from the moment it is chosen (``turns``), so two rooms
  walked into at once show two; one that never made it to a screen gives its turn back.
* **Closed there** (its X, its remote's pause) means no: none on that screen for walk_in.CLOSED_S.
* Nothing in Do Not Disturb, whoever asks; the hours, how often and a slide closed there don't hold for Show Now.
* ``mantel:notifications`` is who it acts as, and each show is in the audit (``airplay.slide.play``).
"""
from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from datetime import datetime
from typing import Any

from hk_core import walk_in as W
from hk_core.notifications.const import CONF_DND
from hk_core.notifications.dnd import dnd_on

from ..cameras import alert_video, imaging, slide_card
from ..cameras.airplay_out.session import CLOSED_THERE
from ..storage import audit
from .airplay_alerts import BUSY, DND, TAIL_S, AirplayAlerts

log = logging.getLogger("mantel.airplay_slides")

KEEP_S = 600.0                # what the slides say is read again this often
OLD_S = {"forecast": 3 * 3600.0, "events": 12 * 3600.0, "energy": 3600.0}      # and is no use after this long
READ_S = 8.0                  # a slide waits this long for its first reading
NOTHING = "nothing to show"


class AirplaySlides:
    """``app["airplay_slides"]``."""

    def __init__(self, app: Any, host: Any, alerts: AirplayAlerts) -> None:
        self.app, self.host, self.alerts = app, host, alerts
        self.rooms: dict[str, tuple[str, W.Room]] = {}          # screen -> (its sensor, the room as that sees it)
        self.at: dict[str, float] = {}                          # screen -> when its last slide was
        self.last: dict[str, str] = {}                          # screen -> which one that was
        self.turns: list[str] = []                              # what the house was shown, the latest last
        self.closed: dict[str, float] = {}                      # screen -> when somebody closed one there
        self.coming: set[str] = set()                           # screens a slide is on its way to
        self.shown: deque[dict[str, Any]] = deque(maxlen=30)
        self.kept: dict[str, tuple[float, Any]] = {}            # forecast, events, energy -> (when it was read, it)
        self._read_at = float("-inf")
        self._reading: asyncio.Task | None = None

    @property
    def settings(self) -> dict[str, dict[str, Any]]:
        return self.host.settings["live_tv"]["slides"]

    def _local(self) -> datetime:
        return self.host.house.local_time(self.host.now())

    # -- who walks in -------------------------------------------------------------------------------------------------
    def hear(self, changed: set[str]) -> None:
        now, on = self.host.monotonic(), {sid: one for sid, one in self.settings.items() if one["on"]}
        for sid in [s for s in self.rooms if s not in on]:
            del self.rooms[sid]
        for sid, one in on.items():
            kept = self.rooms.get(sid)
            if kept is None or kept[0] != one["sensor"]:
                kept = self.rooms[sid] = (one["sensor"], W.Room())
            elif one["sensor"] not in changed:
                continue
            st = self.host.house.state(one["sensor"])
            if kept[1].seen(st.state if st is not None else None, now):
                self.host.spawn(self.walked_in(sid, one))
        if on and now - self._read_at >= KEEP_S and any(W.open_now(one, self._local()) for one in on.values()):
            self._read()

    def why_not(self, sid: str, one: dict[str, Any] | None = None) -> str | None:
        """Why no slide shows on ``sid`` now, or None. ``one``: its setting, for somebody walking in; without it, as
        for Show Now."""
        now = self.host.monotonic()
        if dnd_on(self.host.house, (self.host.notifier.opts or {}).get(CONF_DND), self.host.now()):
            return DND
        if one is not None:
            if not W.open_now(one, self._local()):
                return "outside its hours"
            if now - self.closed.get(sid, float("-inf")) < W.CLOSED_S:
                return "a slide was closed there in the last hour"
            if now - self.at.get(sid, float("-inf")) < one["every"] * 60:
                return f"one was shown in the last {one['every']} minutes"
        show = self.app["airplay_sender"].shows.get(sid)
        if sid in self.coming or show is not None and not show[0].ended.is_set():
            return BUSY
        return self.alerts.why_not(sid)

    async def walked_in(self, sid: str, one: dict[str, Any]) -> None:
        why = self.why_not(sid, one)
        if why is None:
            await self.show(sid, one["slides"], one["seconds"])
        else:
            self._note(sid, None, {"left": why})

    def _name(self, sid: str) -> str:
        return str((self.app["airplay_screens"].get(sid) or {}).get("name") or sid)

    def _note(self, sid: str, slide: str | None, got: dict[str, Any]) -> dict[str, Any]:
        row = {"at": time.time(), "screen": sid, "name": self._name(sid), "slide": slide, **got}
        self.shown.append(row)
        log.info("walk-in slide: %s on %s: %s", slide or "none", sid, got.get("left") or got.get("error") or "shown")
        return row

    # -- a slide ------------------------------------------------------------------------------------------------------
    async def show_now(self, sid: str, slide: str | None) -> dict[str, Any]:
        """Somebody asked for it: {screen, name, slide, took | left | error}."""
        one = self.settings.get(sid) or W.DEFAULTS
        why = self.why_not(sid)
        if why is not None:
            return self._note(sid, slide, {"left": why})
        return await self.show(sid, [slide] if slide else one["slides"] or list(W.SLIDES), one["seconds"])

    async def show(self, sid: str, slides: list[str], seconds: int) -> dict[str, Any]:
        self.coming.add(sid)
        try:
            return await self._show(sid, slides, seconds)
        finally:
            self.coming.discard(sid)

    async def _show(self, sid: str, slides: list[str], seconds: int) -> dict[str, Any]:
        await self._ready()
        card = self.card(W.turn(slides, self.last.get(sid), self.turns))
        if card is None:
            return self._note(sid, None, {"left": NOTHING})
        kind = card["slide"]
        self.turns = [k for k in self.turns if k != kind] + [kind]
        got = await self._play(sid, card, seconds)
        if "took" not in got and kind in self.turns:
            self.turns.remove(kind)
        return got

    async def _play(self, sid: str, card: dict[str, Any], seconds: int) -> dict[str, Any]:
        sender, alerts, kind = self.app["airplay_sender"], self.alerts, card["slide"]
        try:
            files = await imaging.run(alert_video.film, *await alerts.svg(slide_card.svg, card), seconds + TAIL_S, None)
            url = alerts.address(files, seconds)
        except ConnectionError as exc:                           # (no https address for a screen to fetch it from)
            return self._note(sid, kind, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001 -- one that won't draw never stops the next
            log.exception("walk-in slide: %s could not be drawn", kind)
            return self._note(sid, kind, {"error": type(exc).__name__})

        def free(_sid: str = sid) -> bool:                       # as it is now: an alert may have come meanwhile
            show = sender.shows.get(sid)
            return (show is None or show[0].ended.is_set()) and alerts.why_not(sid) is None
        if not free():
            return self._note(sid, kind, {"left": BUSY})
        self.at[sid], self.last[sid] = self.host.monotonic(), kind
        audit.config(None, alerts.principal(), "airplay.slide.play", {"slide": kind, "seconds": seconds, "screens": [self._name(sid)]},
                     app=self.app)
        got = (await alerts.send({"seconds": seconds}, [sid], url, {"slide": kind, "name": card["title"]}, still=free))[0]
        show = sender.shows.get(sid)
        if "took" in got and show is not None and show[1].get("slide"):
            self.host.spawn(self._watch(sid, show[0]))
        return self._note(sid, kind, {k: got[k] for k in ("took", "error") if k in got})

    async def _watch(self, sid: str, show: Any) -> None:
        await show.ended.wait()
        if show.why == CLOSED_THERE or show.paused:
            self.closed[sid] = self.host.monotonic()
            log.info("walk-in slide: closed on %s; none there for an hour", sid)

    # -- what they say ------------------------------------------------------------------------------------------------
    async def _ready(self) -> None:
        """What the slides say has been read, and is read again once it is old."""
        if self.host.monotonic() - self._read_at >= KEEP_S:
            first, task = not self.kept, self._read()
            if first:
                await asyncio.wait({task}, timeout=READ_S)       # (older ones do while it is read again)

    def card(self, slides: list[str]) -> dict[str, Any] | None:
        """The first of ``slides`` with something to say."""
        for kind in slides:
            try:
                card = getattr(self, "_" + kind)()
            except Exception:  # noqa: BLE001 -- a reading nobody expected: the next slide
                log.exception("walk-in slide: %s could not be made", kind)
                card = None
            if card is not None:
                return card
        return None

    def _kept(self, what: str) -> Any:
        at, got = self.kept.get(what, (float("-inf"), None))
        return got if self.host.monotonic() - at < OLD_S[what] else None

    def _state(self, eid: str | None) -> dict[str, Any] | None:
        st = self.host.house.state(eid) if eid else None
        return None if st is None else {"state": st.state, "attributes": st.attributes}

    def _weather(self) -> dict[str, Any] | None:
        from ..apps.app_today import weather_id
        daily, hourly = self._kept("forecast") or ([], [])
        return W.weather(self._state(weather_id(self.app)), daily, hourly, self._state("sun.sun"), self._local())

    def _days(self) -> dict[str, Any] | None:
        return W.days(self._kept("events") or [], self.app["settings"].house_settings(), self._local())

    def _energy(self) -> dict[str, Any] | None:
        day, rings, battery = self._kept("energy") or (None, [], None)
        level = self._state(battery)
        return W.energy(rings, level and level["state"], self._local()) if rings and day == self._local().date() else None

    def _read(self) -> asyncio.Task:
        """All of it read again, once at a time."""
        if self._reading is None or self._reading.done():
            self._read_at = self.host.monotonic()
            self._reading = asyncio.ensure_future(self._read_all())
        return self._reading

    async def _read_all(self) -> None:
        async def one(what: str, job: Any) -> None:
            try:
                got = await job
            except Exception as exc:  # noqa: BLE001 -- what was read before stands until it is too old
                log.info("walk-in slides: %s not read (%s)", what, type(exc).__name__)
                return
            if got is not None:
                self.kept[what] = (self.host.monotonic(), got)
        await asyncio.gather(one("forecast", self._read_forecast()), one("events", self._read_events()),
                             one("energy", self._read_energy()))

    async def _read_forecast(self) -> Any:
        from ..apps.app_today import read_forecast, weather_id
        eid, proxy = weather_id(self.app), self.host.hub.readproxy
        if eid is None:
            return None

        async def subscribe(msg: dict[str, Any], on_event: Any) -> Any:
            handle = await proxy.subscribe(msg, on_event)
            return lambda: proxy.unsubscribe(handle)
        daily, hourly = await asyncio.gather(*(read_forecast(subscribe, eid, k) for k in ("daily", "hourly")))
        return None if daily is None and hourly is None else (daily or [], hourly or [])

    async def _read_events(self) -> Any:
        from ..apps.app_today import calendar_ids
        start, end = W.window(self._local(), self.app["settings"].house_settings().get("calendar") or {})
        ids = calendar_ids(self.app)
        got = await self.host.calendars.events(ids, start, end)
        return [ev for rows in got.values() for ev in rows] if got or not ids else None

    async def _read_energy(self) -> Any:
        from hk_core.energy.plan import battery_of

        from ..apps.app_api import energy_rings
        plan = self.host.energy_cache if self.host.on("energy") else None
        if not plan:
            return None
        proxy, day = self.host.hub.readproxy, self._local().date()
        prefs = await proxy.request({"type": "energy/get_prefs"})
        prefs = prefs if isinstance(prefs, dict) else {}
        rings = await energy_rings(self.app, plan, proxy, prefs)
        return (day, rings, battery_of(prefs).get("soc")) if rings else None

    # -- for the page and the assistant ---------------------------------------------------------------------------------
    def status(self) -> dict[str, Any]:
        """Live TV's page's ``slides``: each paired screen's setting and the sensor Mantel would choose, and the sensors."""
        found = W.sensors(self.host.house)
        return {"screens": {s["id"]: {**W.DEFAULTS, **self.settings.get(s["id"], {}), "suggested": W.suggested(s["name"], found)}
                            for s in self.app["airplay_screens"].listed()},
                "sensors": [{k: s[k] for k in ("entity", "name", "room")} for s in found],
                "every": list(W.EVERY), "seconds": list(W.SECONDS)}

    def changed(self, changes: Any) -> dict[str, dict[str, Any]]:
        """The whole setting after ``changes`` ({screen: the keys that change}). W.Invalid says which is wrong."""
        if not isinstance(changes, dict) or not changes:
            raise W.Invalid("slides")
        out, names = dict(self.settings), {s["id"]: s["name"] for s in self.app["airplay_screens"].listed()}
        for sid, x in changes.items():
            if sid not in names or not isinstance(x, dict):
                raise W.Invalid("screen")
            one = {**W.DEFAULTS, **out.get(sid, {}), **x}
            if one["on"] is True and not one["sensor"]:
                one["sensor"] = W.suggested(names[sid], W.sensors(self.host.house)) or ""
            out[sid] = W.one(one)
        return W.setting(out)


def register(app: Any) -> AirplaySlides | None:
    """After the alerts, which it shows through."""
    alerts = app.get("airplay_alerts")
    if alerts is None or "airplay_slides" in app:
        return app.get("airplay_slides")
    slides = app["airplay_slides"] = AirplaySlides(app, alerts.host, alerts)
    alerts.host.hears.append(slides.hear)
    return slides
