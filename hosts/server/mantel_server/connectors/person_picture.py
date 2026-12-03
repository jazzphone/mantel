"""Home Assistant person portraits on Mantel's origin, behind the person's view grant.

Only the portrait path stored on that person is fetched. Browser requests cannot
supply upstream URLs, and HA credentials never reach the page or another host.
"""
from __future__ import annotations

import re
from typing import Any, Callable
from urllib.parse import urlsplit

from aiohttp import web

from . import camera_still
from ..identity.guards import guard

PERSON_ID = re.compile(r"^person\.[a-z0-9_]+$")
# KEPT AN HOUR WHEN ASKED FOR BY ITS VERSION (2026-12-02): a screen's portrait URL carries ``v``, the picture path's
# version, so a new picture is a new URL. Sent ``no-store``, every redraw that made a new <img> fetched it again: the
# Kitchen tablet's Calendar page redraws each minute and fetched three 224 KB portraits 783 times a day (130 MB),
# asleep too. ``private``: only that browser keeps it; an hour: a view grant taken away is honored within the hour.
KEEP = "private, max-age=3600"
IMAGE = re.compile(r"^/api/image/serve/[a-zA-Z0-9_-]+/[0-9]+x[0-9]+$")
LOCAL = re.compile(r"^/local/[a-zA-Z0-9_./ -]+$")


def portrait_path(value: Any, ha_url: str = "") -> str | None:
    if not isinstance(value, str) or len(value) > 2048:
        return None
    try:
        parsed = urlsplit(value)
    except ValueError:
        return None
    if parsed.netloc and (not ha_url or (parsed.scheme, parsed.netloc) != (urlsplit(ha_url).scheme, urlsplit(ha_url).netloc)):
        return None
    if parsed.query or parsed.fragment or parsed.username or parsed.password:
        return None
    path = parsed.path
    if any(part in (".", "..", "") for part in path.split("/")[1:]):
        return None
    return path if IMAGE.fullmatch(path) or LOCAL.fullmatch(path) else None


def shape(entity_id: str, state: dict, base: str = "", ha_url: str = "") -> dict:
    if not PERSON_ID.fullmatch(entity_id):
        return state
    attrs = state.get("a") or {}
    pic = attrs.get("entity_picture")
    if portrait_path(pic, ha_url) is None:
        return state
    url = f"{base}/api/person/{entity_id}/picture?v={camera_still.version_of(pic)}"
    return {**state, "a": {**attrs, "entity_picture": url}}


def register(app: web.Application, hub: Any, authz: Any, token: Callable[[], str] | str) -> None:
    get_token = token if callable(token) else lambda: token

    async def serve(request: web.Request, entity_id: str, cache: str = "no-store") -> web.StreamResponse:
        """A person's portrait (a ``person.*`` id already checked) for whoever asks: ``authz.may_see`` decides. The
        screens' route below and the app's (apps/app_today.py) answer through this."""
        if authz.may_see(authz.principal(request), entity_id) is not True:
            return camera_still._error(403, "forbidden")
        state = hub.store.states.get(entity_id) or {}
        cfg = request.app["cfg"]
        path = portrait_path((state.get("a") or {}).get("entity_picture"), cfg.ha_url)
        if path is None:
            return camera_still._error(404, "no_portrait")
        return await camera_still.proxy_image(request, cfg.ha_url.rstrip("/") + path, {}, get_token(),
                                              "person portrait", "portrait_unavailable", "no_portrait", cache)
    app["person_picture_serve"] = serve

    # any session; the roles decide each person (authz.may_see)
    @guard("signed_in", reads="view", preview=True,
           stream="bounded:one picture, 20 MB at most (camera_still.MAX_BYTES)")
    async def picture(request: web.Request) -> web.StreamResponse:
        entity_id = request.match_info["entity_id"]
        if not PERSON_ID.fullmatch(entity_id):
            return camera_still._error(404, "not_a_person")
        if authz.may_see(authz.principal(request), entity_id) is not True:
            return camera_still._error(403, "forbidden")
        if set(request.query) - {"v", "_hk"}:
            return camera_still._error(400, "bad_query")
        pic = ((hub.store.states.get(entity_id) or {}).get("a") or {}).get("entity_picture")
        current = isinstance(pic, str) and request.query.get("v") == camera_still.version_of(pic)
        return await serve(request, entity_id, KEEP if current else "no-store")

    app.router.add_get("/api/person/{entity_id}/picture", picture)
