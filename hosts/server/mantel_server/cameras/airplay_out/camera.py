"""A CAMERA ON AN AIRPLAY SCREEN for some seconds (2026-12-31, the owner: "is it possible for mantel to airplay items to
my HomeViews when a sensor is triggered?"). The test of it: ``hk_tv/camera_on`` (Owner and Admin) shows one camera on
one or more paired screens at once. No rule or setting starts it yet.

* The camera is a direct one (cameras_direct.serves); its HLS stream and its short key are the Apple TV app's
  (apps/app_camera_stream.py): the person who asked must be one who may view it, and is asked again on every fetch.
* The stream is the camera's quick one (camera_ready.py). ``hk_tv/camera_ready`` (Owner and Admin) keeps it running for
  some minutes, so a screen that asks has a picture at once; without it the camera is connected first.
* One stream, a show a screen: each screen is handed the same address at the same time and answers for itself.
* A screen that plays Live TV is left alone (``busy``). Each show ends by itself ``seconds`` after its screen took it.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from ...connectors import Forbidden
from ...storage import audit
from ..stream_keys import CAMERA_KEY_TTL

log = logging.getLogger("mantel.airplay_out")

SECONDS, SECONDS_MIN, SECONDS_MAX = 30, 5, 120
MAX_AT_ONCE = 8
READY_MAX_MIN = 24 * 60


def _camera(app: Any, principal: Any, camera: Any) -> Any:
    """The direct cameras, once this person may view ``camera`` and it is one of them."""
    cams, authz = app.get("cameras_direct"), app.get("authz")
    if cams is None or authz is None:
        raise ConnectionError("Mantel has no direct cameras here")
    if authz.may_view(principal, camera) is not True:
        raise Forbidden(f"may not view {camera}")
    if cams.serves(camera) is None:
        raise LookupError("not a direct camera")
    return cams


async def keep_ready(sender: Any, principal: Any, camera: Any, minutes: Any) -> dict:
    """``camera``'s quick stream kept running for ``minutes`` (0: no longer)."""
    if not isinstance(camera, str) or isinstance(minutes, bool) or not isinstance(minutes, (int, float)) \
            or not 0 <= minutes <= READY_MAX_MIN:
        raise LookupError(f"a camera and its minutes (0 to {READY_MAX_MIN})")
    cams = _camera(sender.app, principal, camera)
    audit.config(None, principal, "camera.airplay.ready", {"camera": camera, "minutes": minutes}, app=sender.app)
    cams.ready.keep(camera, minutes * 60)
    return {"camera": camera, "minutes": minutes}


async def show_camera(sender: Any, principal: Any, camera: Any, sids: Any, seconds: Any = SECONDS) -> dict:
    """``{"camera", "seconds", "screens": [{"screen", "name", "took"} or {..., "error", "message"}]}``."""
    app = sender.app
    if not isinstance(camera, str) or not isinstance(sids, list) or not 0 < len(sids) <= MAX_AT_ONCE \
            or len({s for s in sids if isinstance(s, str)}) != len(sids):
        raise LookupError("a camera and a list of screens")
    if isinstance(seconds, bool) or not isinstance(seconds, (int, float)):
        raise LookupError("seconds is a number")
    seconds = min(max(seconds, SECONDS_MIN), SECONDS_MAX)
    screens = {sid: sender.screens.get(sid) for sid in sids}
    if None in screens.values():
        raise LookupError("no such screen")
    cams, keys = _camera(app, principal, camera), app.get("stream_keys")
    if keys is None:
        raise ConnectionError("Mantel has no direct cameras here")
    base = sender._base()
    src = await cams.hls_stream(camera, "high", quick=True)
    key = keys.mint(principal, src, ttl=CAMERA_KEY_TTL)
    url = f"{base}/go2rtc/key/{key}/api/stream.m3u8?src={src}&mp4"
    free = {sid: s for sid, s in screens.items() if sender.playing(sid) is None}
    if free:
        audit.config(None, principal, "camera.airplay.play", {
            "camera": camera, "seconds": seconds, "screens": [s.get("name") for s in free.values()]}, app=app)

    async def one(sid: str) -> dict:
        row = {"screen": sid, "name": screens[sid].get("name")}
        if sid not in free:
            return {**row, "error": "busy", "message": "Live TV is playing there"}
        began = time.monotonic()
        try:
            await sender.send(sid, screens[sid], url, {"camera": camera, "name": camera, "stream": src}, seconds)
        except PermissionError as exc:
            return {**row, "error": "unpaired", "message": str(exc)}
        except ConnectionError as exc:
            return {**row, "error": "unavailable", "message": str(exc)}
        took = round(time.monotonic() - began, 2)
        log.info("airplay camera %s on %s: the screen took it in %.2f s, for %.0f s", camera, row["name"], took, seconds)
        return {**row, "took": took}

    return {"camera": camera, "seconds": seconds, "screens": list(await asyncio.gather(*(one(s) for s in sids)))}
