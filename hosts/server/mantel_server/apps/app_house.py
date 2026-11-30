"""THE APP'S VACUUMS (the iPhone app's CarPlay House tab on a HomeView, 2026-11-29, the owner: the app does everything the
website does but the dashboard and the room pages).

  GET  /api/app/vacuums          every vacuum the person may view (its state, battery, room) and, where Clean Areas is
                                 on, the rooms they can be sent to (features/host.py ``coverage_for``: only through
                                 vacuums this person may view) and how each vacuum takes part
  POST /api/app/vacuums/clean    {areas: [area ids], dry_run?}: clean those rooms (hk_core.clean_areas.async_clean, the
                                 screens' clean_areas_run): each robot's command through the gateway as the person,
                                 audited there; its plan back ({ok, plan, unreachable, ...})

A single vacuum's Start, Pause, Dock and Locate are its own service calls through /api/app/command, as the screens send
them.
"""
from __future__ import annotations

from typing import Any

from aiohttp import web

from hk_core import clean_areas as CA

from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from .app_api import _principal, _visible
from .app_auth import app_route

AREAS_MAX = 50
PATHS = ("/api/app/vacuums", "/api/app/vacuums/clean")


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def vacuums(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    app = request.app
    states, reg = app["hub"].store.states, getattr(app["hub"], "registry", None)
    names, entity_area = getattr(reg, "areas", {}) or {}, getattr(reg, "entity_area", {}) or {}
    out = []
    for eid in _visible(request, sorted(e for e in states if e.startswith("vacuum."))):
        st = states.get(eid) or {}
        a = st.get("a") or {}
        area = entity_area.get(eid)
        battery = a.get("battery_level")
        out.append({"entity_id": eid, "name": str(a.get("friendly_name") or eid), "state": st.get("s"),
                    "battery": battery if isinstance(battery, (int, float)) and not isinstance(battery, bool) else None,
                    "area": area, "area_name": names.get(area) if area else None})
    host = app.get("features")
    rooms: dict[str, Any] = {"configured": False, "areas": [], "coverage": []}
    if host is not None and host.on("clean_areas"):
        got = await host.coverage_for(_principal(request))
        rooms = {"configured": True, "areas": [{"id": a, "name": names.get(a, a)} for a in got.get("offered") or []],
                 "coverage": got.get("coverage") or []}
    return ok({"vacuums": out, **rooms, "at": app["clock"]()})


@open_route("app_dpop", why=WHY_APP)
@app_route
async def clean(request: web.Request) -> web.Response:
    host = request.app.get("features")
    if host is None or not host.on("clean_areas"):
        return error(409, "not_set_up", message="Clean Areas is off on this Mantel.")
    try:
        body = await request.json()
    except ValueError:
        return error(400, "invalid_json")
    areas = body.get("areas") if isinstance(body, dict) else None
    if not isinstance(body, dict) or set(body) - {"areas", "dry_run"} or not isinstance(areas, list) \
            or not 0 < len(areas) <= AREAS_MAX or not all(isinstance(a, str) and a for a in areas) \
            or not isinstance(body.get("dry_run", False), bool):
        return error(400, "invalid")
    out = await CA.async_clean(host.house, areas, host.settings["clean_areas"]["options"],
                               dry_run=bool(body.get("dry_run")), context=_principal(request))
    return ok(out)


def register(app: web.Application, hub: Any = None) -> None:
    app.router.add_get(PATHS[0], vacuums)
    app.router.add_post(PATHS[1], clean)
    app.setdefault("public_paths", set()).update(PATHS)
