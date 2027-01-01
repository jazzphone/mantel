"""THE APP'S TODAY TAB (the iPhone app's CarPlay page on a HomeView, 2026-11-29, the owner: the app does everything the
website does but the dashboard and the room pages): the calendar and to-do lists, the weather, the timers and who's home.

  GET /api/app/calendar?days=          the house's calendars the person may view (Calendar's own list: the house's
                                       chosen calendars, else every one) and their events from the start of today for
                                       ``days`` days (1 to 14, 3 unless asked): {calendars: [{entity_id, name, color}],
                                       events: [{calendar, summary, start, end, all_day, location, description, uid}]}
  GET /api/app/todo                    the to-do lists the person may view: [{entity_id, name, left}]
  GET /api/app/todo?entity=&done=1     one list's items (hk_core.todo.items, as the screens read it); checking one off
                                       or adding one is ``todo.update_item`` / ``todo.add_item`` through
                                       /api/app/command
  GET /api/app/weather                 the house's weather (Weather's entity, else the first) now, and its daily and
                                       hourly forecast (Home Assistant's weather/subscribe_forecast, as the screens',
                                       kept FORECAST_KEEP seconds)
  GET /api/app/timers                  the Timers page: the quick-start presets and names, the rooms a timer may ring
                                       in, what runs and what rings, the HomePods' timers and alarms (Timers' sensor);
                                       starting one is script.quick_timer_start {duration, name?, rings_in?} through
                                       /api/app/command with no entity
  GET /api/app/people                  the people the person may view: home or where, since when, and whether a
                                       portrait is there
  GET /api/app/person/picture?id=      a person's portrait (person_picture.py's rule: view on the person)
"""
from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from aiohttp import web

from hk_core import todo as TODO
from hk_core.timers import SENSOR as TIMERS_SENSOR

from ..connectors import person_picture as PP
from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from .app_api import _principal, _visible
from .app_auth import app_route

DAYS_DEFAULT, DAYS_MAX = 3, 14
EVENTS_MAX = 300
FORECAST_KEEP = 600.0
FORECAST_WAIT = 8.0
DAILY_MAX, HOURLY_MAX = 10, 24
FORECAST_KEYS = ("datetime", "condition", "temperature", "templow", "precipitation_probability", "precipitation",
                 "wind_speed", "humidity", "is_daytime", "uv_index")
WEATHER_ATTRS = ("temperature", "apparent_temperature", "humidity", "pressure", "wind_speed", "wind_bearing",
                 "wind_gust_speed", "uv_index", "visibility", "dew_point", "cloud_coverage", "temperature_unit",
                 "pressure_unit", "wind_speed_unit", "visibility_unit", "precipitation_unit", "friendly_name")
PEOPLE_MAX = 40
PATHS = ("/api/app/calendar", "/api/app/todo", "/api/app/weather", "/api/app/timers", "/api/app/people",
         "/api/app/person/picture")


def _house(app: web.Application) -> dict[str, Any]:
    settings = app.get("settings")
    try:
        return settings.house_settings() if settings is not None else {}
    except Exception:  # noqa: BLE001 -- no settings yet: the defaults' choices (none)
        return {}


def _name(states: dict, eid: str) -> str:
    st = states.get(eid) or {}
    return str((st.get("a") or {}).get("friendly_name") or eid.split(".", 1)[1].replace("_", " ").title())


def _zone(app: web.Application) -> ZoneInfo:
    try:
        return ZoneInfo(getattr(app.get("authz"), "tz", None) or "UTC")
    except Exception:  # noqa: BLE001
        return ZoneInfo("UTC")


