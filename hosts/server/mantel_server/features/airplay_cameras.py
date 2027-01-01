"""CAMERA ALERTS THAT GROW AND SHRINK (2027-01-01, the owner: "up to 4 cameras in the notification ... as events get
triggered they get added and then go away after a certain amount of time").

A camera's notification joins the alert its screens already show, or starts one; each camera stays SECONDS, and the alert
goes when its last one does. The picture is cameras/alert_mix.py's, one stream an alert, so a screen never reloads.

* **A screen shows only the cameras whose notifications name it.** Screens that want the same cameras share one alert, so
  one video is drawn however many show it; where they differ (``groups``) a screen moves to an alert of its own.
* **A fifth camera** takes the oldest one's place. A camera that goes off again while it shows starts its time again.
* **Closed by someone on the screen**, its cameras leave that screen alone for QUIET_S: the next one along the walk
  would bring back what they just put away.
* Who may view what, and which screens are free, are features/airplay_alerts.py's.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging
import math
import time
from collections import defaultdict
from collections.abc import Iterable, Mapping
from typing import Any

from hk_core.notifications.airplay import SECONDS
from hk_core.notifications.tv import clock

from ..cameras import alert_grid, alert_mix, alert_video, imaging
from ..cameras.alert_mix import Mix, Scene, Shown, Source
from ..storage import audit

log = logging.getLogger("mantel.airplay_alerts")

LIMIT_S = 600.0              # the longest an alert whose cameras keep coming holds a screen (the sender ends it)
QUIET_S = 120.0
LOOK_S = 0.2                 # how often an alert's words and cameras are looked at
CLOSED = "its cameras were closed on the screen a moment ago"


class Tile:
    """One camera in an alert (or in two, for screens that want different ones)."""

    def __init__(self, camera: str, card: dict[str, Any], sids: Iterable[str], source: Source | None, stream: str | None,
                 photo: Any, shape: float | None) -> None:
        self.camera, self.card, self.sids = camera, card, set(sids)
        self.source, self.stream, self.photo, self._shape = source, stream, photo, shape
        self.at, self.until = time.monotonic(), math.inf

    @property
    def live(self) -> bool:
        return self.source is not None and self.source.frame is not None

    @property
    def shape(self) -> float | None:
        return (self.source.shape if self.source is not None else None) or self._shape


class Alert:
    """What one or more screens show: ``get`` hands over its stream's files."""

    def __init__(self, tiles: list[Tile]) -> None:
        self.tiles, self.screens, self.starting = tiles, set[str](), set[str]()
        self.mix: Mix | None = None
        self.url = ""
        self.drawn: Any = None
        self.wake = asyncio.Event()
        self.over = False

    @property
    def cameras(self) -> list[str]:
        return [t.camera for t in self.tiles]

    def get(self, name: str) -> bytes | None:
        return self.mix.parts.get(name) if self.mix is not None else None


def groups(showing: list[set[str]], allowed: Mapping[str, set[str]], camera: str, sids: Iterable[str]
           ) -> list[tuple[int | None, list[str], list[str]]]:
    """Where ``camera`` goes: [(which of the alerts ``showing`` takes it, or None for a new one, its cameras oldest first,
    its screens)]. ``showing``: each alert's screens. ``allowed``: the cameras showing anywhere, oldest first, and the
    screens that may show each."""
    want: dict[tuple[str, ...], list[str]] = {}
    for sid in sids:
        before = [c for c, may in allowed.items() if c != camera and sid in may]
        want.setdefault((*before[-(alert_grid.MOST - 1):], camera), []).append(sid)
    out: list[tuple[int | None, list[str], list[str]]] = []
    used: set[int] = set()
    for cameras, screens in want.items():
        it = next((i for i, s in enumerate(showing) if s and i not in used and s <= set(screens)), None)
        if it is not None:
            used.add(it)
        out.append((it, list(cameras), screens))
    return out


