"""THE APP'S VACUUMS (the iPhone app's CarPlay House tab on a HomeView, 2026-11-29, the owner: the app does everything the
website does but the dashboard and the room pages).

  GET  /api/app/vacuums          the house's vacuums the person may view (its state, battery, room), A to Z by entity
                                 id: Status & Chips' "vacuums" kind (``settings.kind_lists()``, less Hidden
                                 Accessories, as /api/app/states?kind=vacuums), or every vacuum.* Home Assistant
                                 neither hides nor disables before Mantel has the house; and, where Clean Areas is on,
                                 the rooms they can be sent to (features/host.py ``coverage_for``: only through
                                 vacuums this person may view) and how each vacuum takes part
  POST /api/app/vacuums/clean    {areas: [area ids], dry_run?}: clean those rooms (hk_core.clean_areas.async_clean, the
                                 screens' clean_areas_run): each robot's command through the gateway as the person,
                                 audited there; its plan back ({ok, plan, unreachable, ...})
  GET  /api/app/vacuums/history?vacuum=   a vacuum's cleanings over the last HISTORY_DAYS days (hk_core.runs: the website's
                                 Vacuums history cards) and each day's minutes; ``history`` on the vacuum
  GET  /api/app/laundry/history?machine=  a washer's or dryer's loads over the last week (hk_core.runs: the website's This
                                 Week and Last Loads) and each day's minutes washing and drying; ``history`` on what says
                                 it runs

A vacuum's water tank report Mantel holds (features/vacuum_water.py) is its row's ``water`` {since, words}; Clear is
``script.vacuum_water_clear {vacuum}`` through /api/app/command, as the screens send it. A machine's Done is cleared with
``script.laundry_done_clear {machine}`` the same way.

A single vacuum's Start, Pause, Dock and Locate are its own service calls through /api/app/command, as the screens send
them.
"""
from __future__ import annotations

import asyncio
from typing import Any

from aiohttp import web

from hk_core import clean_areas as CA
from hk_core import runs as RUNS

from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from .app_api import _principal, _visible
from .app_auth import app_route

AREAS_MAX = 50
HISTORY_DAYS = 7
WATER_SENSOR = "sensor.vacuum_water_tanks"
PATHS = ("/api/app/vacuums", "/api/app/vacuums/clean", "/api/app/vacuums/history", "/api/app/laundry/history")


