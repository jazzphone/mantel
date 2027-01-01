"""NOTIFICATIONS FULL SCREEN ON AIRPLAY SCREENS (hk_core/notifications/airplay.py decides and words them), Mantel's side.

    the Notifier (``first``: before the snapshot is taken) -> ``on_event`` -> the screens that are free
    -> a camera's: it joins the alert they show, or starts one (features/airplay_cameras.py)
       any other, or a camera with no picture: a short film of its card (alert_card.py, alert_video.film)
    -> fetched from ``/airplay/alert/<key>/`` -> each screen goes back by itself when its time is up

* **A screen in use is left alone**: one that plays Live TV, a camera or another alert already, and one whose own speaker
  plays (or has paused) music, by its Music Assistant player's state. AN EMERGENCY (smoke, carbon monoxide, a leak, the
  alarm; its look is red) takes the screen whatever it does.
* **Who it acts as**: the Service actor ``mantel:notifications``, never a person. It may view exactly the cameras of the
  notifications that name a screen (``cameras``; authz.policy_for), and its key is asked again on every fetch.
* **A film's key** opens that one film, for as long as it shows and a little more; kept in memory, FILMS_MAX at most.
* A screen is taken before anything is waited for (``busy``, an Alert's ``screens``), so two at once never both take it, and
  one that is slow to answer holds up no other.
* **A test for these screens alone** (``test``; HK Settings' Test on These Screens): the same show, and nothing else the
  notification does: no phone, no banner, no chime elsewhere, nothing in its history.
"""
from __future__ import annotations

import asyncio
import io
import logging
import secrets
import time
from collections import OrderedDict, defaultdict, deque
from collections.abc import Callable
from pathlib import Path
from typing import Any

from aiohttp import web

from hk_core import live_tv_buttons as LB
from hk_core.notifications import airplay as NA

from ..cameras import alert_card, alert_video, imaging, tv_card
from ..identity.guards import open_route
from ..storage import audit
from .airplay_cameras import CLOSED, Alert, CameraAlerts

log = logging.getLogger("mantel.airplay_alerts")

ACTOR, ACTOR_NAME = "mantel:notifications", "Notifications"
PREFIX = "/airplay/alert/"
WHY_OPEN = ("a notification's film, fetched by the AirPlay screen it was sent to, which has no session: the address carries "
            "a key of its own (32 random bytes) that opens that one film while it shows")
FILMS_MAX = 16
DND, BUSY, TAKEN = "Do Not Disturb is on", "already showing something", "something else took the screen"
TAIL_S = 3                   # a film runs on this long past its time: Mantel ends the show, never the film
STILL_S = 2.0                # a camera's photo is waited for this long; its live picture doesn't wait for it longer
TYPES = {".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t", ".mp4": "video/mp4", ".m4s": "video/iso.segment"}
NAMES = r"index\.m3u8|\d{1,3}\.ts|init\.mp4|v\d{1,6}\.m4s"                      # a film's files, and a camera alert's


