"""NOTIFICATIONS FULL SCREEN ON AIRPLAY SCREENS (hk_core/notifications/airplay.py decides and words them), Mantel's side.

    the Notifier (``first``: before the snapshot is taken) -> ``on_event`` -> the screens that are free
    -> a camera's: cameras/airplay_out/camera.show_camera, live, with the words on the video (alert_video.camera_filter)
       any other, or a camera that can't play: a short film of its card (alert_card.py, alert_video.film), fetched from
       ``/airplay/alert/<key>/`` -> each screen goes back by itself when its time is up

* **A screen in use is left alone**: one that plays Live TV, a camera or another alert already, and one whose own speaker
  plays (or has paused) music, by its Music Assistant player's state. AN EMERGENCY (smoke, carbon monoxide, a leak, the
  alarm; its look is red) takes the screen whatever it does.
* **Who it acts as**: the Service actor ``mantel:notifications``, never a person. It may view exactly the cameras of the
  notifications that name a screen (``cameras``; authz.policy_for), and its key is asked again on every fetch.
* **A film's key** opens that one film, for as long as it shows and a little more; kept in memory, FILMS_MAX at most.
* The camera is pulled only while a screen shows it (camera_quick.py). One notification at a time starts, so two at once
  never both take a screen.
"""
from __future__ import annotations

import asyncio
import io
import logging
import secrets
import time
from collections import OrderedDict, deque
from pathlib import Path
from typing import Any

from aiohttp import web

from hk_core import live_tv_buttons as LB
from hk_core.notifications import airplay as NA

from ..cameras import alert_card, alert_video, imaging, tv_card
from ..cameras.airplay_out.camera import show_camera
from ..connectors import Forbidden
from ..identity.guards import open_route
from ..storage import audit

log = logging.getLogger("mantel.airplay_alerts")

ACTOR, ACTOR_NAME = "mantel:notifications", "Notifications"
PREFIX = "/airplay/alert/"
WHY_OPEN = ("a notification's film, fetched by the AirPlay screen it was sent to, which has no session: the address carries "
            "a key of its own (32 random bytes) that opens that one film while it shows")
FILMS_MAX = 16
TAIL_S = 3                   # a film runs on this long past its time: Mantel ends the show, never the film
STILL_S = 2.0                # a camera's shape is looked at once, from a still, for at most this long
TYPES = {".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t"}


