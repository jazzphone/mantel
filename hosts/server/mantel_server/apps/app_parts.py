"""WHAT THE APP'S PAGES STILL LACKED (the iPhone app's CarPlay pages on a HomeView, 2026-11-30, the owner: "Can you add
these?" -- the Energy page's This Week and This Month, the Water page's Flowprint fixtures, Device Care's low batteries).

  GET /api/app/energy/period?period=week|month&week_start=0..6
                                    the week (from the person's own first weekday, 0 Sunday) or the month so far, day by day,
                                    and each ring against a usual day for every day of it (hk_core.energy.periods: the
                                    website's This Week and This Month); ``view`` on ``feature:energy`` (403; 409 energy_off)
  GET /api/app/water                Flowprint's part of the Water page (hk_core.flowprint.page: the day by hour and kind,
                                    Where It Went, each fixture's day, week and last uses, what to review, Running Now), of
                                    what the person may view; ``{"flowprint": null}`` without Flowprint
  GET /api/app/batteries?ids=a,b    Device Care's low batteries: the battery sensors on those entities' own devices at or
                                    under Settings -> Pages -> Security's Low Battery (hk_core.device_parts), each only where
                                    the person may view both; at most IDS_MAX entities asked

A device index (each device's entities) is built once per registry load (``device_index``), never per request.
"""
from __future__ import annotations

import asyncio
import re
from typing import Any

from aiohttp import web

from hk_core import device_parts as DP
from hk_core import flowprint as FP
from hk_core.energy import periods as EP

from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from .app_api import _principal, _start, _visible
from .app_auth import app_route

IDS_MAX = 120
ENTITY_ID = re.compile(r"^[a-z_]+\.[a-z0-9_]+$")
PATHS = ("/api/app/energy/period", "/api/app/water", "/api/app/batteries")


def device_index(app: web.Application) -> dict[str, list[str]]:
    """Each device's entities, kept per registry load."""
    reg = getattr(app["hub"], "registry", None)
    loads = getattr(reg, "loads", None)
    kept = app["app_device_index"]
    if kept.get("loads") != loads or kept.get("reg") is not reg:
        kept.update(loads=loads, reg=reg, by=DP.by_device(getattr(reg, "entries", {}) or {}))
    return kept["by"]


def _devices(reg: Any) -> dict[str, dict]:
    return {d.get("id"): d for d in (getattr(reg, "device_entries", None) or []) if isinstance(d, dict) and d.get("id")}


def _tz(app: web.Application):
    from datetime import timezone
    from zoneinfo import ZoneInfo
    try:
        return ZoneInfo(getattr(app.get("authz"), "tz", None) or "UTC")
    except (KeyError, ValueError):
        return timezone.utc


@open_route("app_dpop", reads="feature:energy", why=WHY_APP)
@app_route
async def energy_period(request: web.Request) -> web.Response:
    from datetime import datetime, timezone
    from hk_core.energy import rings as RG
    kind = request.query.get("period") or ""
    ws = request.query.get("week_start", "0")
    if kind not in EP.PERIODS or not ws.isdigit() or int(ws) > 6:
        return error(400, "bad_query")
    authz, host = request.app.get("authz"), request.app.get("features")
    if authz is None or "feature:energy" not in authz.may_read(_principal(request), "view", ["feature:energy"]):
        return error(403, "forbidden")
    plan = host.energy_cache if host is not None and host.on("energy") else None
    if not isinstance(plan, dict):
        return error(409, "energy_off", message="The Energy feature is off on this Mantel.")
    proxy = getattr(request.app["hub"], "readproxy", None)
    if proxy is None:
        return error(503, "unavailable")
    try:
        prefs = await proxy.request({"type": "energy/get_prefs"})
    except (ConnectionError, asyncio.TimeoutError, OSError, RuntimeError):
        prefs = {}
    stats = RG.stats_of(plan, prefs if isinstance(prefs, dict) else {})
    ids = [sid for v in stats.values() for sid in v]
    now, tz = float(request.app["clock"]()), _tz(request.app)
    rows: Any = {}
    if ids:
        try:
            rows = await proxy.request({"type": "recorder/statistics_during_period",
                                        "start_time": datetime.fromtimestamp(EP.since(kind, now, tz, int(ws)), timezone.utc).isoformat(),
                                        "end_time": datetime.fromtimestamp(now, timezone.utc).isoformat(), "statistic_ids": ids,
                                        "period": "hour", "types": ["change"], "units": {"energy": "kWh"}})
        except (ConnectionError, asyncio.TimeoutError, OSError):
            return error(503, "unavailable")
    states = request.app["hub"].store.states
    units = {k: ((states.get(v[0]) or {}).get("a") or {}).get("unit_of_measurement") for k, v in stats.items()}
    got = EP.period(kind, stats, rows if isinstance(rows, dict) else {}, now, tz, _start, int(ws), units)
    return ok({**got, "has_cost": bool(stats.get("cost")), "at": now})


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def water(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    app = request.app
    reg = getattr(app["hub"], "registry", None)
    entries, devices = getattr(reg, "entries", {}) or {}, _devices(reg)
    found = FP.find(entries, devices)
    ids = [x for x in [found["main"], found["other"], found["review"], found["now"], *found["fixtures"]] if x]
    may = set(_visible(request, ids))
    return ok({"flowprint": FP.page(found, app["hub"].store.states, entries, devices, may), "at": app["clock"]()})


def _low_level(app: web.Application) -> int:
    try:
        got = app["settings"].store.get("house", "settings")
        return DP.low_level(dict(got.body).get("headers") if got is not None else None)
    except Exception:  # noqa: BLE001 -- no settings yet: as it ships
        return DP.LOW_BATTERY


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def batteries(request: web.Request) -> web.Response:
    asked = [x for x in (request.query.get("ids") or "").split(",") if x]
    if not asked or len(asked) > IDS_MAX or not all(ENTITY_ID.match(x) for x in asked) or set(request.query) - {"ids"}:
        return error(400, "bad_query")
    app = request.app
    reg = getattr(app["hub"], "registry", None)
    entries, states = getattr(reg, "entries", {}) or {}, app["hub"].store.states
    watched = _visible(request, list(dict.fromkeys(asked)))
    found = DP.batteries(watched, entries, device_index(app), states)
    shown = set(_visible(request, list(found)))
    limit = _low_level(app)
    devices = _devices(reg)
    low = []
    for row in DP.low_batteries({b: of for b, of in found.items() if b in shown}, states, limit):
        dev = devices.get((entries.get(row["of"]) or {}).get("device_id") or "") or {}
        name = dev.get("name_by_user") or dev.get("name") or ((states.get(row["of"]) or {}).get("a") or {}).get("friendly_name")
        low.append({**row, "name": str(name or row["of"])})
    return ok({"low": low, "limit": limit, "at": app["clock"]()})


def register(app: web.Application, hub: Any = None) -> None:
    app.router.add_get(PATHS[0], energy_period)
    app.router.add_get(PATHS[1], water)
    app.router.add_get(PATHS[2], batteries)
    app["app_device_index"] = {}
    app.setdefault("public_paths", set()).update(PATHS)