class AirplayAlerts:
    """``app["airplay_alerts"]``."""

    def __init__(self, app: Any, host: Any) -> None:
        self.app, self.host = app, host
        self._cameras: tuple[Any, tuple[str, ...]] = (None, ())       # (the notifications it was worked out from, them)
        self.busy: set[str] = set()                          # screens a film is on its way to
        self.turns: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)       # one thing at a time is sent to a screen
        self.shown: deque[dict[str, Any]] = deque(maxlen=20)
        self.films: OrderedDict[str, tuple[float, Any]] = OrderedDict()      # key -> (until, its files: a dict, or an Alert)
        self.shapes: dict[str, float] = {}        # a camera's picture: its width for each 1 of height
        self.cams = CameraAlerts(self)
        cfg = app.get("cfg")
        hk = Path(cfg.user_files_dir) / "hk" if cfg is not None and getattr(cfg, "data_dir", None) else None
        cache = Path(cfg.data_dir).expanduser() / "cache" / "tv-alerts" if hk is not None else None
        self.fonts, self.glyphs = tv_card.Fonts(hk, cache), tv_card.Glyphs(hk)

    @property
    def cameras(self) -> tuple[str, ...]:
        """What Authz.policy_for grants the actor: worked out when the notifications are saved (a new list each time)
        and at each show (a category's accessories change with the house), so one switched off counts at once."""
        items = self.host.notifier.items
        if self._cameras[0] is not items:
            self._cameras = (items, NA.cameras(self.host.house, items))
        return self._cameras[1]

    def on_event(self, payload: dict[str, Any]) -> None:
        sids = NA.goes(self.host.house, self.host.notifier.opts or {}, payload, self.host.now())
        if sids:
            self.host.spawn(self.show(dict(payload), sids))
        elif payload.get("type") == "notification" and NA.screens(payload.get("airplay")):
            self.shown.append({"at": time.time(), "look": None, "title": str(payload.get("title") or "Notification"),
                               "camera": payload.get("camera"), "screens": [],
                               "left": {sid: DND for sid in payload["airplay"]}})

    def speaker(self, name: Any) -> str | None:
        """The screen's own speaker: the one with its name (never the one chosen for its TV's volume, which may be none)."""
        buttons = self.app.get("live_tv_buttons")
        if buttons is None:
            return None
        return LB.speaker(name, None, buttons.speakers())

    @property
    def camera_sound(self) -> str:
        """Camera Sound (AirPlay Screens): one of NA.CAMERA_SOUND."""
        return self.host.settings["live_tv"]["camera_sound"]

    def camera_loud(self) -> float:
        """...as the part of a camera's own sound its notification plays; read at each frame, so a change is heard at once."""
        return NA.CAMERA_SOUND[self.camera_sound]

    def why_not(self, sid: str, look: str = "black") -> str | None:
        """Why ``sid`` is left alone by an alert of this ``look``, or None: it is free, a camera joins the cameras it
        shows, or this is an emergency (``red``)."""
        sender = self.app["airplay_sender"]
        screen, show = sender.screens.get(sid), sender.shows.get(sid)
        if screen is None:
            return "no longer paired"
        if look == "red":
            return None
        if self.cams.on(sid) is not None:
            return None if look == "camera" else BUSY
        # (a walk-in slide gives way to any of them: airplay_slides.py)
        if sid in self.busy or show is not None and not show[0].ended.is_set() and "slide" not in show[1]:
            return BUSY
        if look == "camera" and self.cams.quiet(sid):
            return CLOSED
        if show is not None and not show[0].ended.is_set():
            return None                                      # the slide it gives way to: what its speaker plays is that
        speaker = self.speaker(screen.get("name"))
        st = self.host.house.state(speaker) if speaker else None
        return None if st is None or NA.free(st.state) else "music is playing"

    async def test(self, payload: dict[str, Any], sids: list[str]) -> dict[str, Any]:
        """Shown on ``sids`` alone, as if it went off: {"screens": [{screen, name, took | error}], "left": {id: why}}."""
        allowed = NA.goes(self.host.house, self.host.notifier.opts or {}, {**payload, "airplay": sids}, self.host.now())
        if not allowed:
            return {"screens": [], "left": {sid: DND for sid in sids}}
        for sid in allowed:
            self.cams.closed.pop(sid, None)                  # someone asked for it
        got = await self.show(payload, allowed)
        return {k: got[k] for k in ("screens", "left")}

    def would(self, payload: dict[str, Any], sids: list[str]) -> dict[str, Any]:
        """What ``test`` would do now, and nothing shown (an assistant's plan, mcp/tools/notifications.py)."""
        house, now, cams = self.host.house, self.host.now(), self.app.get("cameras_direct")
        card = NA.card(house, payload, now, camera=cams is not None and cams.serves(payload.get("camera")) is not None)
        if NA.goes(house, self.host.notifier.opts or {}, {**payload, "airplay": sids}, now):
            why = {sid: self.why_not(sid, card["look"]) for sid in sids}
        else:
            why = {sid: DND for sid in sids}
        names = {sid: (self.app["airplay_sender"].screens.get(sid) or {}).get("name") or sid for sid in sids}
        return {"title": card["title"], "look": card["look"], "seconds": card["seconds"],
                "sound": f"the camera's own, {self.camera_sound}" if card["look"] == "camera" else card["sound"],
                "would_show_on": [names[s] for s in sids if not why[s]], "left": {names[s]: w for s, w in why.items() if w}}

    async def show(self, payload: dict[str, Any], sids: list[str]) -> dict[str, Any]:
        house, now = self.host.house, self.host.now()
        self._cameras = (None, ())
        cams, camera = self.app.get("cameras_direct"), payload.get("camera")
        card = NA.card(house, payload, now, camera=cams is not None and cams.serves(camera) is not None)
        why = {sid: self.why_not(sid, card["look"]) for sid in sids}
        got: list[dict[str, Any]] | None = None
        if card["look"] == "camera":
            free = [sid for sid in sids if why[sid] is None]
            if free and self.app["authz"].may_view(self.principal(), camera) is True:
                got = await self.cams.show(str(camera), card, free)
            elif free:
                log.warning("airplay alert: %s may not be shown", camera)
            if free and got is None:                         # no picture of it: its words alone
                card = NA.card(house, payload, now, camera=False)
                why = {sid: why[sid] or self.why_not(sid, card["look"]) for sid in sids}
        if got is None:
            free = [sid for sid in sids if why[sid] is None]
            got = await self._film(card, free) if free else []
        for sid in sids:
            if why[sid] is None and all(r["screen"] != sid for r in got):
                why[sid] = BUSY
            if why[sid]:
                log.info("airplay alert: %s not shown on %s (%s)", card["title"], sid, why[sid])
        for r in got:
            if r.get("error"):
                log.warning("airplay alert: %s on %s: %s", card["title"], r.get("name"), r["error"])
        row = {"at": time.time(), "look": card["look"], "title": card["title"], "camera": camera,
               "screens": got, "left": {s: w for s, w in why.items() if w}}
        self.shown.append(row)
        return row

    # -- drawing ---------------------------------------------------------------------------------------------------
    async def svg(self, draw: Callable[..., str], *args: Any) -> tuple[str, list[str], str]:
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, self.fonts.refresh)        # a woff2 is unpacked once: off the event loop
        self.glyphs.refresh()
        svg = await loop.run_in_executor(None, draw, *args, self.fonts, self.glyphs)
        return svg, self.fonts.files, self.fonts.family

    async def photo(self, camera: str) -> bytes | None:
        """The camera's still now, and from it the camera's own shape (1.33 a doorbell's, 1.78 most), remembered. None:
        it gave none (drawn as a wide one then, the whole picture all the same)."""
        try:
            from PIL import Image
            body, _ = await asyncio.wait_for(self.app["cameras_direct"].still(camera, alert_card.SIZE, alert_card.SIZE), STILL_S)
            with Image.open(io.BytesIO(body)) as im:
                self.shapes[camera] = im.width / im.height
            return body
        except Exception as exc:  # noqa: BLE001 -- no still: the live picture comes without one before it
            log.info("airplay alert: no photo of %s (%s)", camera, type(exc).__name__)
            return None

    # -- a card's film ----------------------------------------------------------------------------------------------
    def keep(self, files: Any, seconds: float) -> str:
        now = time.monotonic()
        for key in [k for k, (until, _f) in self.films.items() if until <= now]:
            del self.films[key]
        while len(self.films) >= FILMS_MAX:
            self.films.popitem(last=False)
        key = secrets.token_urlsafe(32)
        self.films[key] = (now + seconds + 30, files)
        return key

    def forget(self, files: Any) -> None:
        for key in [k for k, (_until, f) in self.films.items() if f is files]:
            del self.films[key]

    def address(self, files: Any, seconds: float) -> str:
        return f"{self.app['airplay_sender']._base()}{PREFIX}{self.keep(files, seconds)}/index.m3u8"

    async def _film(self, card: dict[str, Any], sids: list[str]) -> list[dict[str, Any]]:
        self.busy |= set(sids)
        try:
            for sid in sids:
                self.cams.leave(sid)
            return await self._play(card, sids)
        finally:
            self.busy -= set(sids)

    async def _play(self, card: dict[str, Any], sids: list[str]) -> list[dict[str, Any]]:
        names = {sid: (self.app["airplay_sender"].screens.get(sid) or {}).get("name") for sid in sids}
        try:
            files = await imaging.run(alert_video.film, *await self.svg(alert_card.svg, card), card["seconds"] + TAIL_S, card["sound"])
            url = self.address(files, card["seconds"])
        except Exception as exc:  # noqa: BLE001 -- one that won't draw never stops the next
            log.exception("airplay alert: %s could not be drawn", card["title"])
            return [{"screen": s, "name": names[s], "error": type(exc).__name__} for s in sids]
        audit.config(None, self.principal(), "airplay.alert.play", {
            "title": card["title"], "look": card["look"], "seconds": card["seconds"], "screens": list(names.values())},
            app=self.app)
        return await self.send(card, sids, url, {"alert": card["title"], "name": card["title"]})

    async def send(self, card: dict[str, Any], sids: list[str], url: str, info: dict[str, Any],
                   still: Callable[[str], bool] = lambda sid: True) -> list[dict[str, Any]]:
        """``still``: asked as its turn comes, whether the screen is this alert's yet (an emergency may have taken it)."""
        sender = self.app["airplay_sender"]

        async def one(sid: str) -> dict[str, Any]:
            screen, began = sender.screens.get(sid), time.monotonic()
            row = {"screen": sid, "name": (screen or {}).get("name")}
            try:
                async with self.turns[sid]:
                    if not still(sid):
                        return {**row, "error": TAKEN}
                    await sender.send(sid, screen, url, dict(info), card["seconds"])
            except (PermissionError, ConnectionError, TypeError) as exc:
                return {**row, "error": str(exc)}
            return {**row, "took": round(time.monotonic() - began, 2)}
        return list(await asyncio.gather(*(one(s) for s in sids)))

    async def fetch(self, request: web.Request) -> web.StreamResponse:
        until, files = self.films.get(request.match_info["key"], (0.0, {}))
        name = request.match_info["name"]
        if isinstance(files, Alert) and not all(self.app["authz"].may_view(self.principal(), c) is True for c in files.cameras):
            raise web.HTTPNotFound()
        body = files.get(name) if until > time.monotonic() else None
        if body is None:
            raise web.HTTPNotFound()
        return web.Response(body=body, content_type=TYPES[Path(name).suffix], headers={"Cache-Control": "no-store"})

    def principal(self) -> Any:
        from ..identity.authz import Principal
        from ..identity.sessions import Identity, User
        ident = Identity(user=User(id=ACTOR, name=ACTOR_NAME, role="service", kind="service"), device=None, door="lan")
        return Principal(ident, self.app["authz"].subject_of(ident), None)


def register(app: Any) -> AirplayAlerts | None:
    """After the feature host, the AirPlay sender and the direct cameras."""
    host = app.get("features")
    if host is None or app.get("airplay_sender") is None or "airplay_alerts" in app:
        return app.get("airplay_alerts")
    alerts = app["airplay_alerts"] = AirplayAlerts(app, host)
    host.notifier.first.append(alerts.on_event)

    @open_route("one_time_code", reads="none", why=WHY_OPEN)
    async def film(request: web.Request) -> web.StreamResponse:
        return await alerts.fetch(request)
    app.router.add_get(PREFIX + r"{key:[A-Za-z0-9_-]{43}}/{name:" + NAMES + "}", film)
    app.setdefault("public_prefixes", set()).add(PREFIX)

    async def close(_app: Any) -> None:
        await alerts.cams.close()
    app.on_cleanup.append(close)
    return alerts