# -- the calendar -------------------------------------------------------------------------------------------------------
def calendar_ids(app: web.Application) -> list[str]:
    """Calendar's own list (hk-settings-module-house.js calendarIds): the house's chosen calendars that exist, else
    every calendar A to Z."""
    states = app["hub"].store.states
    chosen = [e for e in ((_house(app).get("calendar") or {}).get("entities") or []) if isinstance(e, str) and e in states]
    return chosen or sorted(e for e in states if e.startswith("calendar."))


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def calendar(request: web.Request) -> web.Response:
    from ..feature_watch import as_get_events
    from ..ha.readproxy import ReadBlocked
    if set(request.query) - {"days"}:
        return error(400, "bad_query")
    try:
        days = int(request.query.get("days") or DAYS_DEFAULT)
    except ValueError:
        return error(400, "bad_query")
    if not 1 <= days <= DAYS_MAX:
        return error(400, "bad_query", message=f"days: 1 to {DAYS_MAX}")
    reads = request.app.get("filtered_reads")
    if reads is None:
        return error(503, "not_ready")
    app = request.app
    states, colors = app["hub"].store.states, (_house(app).get("calendar") or {}).get("colors") or {}
    cals = _visible(request, calendar_ids(app))
    start = datetime.fromtimestamp(app["clock"](), _zone(app)).replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=days)
    out, events = [], []

    async def one(eid: str) -> None:
        try:
            got = await reads.calendar_events(_principal(request), eid, start.isoformat(), end.isoformat())
        except (ReadBlocked, PermissionError, LookupError, ValueError):
            return
        except Exception:  # noqa: BLE001 -- one calendar that won't answer never empties the others
            return
        for ev in got if isinstance(got, list) else []:
            row = as_get_events(ev)
            if row is not None:
                events.append({"calendar": eid, **row, "all_day": "T" not in str(row["start"])})
    await asyncio.gather(*(one(e) for e in cals))
    for eid in cals:
        c = colors.get(eid) if isinstance(colors, dict) else None
        out.append({"entity_id": eid, "name": _name(states, eid), "color": c if isinstance(c, str) else None})
    events.sort(key=lambda e: (str(e["start"]), e["calendar"]))
    return ok({"calendars": out, "events": events[:EVENTS_MAX], "start": start.isoformat(), "end": end.isoformat(),
               "at": app["clock"]()})


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def todo(request: web.Request) -> web.Response:
    if set(request.query) - {"entity", "done"}:
        return error(400, "bad_query")
    states = request.app["hub"].store.states
    eid = request.query.get("entity")
    if eid is None:
        lists = _visible(request, sorted(e for e in states if e.startswith("todo.")))
        out = []
        for e in lists:
            try:
                left = int((states.get(e) or {}).get("s"))
            except (TypeError, ValueError):
                left = None
            out.append({"entity_id": e, "name": _name(states, e), "left": left})
        return ok({"lists": out})
    if not TODO.valid_list(eid) or eid not in states or not _visible(request, [eid]):
        return error(404, "not_found")
    host = request.app.get("features")
    if host is None:
        return error(503, "not_ready")
    try:
        got = await TODO.items(host.house, eid, completed=request.query.get("done") in ("1", "true"),
                               context=_principal(request))
    except Exception as exc:  # noqa: BLE001 -- refused (commands off) or unanswered: no items, and why
        return ok({"entity_id": eid, "name": _name(states, eid), "left": None, "items": [],
                   "refused": getattr(exc, "code", None) or type(exc).__name__})
    return ok(got)


# -- the weather --------------------------------------------------------------------------------------------------------
def weather_id(app: web.Application) -> str | None:
    states = app["hub"].store.states
    chosen = (_house(app).get("weather") or {}).get("entity")
    if isinstance(chosen, str) and chosen in states:
        return chosen
    return next((e for e in sorted(states) if e.startswith("weather.")), None)


async def _forecast(request: web.Request, eid: str, kind: str) -> list[dict[str, Any]] | None:
    """One forecast, kept FORECAST_KEEP seconds for everyone (the person's view was checked first)."""
    keep = request.app["app_forecasts"]
    now = request.app["clock"]()
    hit = keep.get((eid, kind))
    if hit is not None and hit[0] > now:
        return hit[1]
    reads = request.app.get("filtered_reads")
    if reads is None:
        return None
    out = await read_forecast(lambda msg, on_event: reads.subscribe(_principal(request), msg, on_event), eid, kind)
    if out is not None:
        keep[(eid, kind)] = (now + FORECAST_KEEP, out)
    return out


