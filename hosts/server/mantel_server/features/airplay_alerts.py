"""A NOTIFICATION'S CAMERA ON AIRPLAY SCREENS (hk_core/notifications/airplay.py decides), Mantel's side.

    the Notifier (``first``: before the snapshot is taken) -> ``on_event`` -> the screens that are free
    -> cameras/airplay_out/camera.show_camera, for SECONDS -> each screen goes back by itself

* **A screen in use is left alone**: one that plays Live TV or a camera already, and one whose own speaker plays (or has
  paused) music, by its Music Assistant player's state.
* **Who it acts as**: the Service actor ``mantel:notifications``, never a person. It may view exactly the cameras of the
  notifications that name a screen (``cameras``; authz.policy_for), and its key is asked again on every fetch.
* The camera is pulled only while a screen shows it (camera_quick.py). One notification at a time starts, so two at once
  never both take a screen.
"""
from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from typing import Any

from hk_core import live_tv_buttons as LB
from hk_core.notifications import airplay as NA

from ..cameras.airplay_out.camera import show_camera
from ..connectors import Forbidden

log = logging.getLogger("mantel.airplay_alerts")

ACTOR, ACTOR_NAME = "mantel:notifications", "Notifications"


class AirplayAlerts:
    """``app["airplay_alerts"]``."""

    def __init__(self, app: Any, host: Any) -> None:
        self.app, self.host = app, host
        self._cameras: tuple[Any, tuple[str, ...]] = (None, ())       # (the notifications it was worked out from, them)
        self.lock = asyncio.Lock()
        self.shown: deque[dict[str, Any]] = deque(maxlen=20)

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
            self.host.spawn(self.show(str(payload["camera"]), sids))

    def speaker(self, name: Any) -> str | None:
        """The screen's own speaker: the one with its name (never the one chosen for its TV's volume, which may be none)."""
        buttons = self.app.get("live_tv_buttons")
        if buttons is None:
            return None
        return LB.speaker(name, None, buttons.speakers())

    def why_not(self, sid: str) -> str | None:
        """Why ``sid`` is left alone, or None: it is free."""
        sender = self.app["airplay_sender"]
        screen, show = sender.screens.get(sid), sender.shows.get(sid)
        if screen is None:
            return "no longer paired"
        if show is not None and not show[0].ended.is_set():
            return "already showing something"
        speaker = self.speaker(screen.get("name"))
        st = self.host.house.state(speaker) if speaker else None
        return None if st is None or NA.free(st.state) else "music is playing"

    async def show(self, camera: str, sids: list[str]) -> None:
        async with self.lock:
            self._cameras = (None, ())
            why = {sid: self.why_not(sid) for sid in sids}
            free = [sid for sid in sids if why[sid] is None]
            for sid in sids:
                if why[sid]:
                    log.info("airplay alert: %s not shown on %s (%s)", camera, sid, why[sid])
            got: list[dict[str, Any]] = []
            if free:
                try:
                    got = (await show_camera(self.app["airplay_sender"], self.principal(), camera, free, NA.SECONDS))["screens"]
                except (Forbidden, LookupError, ConnectionError) as exc:
                    log.warning("airplay alert: %s could not be shown (%s)", camera, exc)
                for row in got:
                    if row.get("error"):
                        log.warning("airplay alert: %s on %s: %s", camera, row.get("name"), row.get("message"))
            self.shown.append({"at": time.time(), "camera": camera, "screens": got,
                               "left": {s: w for s, w in why.items() if w}})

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
    return alerts
