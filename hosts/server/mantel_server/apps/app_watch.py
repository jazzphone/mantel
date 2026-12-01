"""THE APP'S WATCH TAB (the iPhone app's CarPlay page on a HomeView, 2026-11-29, the owner: the app does everything the
website does but the dashboard and the room pages): the house's cameras as stills, and its TVs as remotes.

  GET /api/app/cameras                    the house's cameras the person may see as stills: [{entity_id, name, area,
                                          state, keys}], A to Z by room then name; one per device (a camera's "low" stream
                                          first, as the screens choose), never a tablet's, Live TV's or Mantel Link's.
                                          ``keys`` are its own light and lock the person may view (hk_core.device_parts,
                                          the camera sheet's keys): [{entity_id, kind, name, state}]
  GET /api/app/camera?id=&width=&height=  one still (camera_still.py's rule and shared fetch: ``may_still``)
  GET /api/app/tvs                        every TV set the person may view (hk_core.tv_remote: a TV and the player in its
                                          room, Accessories -> TVs' wiring): what it shows now, its inputs, its apps, and
                                          every service call its remote sends (keys, power, volume, inputs, an app)
  GET /api/app/tv/icon?app=               an app's App Store icon (features/tv.py's: a picture of a public app)

Nothing here acts: a remote's key is a command the app sends through ``/api/app/command`` as the person, so the gateway
decides and audits it as it does the screens'.
"""
from __future__ import annotations

import re
from typing import Any

from aiohttp import web

from hk_core import device_parts as DP
from hk_core import tv as TV
from hk_core import tv_remote as REM

from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from .app_api import _principal, _visible
from .app_auth import app_route
from .app_parts import device_index

CAMERA_ID = re.compile(r"^camera\.[a-z0-9_]+$")
APP_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$")
# a camera that is not the house's own (hk-strategy-rooms.js notHouseCamera): a tablet's, HK Frontend's, Live TV's, and
# the host's own integration's (Mantel Link's Live TV channels and Apple TV alerts: the shell's notHouseCameraPlatforms)
NOT_HOUSE = frozenset({"fully_kiosk", "hk_frontend", "hk_tv", "mantel"})
NOT_HOUSE_MAKERS = frozenset({"kiosk_satellite"})
CAMERAS_MAX = 60
TVS_MAX = 24
PATHS = ("/api/app/cameras", "/api/app/camera", "/api/app/tvs", "/api/app/tv/icon")


def _registry(app: web.Application):
    return getattr(app["hub"], "registry", None)