def _vacuum_ids(app: web.Application) -> list[str]:
    """The house's vacuums, A to Z: Status & Chips' "vacuums" kind (less Hidden Accessories) once Mantel has the house,
    else every vacuum.* Home Assistant neither hides nor disables."""
    states = app["hub"].store.states
    settings = app.get("settings")
    found = settings.kind_lists() if settings is not None else None
    if found is not None:
        return sorted({e for e in found.get("vacuums") or [] if isinstance(e, str) and e in states})
    entries = getattr(getattr(app["hub"], "registry", None), "entries", {}) or {}
    return sorted(e for e in states if e.startswith("vacuum.")
                  and not ((entries.get(e) or {}).get("hidden_by") or (entries.get(e) or {}).get("disabled_by")))


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def vacuums(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    app = request.app
    states, reg = app["hub"].store.states, getattr(app["hub"], "registry", None)
    names, entity_area = getattr(reg, "areas", {}) or {}, getattr(reg, "entity_area", {}) or {}
    tanks = ((states.get(WATER_SENSOR) or {}).get("a") or {}).get("tanks") or {}
    out = []
    for eid in _visible(request, _vacuum_ids(app)):
        st = states.get(eid) or {}
        a = st.get("a") or {}
        area = entity_area.get(eid)
        battery = a.get("battery_level")
        out.append({"entity_id": eid, "name": str(a.get("friendly_name") or eid), "state": st.get("s"),
                    "battery": battery if isinstance(battery, (int, float)) and not isinstance(battery, bool) else None,
                    "area": area, "area_name": names.get(area) if area else None,
                    "water": tanks.get(eid) if isinstance(tanks, dict) and isinstance(tanks.get(eid), dict) else None})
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


async def _histories(request: web.Request, ids: list[str], days: int) -> dict[str, list] | None:
    """Home Assistant's history of ``ids`` over the last ``days`` days, each as hk_core.runs.changes reads it; None when the
    house can't be read."""
    from datetime import datetime, timezone
    proxy = getattr(request.app["hub"], "readproxy", None)
    if proxy is None or not ids:
        return None
    end = float(request.app["clock"]())

    def iso(t: float) -> str:
        return datetime.fromtimestamp(t, timezone.utc).isoformat()
    try:
        res = await proxy.request({"type": "history/history_during_period", "start_time": iso(end - days * 86400),
                                   "end_time": iso(end), "entity_ids": ids, "minimal_response": True,
                                   "no_attributes": True, "significant_changes_only": False})
    except (ConnectionError, asyncio.TimeoutError, OSError):
        return None
    return {eid: RUNS.changes((res or {}).get(eid)) for eid in ids} if isinstance(res, dict) else None


def _zone(app: web.Application):
    from zoneinfo import ZoneInfo
    try:
        return ZoneInfo(getattr(app.get("authz"), "tz", None) or "UTC")
    except Exception:  # noqa: BLE001
        return ZoneInfo("UTC")


def _may_history(request: web.Request, eid: str) -> bool:
    authz = request.app.get("authz")
    return authz is not None and eid in authz.may_read(_principal(request), "history", [eid])


@open_route("app_dpop", reads="view", why=WHY_APP)     # and history on the vacuum, below
@app_route
async def vacuum_history(request: web.Request) -> web.Response:
    eid = request.query.get("vacuum") or ""
    if set(request.query) - {"vacuum"} or not eid.startswith("vacuum.") or eid not in request.app["hub"].store.states:
        return error(404, "not_found")
    if not _visible(request, [eid]) or not _may_history(request, eid):
        return error(403, "forbidden")
    got = await _histories(request, [eid], HISTORY_DAYS)
    if got is None:
        return error(503, "unavailable")
    now = float(request.app["clock"]())
    runs = RUNS.vacuum_runs(got.get(eid) or [], now)
    return ok({"vacuum": eid, "runs": runs[:20], "days": RUNS.days(runs, now, _zone(request.app), HISTORY_DAYS),
               "at": now})


@open_route("app_dpop", reads="view", why=WHY_APP)     # and history on what says the machine runs, below
@app_route
async def laundry_history(request: web.Request) -> web.Response:
    from hk_core import laundry as LA
    mid = request.query.get("machine") or ""
    host, states = request.app.get("laundry"), request.app["hub"].store.states
    m = next((x for x in getattr(host, "machines", None) or [] if x.get("id") == mid), None)
    if set(request.query) - {"machine"} or m is None:
        return error(404, "not_found")
    says = next((m.get(r) for r in ("status", "running", "power") if m.get(r)), None)
    if not says or not _visible(request, [says]) or not _may_history(request, says):
        return error(403, "forbidden")
    entries = getattr(request.app["hub"].registry, "entries", None) or {}
    pan = LA.panel(m, entries, states, LA.state_of(m, states))
    cycle = next((r["entity"] for r in pan.get("settings") or [] if r.get("role") == "cycle"), None)
    ids = [e for e in dict.fromkeys([m.get("status") or m.get("running"), m.get("phase"), cycle, m.get("power")]) if e]
    ids = [e for e in ids if e == says or _may_history(request, e)]
    got = await _histories(request, ids, HISTORY_DAYS)
    if got is None:
        return error(503, "unavailable")
    now = float(request.app["clock"]())
    power = got.get(m["power"]) if m.get("power") in got else None
    loads = RUNS.laundry_loads({**m, "cycle": cycle}, got, now, power)
    return ok({"machine": mid, "loads": loads[:20], "cycle": cycle,
               "days": RUNS.days(loads, now, _zone(request.app), HISTORY_DAYS, parts=("wash", "dry")), "at": now})


def register(app: web.Application, hub: Any = None) -> None:
    app.router.add_get(PATHS[0], vacuums)
    app.router.add_post(PATHS[1], clean)
    app.router.add_get(PATHS[2], vacuum_history)
    app.router.add_get(PATHS[3], laundry_history)
    app.setdefault("public_paths", set()).update(PATHS)