class AirplayAlerts:
    """``app["airplay_alerts"]``."""

    def __init__(self, app: Any, host: Any) -> None:
        self.app, self.host = app, host
        self._cameras: tuple[Any, tuple[str, ...]] = (None, ())       # (the notifications it was worked out from, them)
        self.lock = asyncio.Lock()
        self.shown: deque[dict[str, Any]] = deque(maxlen=20)
        self.films: OrderedDict[str, tuple[float, dict[str, bytes]]] = OrderedDict()      # key -> (until, its files)
        self.shapes: dict[str, float] = {}        # a camera's picture: its width for each 1 of height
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

    def speaker(self, name: Any) -> str | None:
        """The screen's own speaker: the one with its name (never the one chosen for its TV's volume, which may be none)."""
        buttons = self.app.get("live_tv_buttons")
        if buttons is None:
            return None
        return LB.speaker(name, None, buttons.speakers())

    def why_not(self, sid: str, emergency: bool = False) -> str | None:
        """Why ``sid`` is left alone, or None: it is free, or this is an emergency."""
        sender = self.app["airplay_sender"]
        screen, show = sender.screens.get(sid), sender.shows.get(sid)
        if screen is None:
            return "no longer paired"
        if emergency:
            return None
        if show is not None and not show[0].ended.is_set():
            return "already showing something"
        speaker = self.speaker(screen.get("name"))
        st = self.host.house.state(speaker) if speaker else None
        return None if st is None or NA.free(st.state) else "music is playing"

    async def show(self, payload: dict[str, Any], sids: list[str]) -> None:
        house, now = self.host.house, self.host.now()
        async with self.lock:
            self._cameras = (None, ())
            cams, camera = self.app.get("cameras_direct"), payload.get("camera")
            card = NA.card(house, payload, now, camera=cams is not None and cams.serves(camera) is not None)
            why = {sid: self.why_not(sid, card["look"] == "red") for sid in sids}
            free = [sid for sid in sids if why[sid] is None]
            for sid in sids:
                if why[sid]:
                    log.info("airplay alert: %s not shown on %s (%s)", card["title"], sid, why[sid])
            got: list[dict[str, Any]] = []
            if free and card["look"] == "camera":
                got = await self._live(str(camera), card, free)
                free = [sid for sid in free if not any(r["screen"] == sid and "took" in r for r in got)]
                if free:                                     # the camera didn't play: its words alone
                    card = NA.card(house, payload, now, camera=False)
            if free:
                got = [r for r in got if "took" in r] + await self._film(card, free)
            for row in got:
                if row.get("error"):
                    log.warning("airplay alert: %s on %s: %s", card["title"], row.get("name"), row["error"])
            self.shown.append({"at": time.time(), "look": card["look"], "title": card["title"], "camera": camera,
                               "screens": got, "left": {s: w for s, w in why.items() if w}})

    # -- drawing ---------------------------------------------------------------------------------------------------
    async def _svg(self, card: dict[str, Any]) -> tuple[str, list[str], str]:
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, self.fonts.refresh)        # a woff2 is unpacked once: off the event loop
        self.glyphs.refresh()
        svg = await loop.run_in_executor(None, alert_card.svg, card, self.fonts, self.glyphs)
        return svg, self.fonts.files, self.fonts.family

    async def shape(self, camera: str) -> float | None:
        """The camera's own shape (1.33 a doorbell's, 1.78 most), from one still, remembered. None: it didn't say."""
        if camera not in self.shapes:
            try:
                from PIL import Image
                body, _ = await asyncio.wait_for(self.app["cameras_direct"].still(camera), STILL_S)
                with Image.open(io.BytesIO(body)) as im:
                    self.shapes[camera] = im.width / im.height
            except Exception as exc:  # noqa: BLE001 -- no still: drawn as a wide one, the whole picture all the same
                log.info("airplay alert: %s's shape is not known (%s)", camera, type(exc).__name__)
        return self.shapes.get(camera)

    async def _live(self, camera: str, card: dict[str, Any], sids: list[str]) -> list[dict[str, Any]]:
        try:
            shape = await self.shape(camera)
            png = await imaging.run(alert_video.words, *await self._svg({**card, "shape": shape}))
            return (await show_camera(self.app["airplay_sender"], self.principal(), camera, sids, card["seconds"],
                                      picture=alert_video.camera_filter(png, shape)))["screens"]
        except (Forbidden, LookupError, ConnectionError, ValueError, RuntimeError) as exc:
            log.warning("airplay alert: %s could not be shown live (%s)", camera, exc)
            return []

    # -- a card's film ----------------------------------------------------------------------------------------------
    def keep(self, files: dict[str, bytes], seconds: float) -> str:
        now = time.monotonic()
        for key in [k for k, (until, _f) in self.films.items() if until <= now]:
            del self.films[key]
        while len(self.films) >= FILMS_MAX:
            self.films.popitem(last=False)
        key = secrets.token_urlsafe(32)
        self.films[key] = (now + seconds + 30, files)
        return key

    async def _film(self, card: dict[str, Any], sids: list[str]) -> list[dict[str, Any]]:
        sender = self.app["airplay_sender"]
        screens = {sid: sender.screens.get(sid) for sid in sids}
        try:
            base = sender._base()
            files = await imaging.run(alert_video.film, *await self._svg(card), card["seconds"] + TAIL_S, card["sound"])
        except Exception as exc:  # noqa: BLE001 -- one that won't draw never stops the next
            log.exception("airplay alert: %s could not be drawn", card["title"])
            return [{"screen": s, "name": (screens[s] or {}).get("name"), "error": type(exc).__name__} for s in sids]
        url = f"{base}{PREFIX}{self.keep(files, card['seconds'])}/index.m3u8"
        audit.config(None, self.principal(), "airplay.alert.play", {
            "title": card["title"], "look": card["look"], "seconds": card["seconds"],
            "screens": [(s or {}).get("name") for s in screens.values()]}, app=self.app)

        async def one(sid: str) -> dict[str, Any]:
            row, began = {"screen": sid, "name": (screens[sid] or {}).get("name")}, time.monotonic()
            try:
                await sender.send(sid, screens[sid], url, {"alert": card["title"], "name": card["title"]}, card["seconds"])
            except (PermissionError, ConnectionError, TypeError) as exc:
                return {**row, "error": str(exc)}
            return {**row, "took": round(time.monotonic() - began, 2)}
        return list(await asyncio.gather(*(one(s) for s in sids)))

    async def fetch(self, request: web.Request) -> web.StreamResponse:
        until, files = self.films.get(request.match_info["key"], (0.0, {}))
        name = request.match_info["name"]
        if until <= time.monotonic() or name not in files:
            raise web.HTTPNotFound()
        return web.Response(body=files[name], content_type=TYPES[Path(name).suffix], headers={"Cache-Control": "no-store"})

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
    app.router.add_get(PREFIX + r"{key:[A-Za-z0-9_-]{43}}/{name:index\.m3u8|\d{1,3}\.ts}", film)
    app.setdefault("public_prefixes", set()).add(PREFIX)
    return alerts