def house_cameras(app: web.Application, principal: Any) -> list[dict[str, Any]]:
    """The house's cameras this person may see as stills, one per device: its "low" stream first, else A to Z."""
    authz, states = app.get("authz"), app["hub"].store.states
    reg = _registry(app)
    entries = getattr(reg, "entries", {}) or {}
    makers = {d.get("id"): d.get("manufacturer") for d in (getattr(reg, "device_entries", None) or []) if isinstance(d, dict)}
    areas = getattr(reg, "areas", {}) or {}
    entity_area = getattr(reg, "entity_area", {}) or {}
    chosen: dict[str, str] = {}
    for eid in sorted(e for e in states if e.startswith("camera.")):
        e = entries.get(eid) or {}
        if e.get("platform") in NOT_HOUSE or e.get("hidden_by") or e.get("disabled_by") or e.get("entity_category"):
            continue
        dev = e.get("device_id")
        if makers.get(dev) in NOT_HOUSE_MAKERS:
            continue
        if authz is None or authz.may_still(principal, eid) is not True:
            continue
        key = dev or eid
        have = chosen.get(key)
        if have is None or ("low" in eid and "low" not in have):
            chosen[key] = eid
    by_dev = device_index(app)
    keys = {eid: DP.camera_keys(eid, entries, by_dev) for eid in chosen.values()}
    wanted = sorted({k["entity_id"] for ks in keys.values() for k in ks})
    may_keys = set(authz.may_read(principal, "view", wanted)) if wanted else set()
    out = []
    for eid in chosen.values():
        st = states.get(eid) or {}
        area = entity_area.get(eid)
        mine = [{**k, "name": str(((states.get(k["entity_id"]) or {}).get("a") or {}).get("friendly_name") or k["kind"].title()),
                 "state": (states.get(k["entity_id"]) or {}).get("s")} for k in keys[eid] if k["entity_id"] in may_keys]
        out.append({"entity_id": eid, "name": str((st.get("a") or {}).get("friendly_name") or eid),
                    "area": area, "area_name": areas.get(area) if area else None, "state": st.get("s"), "keys": mine})
    out.sort(key=lambda c: (str(c["area_name"] or "~").lower(), c["name"].lower()))
    return out[:CAMERAS_MAX]


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def cameras(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    return ok({"cameras": house_cameras(request.app, _principal(request)), "at": request.app["clock"]()})


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def camera(request: web.Request) -> web.StreamResponse:
    """One still: camera_still.py's rule (``may_still`` on this door) and its shared fetch, as the screens get it."""
    serve = request.app.get("camera_still_serve")
    eid = request.query.get("id") or ""
    if serve is None or not CAMERA_ID.match(eid):
        return error(404, "not_a_camera")
    return await serve(request, eid, {k: v for k, v in request.query.items() if k != "id"})


def _saved_sets(app: web.Application) -> list[dict[str, Any]]:
    settings = app.get("settings")
    try:
        raw = ((settings.house_settings() if settings is not None else {}).get("features") or {}).get("tv_sets")
        return TV.tv_sets(raw or [])
    except Exception:  # noqa: BLE001 -- a wiring that doesn't read: every set Automatic
        return []


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def tvs(request: web.Request) -> web.Response:
    """Every TV set the person may view (its TV or its player), what it shows, and what its remote sends."""
    if request.query:
        return error(400, "bad_query")
    states = request.app["hub"].store.states
    reg = _registry(request.app)
    every = REM.sets(states, getattr(reg, "entries", {}) or {}, getattr(reg, "entity_area", {}) or {},
                     _saved_sets(request.app), getattr(reg, "areas", {}) or {})
    ids = [e for s in every for e in (s["tv"], s["player"]) if e]
    may = set(_visible(request, ids))
    known = ((states.get(REM.SENSOR) or {}).get("a") or {}).get("apps") or []
    out = []
    for s in every:
        if not any(e in may for e in (s["tv"], s["player"]) if e):
            continue
        # (only what the person may view: a TV they may not see is not named or reached through its player's set)
        s = {**s, "tv": s["tv"] if s["tv"] in may else None, "player": s["player"] if s["player"] in may else None}
        look = REM.look(s, states)
        apps = [{**a, "icon": f"/api/app/tv/icon?app={a['id']}" if a.get("id") and APP_ID.match(str(a["id"])) else None,
                 "open": REM.open_app(s, states, a["name"])} for a in REM.apps(s, states, known)]
        out.append({"id": s["id"], "name": s["name"], "room": s["room"], "tv": s["tv"], "player": s["player"],
                    **{k: look[k] for k in ("on", "tv_on", "player_on", "showing_player", "title", "app", "source",
                                            "inputs", "arrows", "volume", "unavailable")},
                    "commands": REM.commands(s, states), "apps": apps})
    return ok({"tvs": out[:TVS_MAX], "at": request.app["clock"]()})


@open_route("app_dpop", reads="none", why=WHY_APP + "; an app's App Store icon: a picture of a public app, no entity, "
                                                  "camera or person")
@app_route
async def tv_icon(request: web.Request) -> web.Response:
    app_id = request.query.get("app") or ""
    host = request.app.get("tv")
    got = (host.store.icon(app_id) or host.store.guess_icon(app_id)) if host is not None and APP_ID.match(app_id) else None
    if not got:
        return error(404, "not_found")
    body, kind = got
    return web.Response(body=body, content_type=kind, headers={"Cache-Control": "private, max-age=604800"})


def register(app: web.Application, hub: Any = None) -> None:
    app.router.add_get(PATHS[0], cameras)
    app.router.add_get(PATHS[1], camera)
    app.router.add_get(PATHS[2], tvs)
    app.router.add_get(PATHS[3], tv_icon)
    app.setdefault("public_paths", set()).update(PATHS)