class CameraAlerts:
    """``AirplayAlerts.cams``."""

    def __init__(self, alerts: Any) -> None:
        self.alerts, self.app = alerts, alerts.app
        self.showing: list[Alert] = []
        self.opening: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self.closed: dict[str, float] = {}
        self.tasks: set[asyncio.Task] = set()
        self.pulled: dict[int, Tile] = {}                        # every camera being read, until no alert shows it
        self.app["airplay_sender"].on_change.append(self._changed)

    def on(self, sid: str) -> Alert | None:
        return next((a for a in self.showing if sid in a.screens), None)

    def quiet(self, sid: str) -> bool:
        return time.monotonic() - self.closed.get(sid, -math.inf) < QUIET_S

    def leave(self, sid: str) -> None:
        """The screen is someone else's now (an emergency's)."""
        for a in self.showing:
            a.screens.discard(sid)
            a.starting.discard(sid)
            a.wake.set()

    def _ours(self, alert: Alert, sid: str) -> Any:
        show = self.app["airplay_sender"].shows.get(sid)
        return show[0] if show is not None and show[1].get("alert_show") is alert and not show[0].ended.is_set() else None

    def _changed(self, sid: str) -> None:
        for a in self.showing:
            if sid in a.screens and sid not in a.starting and not a.over and self._ours(a, sid) is None:
                a.screens.discard(sid)
                self.closed[sid] = time.monotonic()
                a.wake.set()

    # -- a camera comes ----------------------------------------------------------------------------------------------
    def _running(self) -> dict[str, Tile]:
        tiles = {t.camera: t for a in self.showing if not a.over for t in a.tiles if t.until > time.monotonic()}
        return dict(sorted(tiles.items(), key=lambda kv: kv[1].at))

    async def _tile(self, camera: str, card: dict[str, Any], sids: list[str]) -> Tile | None:
        """The camera, its stream asked for and its photo taken; None: it gives neither."""
        cams, source, stream = self.app["cameras_direct"], None, None
        photo = asyncio.ensure_future(self.alerts.photo(camera))
        try:
            stream, url = await cams.pull(camera, "medium")
            source = Source(camera, url)
        except ConnectionError as exc:
            log.warning("airplay alert: %s has no live picture (%s)", camera, exc)
        body = await photo
        if source is None and body is None:
            return None
        still = await asyncio.to_thread(alert_mix.photo_frame, body) if body else None
        return Tile(camera, card, sids, source, stream, still, self.alerts.shapes.get(camera))

    async def show(self, camera: str, card: dict[str, Any], sids: list[str]) -> list[dict[str, Any]] | None:
        """[{screen, name, took | error}] as it was shown on ``sids``, or None: there is no picture of it at all."""
        async with self.opening[camera]:
            tile = self._running().get(camera)
            if tile is None:
                tile = await self._tile(camera, card, sids)
                if tile is None:
                    return None
            else:
                tile.card, tile.at = card, time.monotonic()
                tile.sids |= set(sids)
            fresh = id(tile) not in self.pulled
            sids = [s for s in sids if self.alerts.why_not(s, "camera") is None]       # as it is now: an emergency may have come
            if not sids:
                if fresh:
                    self._let_go(tile)
                return []
            # (nothing waits from here until each screen has its alert: two cameras at once never both take it)
            running = {**self._running(), camera: tile}
            plan = groups([a.screens if not a.over else set() for a in self.showing],
                          {c: t.sids for c, t in running.items()}, camera, sids)
            alerts, sends = list(self.showing), []
            for it, cameras, screens in plan:
                tiles = [running[c] for c in cameras]
                alert = alerts[it] if it is not None else Alert(tiles)
                new = [s for s in screens if s not in alert.screens]
                for s in new:
                    self.leave(s)
                alert.tiles = tiles
                self.pulled[id(tile)] = tile
                alert.screens |= set(new)
                alert.starting |= set(new)
                if it is None:
                    self.showing.append(alert)
                alert.wake.set()
                sends.append(self._send(alert, card, screens, new))
            tile.until = math.inf if any(s is None for s, _c, _s in plan) else time.monotonic() + SECONDS
        audit.config(None, self.alerts.principal(), "camera.airplay.play", {
            "camera": camera, "seconds": SECONDS, "screens": [self._name(s) for s in sids]}, app=self.app)
        got = [row for rows in await asyncio.gather(*sends) for row in rows]
        if tile.until == math.inf:
            tile.until = time.monotonic() + SECONDS
        return got

    def _name(self, sid: str) -> Any:
        return (self.app["airplay_screens"].get(sid) or {}).get("name")

    async def _send(self, alert: Alert, card: dict[str, Any], screens: list[str], new: list[str]) -> list[dict[str, Any]]:
        rows = [{"screen": s, "name": self._name(s), "took": 0.0, "joined": True} for s in screens if s not in new]
        if not new:
            return rows
        try:
            if alert.mix is None:
                alert.mix = Mix(await self._scene(alert), self.alerts.camera_loud)
                await asyncio.to_thread(alert.mix.parts.ready.wait, 5.0)
                alert.url = self.alerts.address(alert, LIMIT_S)
                task = asyncio.ensure_future(self._run(alert))
                self.tasks.add(task)
                task.add_done_callback(self.tasks.discard)
            got = await self.alerts.send({**card, "seconds": LIMIT_S}, new, alert.url, {
                "camera": card["title"], "name": card["title"], "alert_show": alert}, still=alert.screens.__contains__)
        except Exception as exc:  # noqa: BLE001 -- it is over for these screens; the next alert is not
            log.exception("airplay alert: %s could not be drawn", card["title"])
            got = [{"screen": s, "name": self._name(s), "error": type(exc).__name__} for s in new]
        for row in got:
            alert.starting.discard(row["screen"])
            if "error" in row:
                alert.screens.discard(row["screen"])
        alert.wake.set()
        if alert.mix is None:
            await self._end(alert)
        return rows + got

    # -- as it shows -------------------------------------------------------------------------------------------------
    def _looks(self, alert: Alert) -> tuple[Any, ...]:
        now = time.monotonic()
        many = len(alert.tiles) > 1
        return tuple((t.camera, t.live, t.shape, alert_grid.ago(now - t.at) if many else "", id(t.card)) for t in alert.tiles)

    async def _scene(self, alert: Alert) -> Scene:
        alert.drawn, tiles, now = self._looks(alert), list(alert.tiles), time.monotonic()
        house = self.alerts.host.house
        svg, files, family = await self.alerts.svg(
            alert_grid.svg, [{**t.card, "shape": t.shape, "live": t.live, "age": now - t.at} for t in tiles],
            clock(house.local_time(self.alerts.host.now())))
        words = await imaging.run(alert_video.overlay, svg, files, family)
        at = alert_grid.places([t.shape for t in tiles])
        return Scene(tuple(t.camera for t in tiles), tuple(Shown(t.source, t.photo, p) for t, p in zip(tiles, at, strict=True)), words)

    async def _run(self, alert: Alert) -> None:
        """Until its last camera's time is up, or no screen shows it."""
        try:
            while True:
                now = time.monotonic()
                alert.tiles = [t for t in alert.tiles if t.until > now]
                if not alert.tiles or not alert.screens:
                    return
                self._sweep()
                if self._looks(alert) != alert.drawn and alert.mix is not None:
                    try:
                        alert.mix.scene = await self._scene(alert)
                    except Exception as exc:  # noqa: BLE001 -- the picture goes on with the words it had
                        log.warning("airplay alert: its words could not be drawn (%s)", type(exc).__name__)
                with contextlib.suppress(asyncio.TimeoutError):
                    await asyncio.wait_for(alert.wake.wait(), LOOK_S)
                alert.wake.clear()
        finally:
            await self._end(alert)

    async def _end(self, alert: Alert) -> None:
        alert.over = True
        if alert in self.showing:
            self.showing.remove(alert)
        self.alerts.forget(alert)
        if alert.mix is not None:
            alert.mix.close()
        alert.tiles = []
        self._sweep()
        shows = [show for sid in list(alert.screens) if (show := self._ours(alert, sid)) is not None]
        await asyncio.gather(*(s.stop() for s in shows), return_exceptions=True)

    async def close(self) -> None:
        for task in list(self.tasks):
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)

    def _sweep(self) -> None:
        """A camera no alert shows any more is let go."""
        used = {id(t) for a in self.showing for t in a.tiles}
        for key, t in list(self.pulled.items()):
            if key not in used:
                del self.pulled[key]
                self._let_go(t)

    def _let_go(self, tile: Tile) -> None:
        if tile.source is not None:
            tile.source.close()
        if tile.stream is not None:
            self.app["cameras_direct"].let_go(tile.stream)