async def read_forecast(subscribe: Callable[..., Awaitable[Callable[[], Awaitable[None]]]], eid: str, kind: str
                        ) -> list[dict[str, Any]] | None:
    """Home Assistant's forecast subscription (``subscribe(msg, on_event)`` -> how to let it go), its first answer, then
    let go. None: refused or unanswered."""
    got: asyncio.Future = asyncio.get_running_loop().create_future()

    def on_event(ev: dict) -> None:
        if not got.done():
            got.set_result(ev)
    try:
        stop = await subscribe({"type": "weather/subscribe_forecast", "entity_id": eid, "forecast_type": kind}, on_event)
    except Exception:  # noqa: BLE001 -- refused or unanswered: no forecast
        return None
    try:
        ev = await asyncio.wait_for(got, FORECAST_WAIT)
    except asyncio.TimeoutError:
        return None
    finally:
        try:
            await stop()
        except Exception:  # noqa: BLE001
            pass
    rows = (ev.get("forecast") if isinstance(ev, dict) else None) or []
    out = [{k: r.get(k) for k in FORECAST_KEYS if k in r} for r in rows if isinstance(r, dict)]
    return out[:DAILY_MAX if kind == "daily" else HOURLY_MAX]


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def weather(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    eid = weather_id(request.app)
    if eid is None:
        return error(404, "no_weather", message="This house has no weather.")
    if not _visible(request, [eid]):
        return error(403, "forbidden")
    st = request.app["hub"].store.states.get(eid) or {}
    a = st.get("a") or {}
    daily, hourly = await asyncio.gather(_forecast(request, eid, "daily"), _forecast(request, eid, "hourly"))
    return ok({"entity_id": eid, "condition": st.get("s"), "now": {k: a[k] for k in WEATHER_ATTRS if k in a},
               "daily": daily or [], "hourly": hourly or [], "at": request.app["clock"]()})


# -- timers -------------------------------------------------------------------------------------------------------------
@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def timers(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    states = request.app["hub"].store.states
    look = (_house(request.app).get("headers") or {}).get("timers") or {}
    a = (states.get(TIMERS_SENSOR) or {}).get("a") or {}
    running = [r for r in a.get("running") or [] if isinstance(r, dict)]
    ringing = [r for r in a.get("ringing") or [] if isinstance(r, dict)]
    may = set(_visible(request, [str(r.get("entity_id")) for r in running + ringing if r.get("entity_id")]))
    homepod = a.get("homepod") if isinstance(a.get("homepod"), dict) else {}
    return ok({"presets": [p for p in look.get("presets") or [] if isinstance(p, (int, float))],
               "names": [n for n in look.get("names") or [] if isinstance(n, str)],
               "rooms": [r for r in a.get("rooms") or [] if isinstance(r, dict)],
               "running": [r for r in running if r.get("entity_id") in may],
               "ringing": [r for r in ringing if r.get("entity_id") in may],
               # (the sensor keys the HomePods' timers by speaker: the app reads a list, each row naming its HomePod)
               "homepod": {"timers": [{"homepod": k, **v} if isinstance(v, dict) else {"homepod": k}
                                      for k, v in (homepod.get("timers") or {}).items()]
                           if isinstance(homepod.get("timers"), dict) else list(homepod.get("timers") or []),
                           "alarms": [a for a in homepod.get("alarms") or [] if isinstance(a, dict)]},
               "can_start": "script.quick_timer_start" in states, "at": request.app["clock"]()})


# -- who's home ---------------------------------------------------------------------------------------------------------
def _where(state: Any, states: dict) -> str:
    s = str(state or "")
    if s == "home":
        return "Home"
    if s in ("not_home", ""):
        return "Away"
    if s in ("unknown", "unavailable"):
        return "Unknown"
    zone = states.get(f"zone.{s}") or {}
    return str((zone.get("a") or {}).get("friendly_name") or s.replace("_", " ").title())


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def people(request: web.Request) -> web.Response:
    if request.query:
        return error(400, "bad_query")
    states, ha_url = request.app["hub"].store.states, request.app["cfg"].ha_url
    out = []
    for eid in _visible(request, sorted(e for e in states if e.startswith("person.")))[:PEOPLE_MAX]:
        st = states.get(eid) or {}
        pic = PP.portrait_path((st.get("a") or {}).get("entity_picture"), ha_url)
        out.append({"entity_id": eid, "name": _name(states, eid), "home": st.get("s") == "home",
                    "where": _where(st.get("s"), states), "since": st.get("lc"),
                    "picture": f"/api/app/person/picture?id={eid}" if pic else None})
    out.sort(key=lambda p: (not p["home"], p["name"].lower()))
    return ok({"people": out, "at": request.app["clock"]()})


@open_route("app_dpop", reads="view", why=WHY_APP, stream="bounded:one picture, 20 MB at most (camera_still.MAX_BYTES)")
@app_route
async def person_picture(request: web.Request) -> web.StreamResponse:
    serve = request.app.get("person_picture_serve")
    eid = request.query.get("id") or ""
    if serve is None or not PP.PERSON_ID.fullmatch(eid) or set(request.query) - {"id"}:
        return error(404, "not_found")
    return await serve(request, eid)


def register(app: web.Application, hub: Any = None) -> None:
    app["app_forecasts"] = {}                 # (weather_id, kind) -> (until, forecast): _forecast
    for path, handler in zip(PATHS, (calendar, todo, weather, timers, people, person_picture)):
        app.router.add_get(path, handler)
    app.setdefault("public_paths", set()).update(PATHS)
