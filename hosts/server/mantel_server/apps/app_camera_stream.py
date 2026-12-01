"""A CAMERA LIVE ON THE APPLE TV (phase 40 B3, docs/phase40/PLAN.md, 2026-12-01). tvOS has no WebKit, so the TV app
plays a camera in AVPlayer, which plays HLS (not the web page's WebRTC) and fetches every playlist and segment itself,
without the app's DPoP proof. So the app asks for the camera's own key (cameras/stream_keys.py, Live TV's since phase
35) and hands AVPlayer an address under it:

  POST /api/app/camera/stream  {"id": "camera.<x>", "quality": "main"|"low"}
      200 {"url": "/go2rtc/key/<key>/api/stream.m3u8?src=<stream>&mp4", "expires_in": <seconds>}
          (a path: the app resolves it against the address it uses; ``low`` for a grid, ``main`` full screen)
      400 invalid        not {"id": a camera entity id, "quality": main or low}
      404 unavailable    this Mantel has no go2rtc of its own (the HA App): no camera can play this way
      403 forbidden      the person may not view the camera live
      409 not_direct     the camera's video isn't in Mantel's own go2rtc (Home Assistant's camera: the app shows stills)
      503 unavailable    go2rtc could not set the stream up

* **Who may.** Exactly the WebRTC signaling's question (cameras_direct._gate, connectors/camera.py): ``Authz.may_view``,
  ``view`` on the camera then ``camera.live`` through doorbell_policy, and the door's camera rules (the tunnel's
  ``tunnel_cameras``); a deny wins. Asked before anything says whether the camera is direct, and before go2rtc is
  touched.
* **The stream.** cameras_direct.hls_stream: the camera's ``high`` (main) or ``low`` stream set up as an offer does
  (the nearest it has), and an HLS stream read from it (Live TV's recipe: the picture copied, the sound as AAC), both
  registered with the /go2rtc/ gate as this camera's. An HA camera whose Video From is Direct (an alias) plays the same
  way, decided by Home Assistant's entity id.
* **The key.** One stream only, as this person: every fetch re-reads the app's session (Authz.refresh: signed out or
  the app removed, and it opens nothing) and asks ``may_view`` again (a grant taken away, and it opens nothing). It
  lives CAMERA_KEY_TTL (ten minutes, not Live TV's eight hours); the app asks again at 80% of ``expires_in`` while it
  plays, and gets the same key with its life renewed. Each fetch holds the stream (cameras_direct.hold); nobody
  fetching, it goes after the hold and the usual grace, and its key with it.
* **No audit row.** Watching a camera is not a command (no camera view, offer or still writes one); a refused view is
  logged as the signaling's are (connectors/camera.py, once a camera every few minutes).
"""
from __future__ import annotations

import re

from aiohttp import web

from ..cameras.stream_keys import CAMERA_KEY_TTL
from ..connectors.camera import _warn_refused
from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from .app_auth import app_route

PATH = "/api/app/camera/stream"
CAMERA_ID = re.compile(r"^camera\.[a-z0-9_]{1,200}$")
QUALITY = {"main": "high", "low": "low"}           # the app's word -> cameras_direct's stream


async def _body(request: web.Request) -> tuple[str, str] | None:
    try:
        body = await request.json()
    except ValueError:
        return None
    if not isinstance(body, dict) or set(body) - {"id", "quality"}:
        return None
    eid, quality = body.get("id"), body.get("quality", "main")
    if not isinstance(eid, str) or not CAMERA_ID.match(eid) or quality not in QUALITY:
        return None
    return eid, quality


@open_route("app_dpop", reads="view", why=WHY_APP + "; a camera's live key: may_view as the WebRTC offer asks it, "
                                                   "no audit row (watching is not a command, as the offers)")
@app_route
async def stream(request: web.Request) -> web.Response:
    got = await _body(request)
    if got is None:
        return error(400, "invalid")
    eid, quality = got
    app = request.app
    cams, keys, authz = app.get("cameras_direct"), app.get("stream_keys"), app.get("authz")
    if cams is None or keys is None or authz is None or app.get("media_proxy") is None:
        return error(404, "unavailable")
    principal = authz.principal(request)
    if authz.may_view(principal, eid) is not True:
        _warn_refused(eid)
        return error(403, "forbidden")
    if cams.serves(eid) is None:
        return error(409, "not_direct")
    try:
        src = await cams.hls_stream(eid, QUALITY[quality])
    except ConnectionError:
        return error(503, "unavailable")
    key = keys.mint(principal, src, ttl=CAMERA_KEY_TTL)
    return ok({"url": f"/go2rtc/key/{key}/api/stream.m3u8?src={src}&mp4", "expires_in": int(CAMERA_KEY_TTL)})


def register(app: web.Application, hub=None) -> None:
    app.router.add_post(PATH, stream)
    app.setdefault("public_paths", set()).add(PATH)
