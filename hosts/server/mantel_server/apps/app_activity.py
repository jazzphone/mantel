"""THE APP'S ACTIVITY AND ALERTS (the iPhone app's CarPlay Today tab on a HomeView, 2026-11-29, the owner: the app does
everything the website does but the dashboard and the room pages).

  GET  /api/app/timeline               the Timeline, newest first, as the screens read it (timeline/api.py ``find``:
                                       the same filters -- family, camera, area, entity, q, since, until, actor, mine,
                                       before, limit -- and every row by its own rules), each picture's address the
                                       app's own (below)
  GET  /api/app/timeline/summary?window=   overnight, today or 24h in words (timeline/digest.py)
  GET  /api/app/timeline/pic?id=       one Timeline picture (timeline/api.py ``pic_answer``: one 404 for everything)
  GET  /api/app/alerts                 the notifications Mantel sent lately (features/notify.py's own log, the last
                                       LOG_KEEP, kept while Mantel runs) that were for this person and about what they
                                       may view, newest first: title, message, when, its snapshot and its mute key
  POST /api/app/alerts/mute            {key, seconds?}: Mute 1 Hour (or up to a day) for that kind of notification,
                                       house-wide, as the screens' notification sheet does: ``control`` on the
                                       Notifications feature, the audit row first (notify.mute)
"""
from __future__ import annotations

from typing import Any

from aiohttp import web

from ..identity.guards import WHY_APP, open_route
from ..identity.sessions import error, ok
from ..storage import audit
from .app_api import _principal
from .app_auth import app_route

ALERTS_MAX = 50
MUTE_MAX = 86400
QUERY = frozenset({"family", "camera", "area", "entity", "q", "since", "until", "actor", "mine", "before", "limit"})
PATHS = ("/api/app/timeline", "/api/app/timeline/summary", "/api/app/timeline/pic", "/api/app/alerts",
         "/api/app/alerts/mute")


def _app_pics(events: list[dict]) -> list[dict]:
    """The rows with each picture's address the app's own (the screens' is a session's route)."""
    out = []
    for e in events:
        pics = e.get("pics")
        if isinstance(pics, list):
            e = {**e, "pics": [{**p, "url": f"/api/app/timeline/pic?id={p.get('id')}"} for p in pics if isinstance(p, dict)]}
        out.append(e)
    return out


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def timeline(request: web.Request) -> web.Response:
    from ..timeline.api import BadQuery, Viewer, find
    if request.app.get("timeline") is None:
        return error(409, "timeline_off", message="The Timeline is off on this Mantel.")
    viewer = Viewer(request.app, _principal(request))
    if not viewer.feature():
        return error(403, "forbidden")
    q = dict(request.query)
    if set(q) - QUERY:
        return error(400, "bad_query")
    try:
        body = find(request.app, viewer, q, request.app["clock"]())
    except BadQuery as exc:
        return error(exc.status, exc.code)
    return ok({**body, "events": _app_pics(body.get("events") or [])})


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def timeline_summary(request: web.Request) -> web.Response:
    from ..timeline import digest
    from ..timeline.api import WINDOWS, Viewer
    if request.app.get("timeline") is None:
        return error(409, "timeline_off", message="The Timeline is off on this Mantel.")
    viewer = Viewer(request.app, _principal(request))
    if not viewer.feature():
        return error(403, "forbidden")
    window = request.query.get("window") or "overnight"
    if window not in WINDOWS or set(request.query) - {"window"}:
        return error(400, "bad_query")
    got = digest.summary(request.app, viewer, window, request.app["clock"]())
    return ok({**got, "events": _app_pics(got.get("events") or [])} if isinstance(got, dict) else got)


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def timeline_pic(request: web.Request) -> web.Response:
    from ..timeline.api import NOT_FOUND, pic_answer
    if request.app.get("timeline") is None or set(request.query) - {"id"}:
        return web.json_response(NOT_FOUND, status=404, headers={"Cache-Control": "no-store"})
    return pic_answer(request, request.query.get("id") or "")


def _for_me(row: dict, keys: set[str], may_see) -> bool:
    users = row.get("users") or []
    if users and not keys & set(users):
        return False
    entity = row.get("entity")
    return not entity or may_see(entity)


@open_route("app_dpop", reads="view", why=WHY_APP)
@app_route
async def alerts(request: web.Request) -> web.Response:
    from ..features.actor import _user_keys
    if request.query:
        return error(400, "bad_query")
    host, authz = request.app.get("features"), request.app.get("authz")
    notifier = getattr(host, "notifier", None)
    if notifier is None or authz is None:
        return ok({"alerts": [], "on": False})
    principal = _principal(request)
    keys = _user_keys(principal)

    def may_see(eid: str) -> bool:
        return authz.may_see(principal, eid) is True
    out = []
    for row in reversed(list(notifier.sent)):
        if not isinstance(row, dict) or not _for_me(row, keys, may_see):
            continue
        snap = row.get("snap")
        out.append({"at": row.get("at"), "title": row.get("title") or "", "message": row.get("message") or "",
                    "entity": row.get("entity"), "important": bool(row.get("important")), "icon": row.get("icon"),
                    "snap": f"/api/app/snap?id={snap}" if isinstance(snap, str) and snap else None,
                    "mute": row.get("mute") if isinstance(row.get("mute"), str) else None})
        if len(out) >= ALERTS_MAX:
            break
    return ok({"alerts": out, "on": bool(host.on("notifications")), "at": request.app["clock"]()})


@open_route("app_dpop", why=WHY_APP)
@app_route
async def alerts_mute(request: web.Request) -> web.Response:
    """Mute one kind of notification for a while, house-wide (the screens' notify_mute, features/host.py): ``control``
    on the Notifications feature (an Adult, an Owner or an Admin by default), the audit row first."""
    host, authz = request.app.get("features"), request.app.get("authz")
    notifier = getattr(host, "notifier", None)
    if notifier is None or authz is None:
        return error(409, "notifications_off")
    try:
        body = await request.json()
    except ValueError:
        return error(400, "invalid_json")
    key, secs = (body or {}).get("key") if isinstance(body, dict) else None, \
        (body or {}).get("seconds", 3600) if isinstance(body, dict) else None
    if not isinstance(body, dict) or set(body) - {"key", "seconds"} or not isinstance(key, str) \
            or not 0 < len(key) <= 200 or isinstance(secs, bool) or not isinstance(secs, int) or not 0 <= secs <= MUTE_MAX:
        return error(400, "invalid")
    principal = _principal(request)
    try:
        allowed = authz.decide(principal.subject, "control", None, feature="notifications").allowed is True
    except Exception:  # noqa: BLE001 -- a failing rule refuses
        allowed = False
    if not allowed:
        return error(403, "forbidden")
    try:
        audit.config(request, principal, "notify.mute", {"key": key, "seconds": secs})
    except audit.Unavailable:
        return error(503, "audit_unavailable")
    return ok({"until": notifier.set_mute(key, secs, principal)})


def register(app: web.Application, hub: Any = None) -> None:
    r = app.router
    r.add_get(PATHS[0], timeline)
    r.add_get(PATHS[1], timeline_summary)
    r.add_get(PATHS[2], timeline_pic)
    r.add_get(PATHS[3], alerts)
    r.add_post(PATHS[4], alerts_mute)
    app.setdefault("public_paths", set()).update(PATHS)
