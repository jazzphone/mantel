"""Client-facing side: a WebSocket hub on loopback, a /dev test page, and a few read-only JSON endpoints.

Client protocol (JSON text frames, /ws):
  -> {"type":"subscribe","entity_ids":[...],"areas":[...],"min_interval":0}
  <- {"type":"snapshot","entities":{id:{s,a,lc,lu}},"missing":[...],"registry":"<digest>"}
  <- {"type":"registry","digest":"<digest>"}   the registry this session may see changed (registry_feed.py)
  <- {"type":"diff","changes":{id:{"+":{...},"-":{"a":[...]}}},"added":{...},"removed":[...]}
  -> {"type":"unsubscribe"} | {"type":"ping"} | {"type":"watch_stats"}
  -> any type in app["ws_handlers"] (P3.4: read, read_subscribe, read_unsubscribe, read_api, ma/*)
Anything that looks like a command gets {"type":"error","code":"commands_disabled"} -- unless the
server's operator turned the command gateway on (cfg.commands_enabled), in which case the socket
first receives {"type":"capabilities","commands":true,...} and {"type":"command",...} messages go
to gateway.py (RBAC, the Alarm PIN for the alarm, audit, then Home Assistant).

P3.7 wiring (build_app): every slice's register(); one Principal per socket (authz.py: the session's
user and device, the door, the fresh factor) whose RBAC gate filters the socket's view and whose
identity the connectors and the gateway decide with; a once-a-minute policy tick (schedules, guest
windows, revocations); the house time zone from HA's get_config, with cfg.house_tz as the fallback.
"""
from __future__ import annotations

import asyncio
import json
import logging
import secrets
import time
from importlib.resources import files
from pathlib import Path
from urllib.parse import urlparse

import aiohttp
from aiohttp import WSCloseCode, WSMsgType, web

from .pages import about
from . import music
from .network import frame_origins
from .identity import accounts, auth, pins, rbac_store, sessions
from . import alarm_pin, devices, health, settings_store
from .cameras import live_tv
from .network import connect_pairing, ingress
from .cameras import cameras_direct, protect_connector
from .ha import gateway, readproxy
from .pages import admin_page, screens
from . import connections, features, linked, phones
from .intercom import talk_relay
from .linked import (
    linked_house, linked_owners, linked_pairing, linked_files, linked_reads, linked_settings, linked_actions,
)
from .storage import atrest, backup, user_files
from .cameras import photos
from .ha import people_ha, supervisor_discovery
from .identity import login_page, service_accounts
from .cameras import camera_setup, media_proxy
from .pages import default_screens, docs_pages
from . import ma_page, route_table, tablet_links
from .storage import user_data
from .network import direct, direct_tls, proxy_check, proxy_trust, security_headers
from .ha import ha_dashboards, socket_reads
from . import alerts, timeline, hk_cards, live, mcp, performance, server_settings
from .pages import page_health, setup_guide
from .apps import app_shell
from .identity import cf_access, device_claim, guards
from .apps import android as android_app
from .apps import tablet_app
from .identity.authz import Authz, Principal, resolve_door
from .config import Config
from .connectors import REFUSE_ALL, Ctx, Hooks
from .connectors import camera as camera_connector
from .connectors import camera_still, media_art, media_photos, person_picture
from .connectors import ma as ma_connector
from .ha.ha_oauth import HaOAuth
from .ha.readproxy import ReadProxy
from .storage.store import Store
from .ha.ha_client import HaClient, commander_for
from .ha.ha_client import SERVER_WRITES
from .ha.registry import Registry
from .ha.registry_feed import PUSH_DELAY, RegistryBodies, RegistryFeed
from .ha.state import StateStore
from .stats import Counter
from .view import ClientView, Coalescing, visible_ids
from hk_core.settings import model as settings_model

POLICY_TICK = 60.0          # seconds between re-checks of what each socket may see (schedules, revocations)

log = logging.getLogger("mantel.server")

COMMAND_TYPES = frozenset({"call_service", "command", "cmd", "service", "fire_event", "execute", "turn_on", "turn_off"})
# what a read-only socket (a screen preview, mcp/preview.py) may send besides subscribe/unsubscribe/ping: reads only
PREVIEW_TYPES = frozenset({"read", "read_subscribe", "read_unsubscribe", "read_api"})
# ... and which reads: each read type's own declaration (socket_reads.py: preview=)
COMMANDS_DISABLED = {
    "type": "error",
    "code": "commands_disabled",
    "message": "Commands are disabled on this server. It is read-only and never calls a Home Assistant service.",
}


def classify(msg: object) -> str:
    """'subscribe' | 'unsubscribe' | 'ping' | 'watch_stats' | 'command' | 'invalid' | 'unknown'."""
    if not isinstance(msg, dict):
        return "invalid"
    kind = msg.get("type")
    if kind in ("subscribe", "unsubscribe", "ping", "watch_stats", "read", "read_subscribe", "read_unsubscribe"):
        return kind
    if kind in COMMAND_TYPES or "cmd" in msg or "service" in msg:
        return "command"
    return "unknown"


class Hub:
    def __init__(self, cfg: Config) -> None:
        self.cfg = cfg
        self.store = StateStore()
        self.registry = Registry()
        self.coalescing = Coalescing(cfg.default_interval, list(cfg.overrides))
        self.sessions: set[ClientSession] = set()
        self.ha: HaClient | None = None
        self.readproxy: ReadProxy | None = None
        self.registry_feed = RegistryFeed(self)       # the `registry` frames (registry_feed.py)
        self.registry_push_delay = PUSH_DELAY
        self.registry_bodies = RegistryBodies()       # /api/registry's bodies, by filtered digest
        self._registry_due = False                    # the pages' re-resolve, due at the end of a burst (on_registry)
        # what else hears every batch, after the sessions (the House Timeline's tap): each must be cheap and never
        # wait for the disk; one that raises is logged and the others still run
        self.taps: list = []
        # what corrects a batch ahead of the sessions, and may add to it (timers.py: the running-timers sensor)
        self.overlays: list = []

    def on_change(self, changed: set[str]) -> None:
        for overlay in self.overlays:
            try:
                changed = overlay(changed)
            except Exception:  # noqa: BLE001 -- an overlay never breaks the hub
                log.exception("a hub overlay failed (%d changes)", len(changed))
        performance.STATS.events(len(changed))
        for s in self.sessions:
            if s.view.on_change(changed):
                s.wake.set()
        for tap in self.taps:
            try:
                tap(changed)
            except Exception:  # noqa: BLE001 -- a tap never breaks the hub
                log.exception("a hub tap failed (%d changes)", len(changed))

    def on_registry(self) -> None:
        """The registries changed: every page's view resolves its areas again, and its registry check is due. A change
        comes as a burst in one callback: Home Assistant's reload, then each overlay (Live TV, the direct cameras,
        Protect) merging its own entries in and saying so. The pages resolve once, at the end of it, not once for each
        (2026-12-10: four times for each page, in the freeze a registry change made of Mantel)."""
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:                          # no loop (a hub built before the server runs): at once
            self._registry_now()
            return
        if not self._registry_due:
            self._registry_due = True
            loop.call_soon(self._registry_now)

    def _registry_now(self) -> None:
        self._registry_due = False
        for s in self.sessions:
            s.view.registry_changed()
            s.wake.set()
        self.registry_feed.changed()


class ClientSession:
    def __init__(self, hub: Hub, ws: web.WebSocketResponse, principal: Principal | None = None,
                 app: web.Application | None = None, base: str = "") -> None:
        self.hub = hub
        self.ws = ws
        self.app = app
        self.principal = principal  # None only in a bare app with no sign-in (tests of the hub itself)
        gate = principal.gate if principal is not None else None
        # `base`: the page's Ingress prefix ('' elsewhere), for the camera still URLs states carry
        self.view = ClientView(hub.store, hub.registry, hub.coalescing, gate=gate, shape=media_art.page_shaper(base, hub.cfg.ha_url))
        self.wake = asyncio.Event()
        self.tx = Counter()  # snapshot + diff frames only (stats frames are excluded)
        self.subscribed = False
        self.watch = False
        self.registry_digest: str | None = None   # the registry digest this page was last told (registry_feed.py)
        # P3.4's per-connection context: the connectors' handlers answer through it, and close() ends
        # every subscription they opened (WebRTC sessions, forecasts, MA events)
        self.ctx = Ctx(send=self.send, identity=principal, live=app.get("live") if app is not None else None)
        self.read_only = bool(getattr(getattr(principal, "identity", None), "read_only", False))
        self.tasks: set[asyncio.Task] = set()
        self.gone = False  # the socket closed under a send (_went_away)
        who = getattr(principal, "device", None) or getattr(principal, "user", None)
        self.who = getattr(who, "name", None) or "a page"

    def spawn(self, coro) -> None:
        t = asyncio.get_running_loop().create_task(coro)
        self.tasks.add(t)
        t.add_done_callback(self.tasks.discard)

    async def send_quiet(self, msg: dict) -> None:
        await self.send(msg, count=False)

    async def send(self, msg: dict, count: bool = True) -> None:
        if self.gone:
            return
        data = json.dumps(msg, separators=(",", ":"))
        if count:
            self.tx.add(len(data))
        # Phase 25 E1: a page that went away mid-send is expected (a tablet sleeping, a reload). aiohttp sends a big
        # compressed frame in a task of its own behind a shield; when this send is cancelled (run() ending) that task
        # fails later with nobody to read it ("Task exception was never retrieved"). Our own shielded task keeps it
        # awaited, and _read_send_error reads its end whatever happens to the caller.
        sent = asyncio.ensure_future(self.ws.send_str(data))
        sent.add_done_callback(self._read_send_error)
        try:
            await asyncio.shield(sent)
        except ConnectionResetError:  # aiohttp's ClientConnectionResetError is one
            self._went_away()

    def _read_send_error(self, sent: asyncio.Future) -> None:
        if not sent.cancelled() and isinstance(sent.exception(), ConnectionResetError):
            self._went_away()

    def _went_away(self) -> None:
        """Said once per page, at debug level, with no traceback: the rest of its sends are dropped."""
        if not self.gone:
            self.gone = True
            log.debug("a page went away mid-send (%s); its later sends are dropped", self.who)

    async def pump(self) -> None:
        loop = asyncio.get_running_loop()
        while True:
            self.wake.clear()  # clear before flushing so a change during the send is not lost
            t0 = time.perf_counter()
            msg, due = self.view.flush(loop.time()) if self.subscribed else (None, None)
            if msg:
                await self.send(msg)
                performance.STATS.fanout((time.perf_counter() - t0) * 1000)    # About -> Performance
            timeout = None if due is None else max(0.0, due - loop.time())
            try:
                await asyncio.wait_for(self.wake.wait(), timeout)
            except asyncio.TimeoutError:
                pass

    async def stats_loop(self) -> None:
        ha = self.hub.ha
        last = (time.monotonic(), ha.rx.msgs, ha.rx.bytes, self.tx.msgs, self.tx.bytes)
        while True:
            await asyncio.sleep(1.0)
            if not self.watch:
                continue
            cur = (time.monotonic(), ha.rx.msgs, ha.rx.bytes, self.tx.msgs, self.tx.bytes)
            dt = max(cur[0] - last[0], 1e-6)
            await self.send({
                "type": "stats",
                "upstream": {"msgs_s": (cur[1] - last[1]) / dt, "bytes_s": (cur[2] - last[2]) / dt,
                             "msgs": cur[1], "bytes": cur[2]},
                "client": {"msgs_s": (cur[3] - last[3]) / dt, "bytes_s": (cur[4] - last[4]) / dt,
                           "msgs": cur[3], "bytes": cur[4], "selected": len(self.view.selected)},
                "ha_entities": len(self.hub.store.states),
            }, count=False)
            last = cur

    async def handle(self, raw: str) -> None:
        try:
            msg = json.loads(raw)
        except ValueError:
            await self.send({"type": "error", "code": "invalid_json"}, count=False)
            return
        kind = classify(msg)
        if self.read_only and kind == "command" or self.read_only and kind == "unknown" and \
                not (isinstance(msg, dict) and msg.get("type") in PREVIEW_TYPES):
            # a screen preview an assistant opened (mcp/preview.py) looks and never changes anything
            err = {"type": "error", "code": "read_only", "message": "this is a preview: it changes nothing"}
            if isinstance(msg, dict) and "id" in msg:
                err["id"] = msg["id"]
            await self.send(err, count=False)
            return
        if self.read_only and isinstance(msg, dict) and msg.get("type") == "read_api" and \
                not socket_reads.preview_allows("read_api"):
            await self.send({"type": "read_result", "id": msg.get("id"),
                             "error": {"code": "read_only", "message": "a preview reads what its screen shows only"}},
                            count=False)
            return
        if self.read_only and kind in ("read", "read_subscribe") and isinstance(msg, dict) and \
                not (isinstance(msg.get("msg"), dict) and socket_reads.preview_allows(msg["msg"].get("type"))):
            # a screen preview reads what a screen draws from, not the rest of the house's management
            await self.send({"type": "read_result", "id": msg.get("id"),
                             "error": {"code": "read_only", "message": "a preview reads what its screen shows only"}},
                            count=False)
            return
        if kind == "command":
            gw = self.app.get("gateway") if self.app is not None else None
            if gw is not None and self.principal is not None and isinstance(msg, dict) and msg.get("type") == "command":
                self.spawn(gw.handle(self.principal, msg, self.send_quiet))
                return
            if gw is not None:
                err = {"type": "error", "code": "invalid_command",
                       "message": 'send {"type": "command", "kind": "service"|"ws"|"http"|"ma", ...}'}
            else:
                err = dict(COMMANDS_DISABLED)
                log.warning("blocked a command-type message from a client")
            if "id" in msg:
                err["id"] = msg["id"]
            await self.send(err, count=False)
        elif kind == "subscribe":
            ids = [e for e in msg.get("entity_ids") or [] if isinstance(e, str)]
            areas = [a for a in msg.get("areas") or [] if isinstance(a, str)]
            try:
                self.view.client_min = max(0.0, float(msg.get("min_interval") or 0.0))
            except (TypeError, ValueError):
                self.view.client_min = 0.0
            now = asyncio.get_running_loop().time()
            # (a narrowed page's next narrowed set: only what changed -- view.select_delta; anything else, the whole set)
            if msg.get("delta") and not msg.get("all") and self.subscribed and not self.view.all:
                snap = self.view.select_delta(ids, areas, now)
            else:
                snap = self.view.select(ids, areas, now, all_entities=bool(msg.get("all")))
            snap["registry"] = self.hub.registry_feed.digest_for(self)
            self.subscribed = True
            await self.send(snap)
        elif kind == "unsubscribe":
            self.subscribed = False
            self.view.select([], [], 0.0)
        elif kind == "ping":
            await self.send({"type": "pong"}, count=False)
        elif kind == "watch_stats":
            self.watch = True
        else:
            # P3.4's handler table (reads, camera signaling, MA reads): after classify(), so nothing
            # command-shaped ever reaches a connector whatever is registered there
            handlers = self.app.get("ws_handlers", {}) if self.app is not None else {}
            handler = handlers.get(msg.get("type")) if isinstance(msg, dict) else None
            if handler is None:
                await self.send({"type": "error", "code": "unknown_type"}, count=False)
            else:
                self.spawn(handler(self.ctx, msg))

    async def close(self, why: str) -> None:
        """live.py: a revocation, the tick or commands turned on or off. The page reconnects (and is told whether
        it may offer actions); one whose session ended is refused at the door."""
        if why == live.SHUTDOWN:
            await self.ws.close(code=WSCloseCode.GOING_AWAY, message=b"server shutting down")
        else:
            await self.ws.close()

    def recheck(self) -> bool:
        """The principal was read again (live.Live.check): what the socket may see is worked out again."""
        self.view.policy_changed()
        self.wake.set()
        return True

    async def run(self) -> None:
        tasks = [asyncio.create_task(self.pump()), asyncio.create_task(self.stats_loop())]
        try:
            gw = self.app.get("gateway") if self.app is not None else None
            if gw is not None:  # only when the operator turned commands on: the page then offers actions
                await self.send(gw.capabilities(self.principal), count=False)
            async for m in self.ws:
                if m.type == WSMsgType.TEXT:
                    await self.handle(m.data)
                elif m.type in (WSMsgType.ERROR, WSMsgType.CLOSE):
                    break
        finally:
            for t in tasks:
                t.cancel()
            for t in list(self.tasks):
                t.cancel()
            await self.ctx.close()


@web.middleware
async def loopback_only(request: web.Request, handler):
    """Defense against DNS rebinding and cross-site WebSocket hijacking on localhost."""
    hostname = request.host.rsplit(":", 1)[0] if not request.host.endswith("]") else request.host
    hub = request.app.get("hub")
    allowed = hub.cfg.host_allowed(hostname) if hub is not None else hostname in {"127.0.0.1", "localhost", "[::1]"}
    if hub is not None and direct.is_direct(request):
        allowed = direct.host_allowed(hub.cfg, hostname)    # the App's direct listener: Mantel's own names only
    # a paired Connect App reaches Mantel by whatever address it was given (mutual TLS is the defence
    # against rebinding there); the browser's own host rides in X-Forwarded-Host (ingress.origin_ok)
    allowed = allowed or request.get("connect_peer") is not None
    # Mantel Link by address on that listener: a machine with its own proof, never a browser (it refuses an Origin)
    allowed = allowed or bool(request.get("link_direct"))
    if not allowed:  # container mode adds the public name (--public-url / --allow-host); loopback otherwise
        raise web.HTTPForbidden(text="bad Host")
    origin = request.headers.get("Origin")
    # through HA's Ingress (HA App mode) the browser's host may arrive as X-Forwarded-Host (ingress.py)
    if origin and urlparse(origin).netloc != request.host and not ingress.origin_ok(request, urlparse(origin).netloc):
        raise web.HTTPForbidden(text="bad Origin")
    return await handler(request)


@guards.guard("signed_in", reads="view", stream="live:hub", preview=True)
async def ws_handler(request: web.Request) -> web.StreamResponse:
    hub: Hub = request.app["hub"]
    ws = web.WebSocketResponse(heartbeat=30, max_msg_size=1 << 20)
    authz: Authz | None = request.app.get("authz")
    principal = authz.principal(request) if authz is not None else None
    await ws.prepare(request)
    session = ClientSession(hub, ws, principal, request.app, base=request.get("mantel_base", ""))
    hub.sessions.add(session)
    entry = live.of(request.app).add("hub", principal, session.close, recheck=session.recheck) \
        if live.of(request.app) is not None else None
    try:
        await session.run()
    finally:
        hub.sessions.discard(session)
        if entry is not None:
            entry.forget()
    return ws


def _dev_html():
    """static/dev.html, the developer's landing page (/dev): in a checkout only. The HA App's stager and the Docker
    image (.dockerignore) leave it out."""
    return files("mantel_server").joinpath("static/dev.html")


@guards.guard("signed_in", reads="none",
              why="a page shell; the data behind it is read through guarded routes and the socket", preview=True)
async def root(request: web.Request) -> web.Response:
    # always the screens: in a checkout /dev is opened by its address. It was the landing page wherever dev.html
    # existed, so Docker and the LXC (whose image had it) sent people to the developer's page (the owner, 2026-11-02)
    raise web.HTTPFound("/home")


@guards.guard("signed_in", reads="none",
              why="a page shell; the data behind it is read through guarded routes and the socket")
async def dev_page(request: web.Request) -> web.Response:
    if not _dev_html().is_file():
        raise web.HTTPNotFound()
    html = _dev_html().read_text()
    return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-store"})


def request_gate(request: web.Request):
    """The RBAC read filter for a REST read (the same gate a socket of this identity gets)."""
    authz: Authz | None = request.app.get("authz")
    return authz.principal(request).gate if authz is not None else None


@guards.guard("signed_in", reads="view")
async def api_entities(request: web.Request) -> web.Response:
    hub: Hub = request.app["hub"]
    reg = hub.registry
    gate = request_gate(request)
    out = []
    for eid, st in hub.store.states.items():
        if gate is not None and not gate.visible(eid):
            continue
        area = reg.entity_area.get(eid)
        out.append({"id": eid, "name": st["a"].get("friendly_name") or "", "area": reg.areas.get(area, "") if area else ""})
    out.sort(key=lambda e: e["id"])
    return web.json_response(out)


@guards.guard("signed_in", reads="view")
async def api_areas(request: web.Request) -> web.Response:
    """The areas with what this person may view in each (the route table, 2026-11-03: it listed every area and its
    count to any session, a Child's too). An Owner or Admin sees every area, as before."""
    from .identity.accounts import MANAGERS
    reg = request.app["hub"].registry
    ident = guards.ident(request)
    manager = ident.device is None and ident.user is not None and ident.user.role in MANAGERS
    gate = None if manager else request_gate(request)
    out = []
    for a, n in sorted(reg.areas.items(), key=lambda kv: kv[1]):
        ids = reg.by_area.get(a, ())
        if gate is not None:
            ids = visible_ids(gate, ids)
            if not ids:
                continue
        out.append({"id": a, "name": n, "entities": len(ids)})
    return web.json_response(out)


@guards.guard("manager", reads="admin")     # the busiest entities and every screen: no page reads it (decision 3)
async def api_stats(request: web.Request) -> web.Response:
    hub: Hub = request.app["hub"]
    ha = hub.ha
    return web.json_response({
        "time": time.time(),
        "ha_connected_since": ha.connected_since,
        "ha_entities": len(hub.store.states),
        "upstream": {**ha.rx.as_dict(), "initial_snapshot_bytes": ha.initial_bytes,
                     "sent": ha.tx.as_dict(),
                     "entity_updates": ha.entity_updates,
                     "big_frames": ha.biggest,
                     "top_entities": ha.updates_by_entity.most_common(15),
                     "by_type": {k: v.as_dict() for k, v in ha.rx_types.items()}},
        "clients": [{**s.tx.as_dict(), "selected": len(s.view.selected), "subscribed": s.subscribed}
                    for s in hub.sessions],
    })


WEB_TYPES = frozenset({".woff2", ".woff", ".ttf", ".otf", ".css", ".js", ".mjs", ".map", ".html", ".json", ".svg",
                       ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".avif", ".webm", ".mp4", ".txt"})
NO_CACHE = {"Cache-Control": "no-cache"}
# CACHE THAT LASTS (2026-10-29, Phase 5): an image's web app is stamped with its build id (tools/build_static.py:
# ?v=<id> on every import of its own code and on the pages' script and stylesheet links), so a file asked for with
# THIS build's id never changes: the browser keeps it a year and does not ask again (a new build is a new id, so
# new addresses). Private: these files are behind the sign-in, and no shared cache (a CDN in front) keeps them.
# Anything else -- no ?v=, another build's id, a checkout (no BUILD_ID), a developer's files folder -- stays
# no-cache, revalidated on every load as before. The pages themselves (home.html) are always no-cache.
IMMUTABLE = {"Cache-Control": "private, max-age=31536000, immutable"}
FIXTURE_FILES = {  # message type -> file under cfg.fixtures (written by tools/capture_fixtures.py)
    "hk_frontend/settings/subscribe": "settings.json",
    "hk_frontend/page_headers/subscribe": "page_headers.json",
    "hk_frontend/snooze/subscribe": "snooze.json",
    "hk_music/subscribe": "music.json",
}


def safe_file(base, rel: str):
    """base/rel if it is a web file inside base (no .. tricks, no symlink out), else None."""
    try:
        path = (base / rel).resolve()
        path.relative_to(base.resolve())
    except (ValueError, OSError):
        return None
    if path.is_file() and path.suffix.lower() in WEB_TYPES:
        return path
    return None


def hk_path(app: web.Application, rel: str):
    """The file /hk/<rel> answers with after the uploaded Your files (user_files.py, served ahead of this
    route): the dev folder (``--hk-files``), then the shared modules, then HK's bundled frontend; else None."""
    cfg: Config = app["cfg"]
    override = safe_file(cfg.hk_files, rel)
    if override:
        return override
    # Shared modules are composed at the same /hk URLs used by the HA build.
    shared = app["shared_assets"].get(rel)
    if shared:
        path = safe_file(cfg.web, shared)
        if path:
            return path
    return safe_file(cfg.hk_frontend, rel)


_BUILDS: dict[str, str | None] = {}       # web folder -> the build id beside it (read once)


def static_build(app: web.Application) -> str | None:
    """The build id the served web app was stamped with (BUILD_ID beside it, as the images have it), or None."""
    web_dir = str(app["cfg"].web)
    if web_dir not in _BUILDS:
        try:
            text = (Path(web_dir).parent / "BUILD_ID").read_text().strip()
        except OSError:
            text = ""
        _BUILDS[web_dir] = text if text.isascii() and text.isalnum() and 8 <= len(text) <= 64 else None
    return _BUILDS[web_dir]


def cache_headers(request: web.Request, path) -> dict:
    """IMMUTABLE for a file of this build asked for with its id, NO_CACHE for everything else (see IMMUTABLE)."""
    build = static_build(request.app)
    if not build or request.query.get("v") != build:
        return NO_CACHE
    try:
        path.relative_to(request.app["cfg"].hk_files.resolve())
        return NO_CACHE                       # a developer's files folder (--hk-files): changes under the same id
    except ValueError:
        return IMMUTABLE


@guards.open_route("static", why=guards.WHY_STATIC, preview=True,
                    stream="bounded:one file under HK's frontend or Your Files")
async def hk_file(request: web.Request) -> web.StreamResponse:
    """/hk/<path>: "Your files" first, HK's bundled frontend otherwise (backend/files.py's rule)."""
    # (ingress.file_response: a plain FileResponse, except through HA's Ingress, where HK's code is
    # served for the page's prefix; see ingress.py)
    path = hk_path(request.app, request.match_info["path"])
    if not path:
        raise web.HTTPNotFound()
    return ingress.file_response(request, path, cache_headers(request, path))


@guards.open_route("static", why=guards.WHY_STATIC, preview=True, stream="bounded:one file under web/")
async def web_file(request: web.Request) -> web.StreamResponse:
    path = safe_file(request.app["cfg"].web, request.match_info["path"])
    if not path:
        raise web.HTTPNotFound()
    return ingress.file_response(request, path, cache_headers(request, path))


@guards.open_route("static", why=guards.WHY_STATIC, preview=True, stream="bounded:one icon file under web/mdi/")
async def mdi_file(request: web.Request) -> web.StreamResponse:
    path = safe_file(request.app["cfg"].web / "mdi", request.match_info["name"])
    if not path:
        raise web.HTTPNotFound()
    # (asked for under the build's id -- base.js hkV, 2026-12-01 -- it is kept a year like the rest of the build; bare, no-cache)
    return web.FileResponse(path, headers=cache_headers(request, path))


def oauth_url(cfg: Config) -> str:
    """Where "Sign in with Home Assistant" talks to HA (the code exchange). The HA App's own address for HA (the
    Supervisor's proxy) serves no sign-in, so there it is HA Core on the App's network (--ha-oauth-url, direct
    access only); without one: none. Where the BROWSER goes is server_settings.sign_in_address."""
    if cfg.ha_managed_by_app:
        return cfg.ha_oauth_url
    return cfg.ha_oauth_url or cfg.ha_url


ENROLL_PAGE = "/settings#/mantel/me/enroll"   # mantel-settings.js: Me → Make This Browser a Wall Tablet


def to_enroll(request: web.Request, ident) -> None:
    """A Wall Tablet account exists only to make its tablet (devices.enroll), and sees no Mantel Settings from the
    dashboard: on the home network /home and every screen page take it to that one page until it is a tablet. Every
    screen page, not only /home: a kiosk app reopens the page it last showed (the Loft, 2026-10-19)."""
    if (ident.user is not None and ident.device is None and ident.user.role == "wall_tablet"
            and sessions.door_of(request) == "lan"):
        raise web.HTTPFound(ENROLL_PAGE)


@guards.guard("signed_in", reads="none", why="a redirect to the person's screen", preview=True)
async def home_redirect(request: web.Request) -> web.StreamResponse:
    """/home: the screen this person or tablet opens on (default_screens.start_for: the tablet's at a wall
    tablet, else the person's own), else the house's (``default_screens.house``)."""
    ident = sessions.identity(request)
    to_enroll(request, ident)
    view = request.match_info.get("view")                # /home/timeline: that page of the same screen (a push's link)
    start = default_screens.start_for(request.app, ident) if ident.authenticated else None
    if start is not None:
        # the link's own query goes along (a widget's /home/live-tv?channel=4.1: that channel, 2026-11-24)
        qs = request.query_string
        raise web.HTTPFound(_view_of(start + (("&" if "?" in start else "?") + qs if qs else ""), view))
    screen = default_screens.house(request.app)
    if screen is None:                                   # no screen yet: Mantel Settings, where screens are added
        raise web.HTTPFound("/settings")
    raise web.HTTPFound(_view_of(f"/{screen}/home" + (f"?{request.query_string}" if request.query_string else ""), view))


def _view_of(start: str, view: str | None) -> str:
    """``/<screen>/home?...`` with ``home`` swapped for ``view`` (a page of that screen: ``/home/timeline``); as it is
    when no view is named. The query stays (a tablet's ``hk_tablet``)."""
    if not view:
        return start
    path, sep, query = start.partition("?")
    head, _, last = path.rpartition("/")
    return f"{head}/{view}" + (sep + query if sep else "") if last == "home" else start


@guards.guard("signed_in", reads="none",
              why="a page shell; the data behind it is read through guarded routes and the socket", preview=True,
              stream="bounded:the page shell file")
async def home_page(request: web.Request) -> web.StreamResponse:
    seg = request.path.split("/")[1] if request.path.count("/") >= 1 else ""
    # a screen split in two (screens.py): its old address is Home Assistant's now; Mantel's is the new one
    to = screens.moved_to(request.app, seg)
    if to:
        rest = request.path[len("/" + seg):]
        raise web.HTTPFound(request.get("mantel_base", "") + "/" + to + rest
                            + (("?" + request.query_string) if request.query_string else ""))
    if screens.where_of(request.app, seg) == "ha":
        return auth.page("Drawn in Home Assistant", "<p>This screen is drawn by HK Frontend in Home Assistant, not "
                         "by Mantel. Open it in Home Assistant, or choose another screen in Mantel Settings.</p>")
    to_enroll(request, sessions.identity(request))
    return ingress.file_response(request, request.app["cfg"].web / "home.html", NO_CACHE, page=True)


@guards.guard("signed_in", reads="none",
              why="a page shell; the data behind it is read through guarded routes and the socket",
              stream="bounded:the page shell file")
async def settings_page(request: web.Request) -> web.StreamResponse:
    """/settings: Mantel Settings, HK Settings' page (<hk-settings-panel>) with Mantel's own pages beside HK's
    (web/shim/mantel-settings.js), for every signed-in person: Me for everyone, the house's pages (HK's
    settings, People, Devices, Connections, ...) for the roles admin_page.sections_for allows. A wall tablet,
    even signed in as a person, is refused; a signed-out browser never gets here (the session middleware
    sends it to /login)."""
    ident = sessions.identity(request)
    if ident.user is None or ident.device is not None:
        back = "" if request.get("mantel_base") else " <a href='/home'>Back to the dashboard</a>."
        return auth.page("Mantel Settings", "<p>This browser is a wall tablet. Sign in as a person to change "
                         "Mantel's settings." + back + "</p>", 403)
    return ingress.file_response(request, request.app["cfg"].web / "settings.html", NO_CACHE, page=True)


@guards.guard("signed_in", reads="none", why="a redirect to /settings")
async def hk_settings_redirect(request: web.Request) -> web.StreamResponse:
    """/hk-settings, the old address of HK Settings in Mantel: now Mantel Settings. The browser keeps the
    fragment (#/screens/...), so every link into HK's pages still lands where it pointed."""
    raise web.HTTPFound("/settings" + (f"?{request.query_string}" if request.query_string else ""))


@guards.guard("signed_in", reads="view", preview=True)
async def api_registry(request: web.Request) -> web.Response:
    """The registries a page may see. About 2 MB of JSON on a large house, read by every page as it loads -- the
    settings page and each preview frame of the Home Grid editor too -- so it is compressed for a browser that takes
    gzip, and carries an ETag: a browser holding the same one gets a 304 (2026-10-24, the owner's editor on a slow
    connection). Private, revalidated every time: it is filtered per person. The ETag is the filtered registry digest
    the socket's snapshot and `registry` frames carry, and the body (raw and gzipped) is kept by it
    (registry_feed.RegistryBodies): a repeat serializes and hashes nothing."""
    hub: Hub = request.app["hub"]
    digest, got = hub.registry_bodies.get(hub.registry, request_gate(request))
    tag = f'"{digest}"'
    headers = {"ETag": tag, "Cache-Control": "private, no-cache", "Vary": "Accept-Encoding"}
    wanted = [t.strip().removeprefix("W/") for t in request.headers.get("If-None-Match", "").split(",")]
    if tag in wanted:
        return web.Response(status=304, headers=headers)
    if "gzip" in request.headers.get("Accept-Encoding", "").lower():
        headers["Content-Encoding"] = "gzip"
        return web.Response(body=RegistryBodies.gzipped(got), content_type="application/json", headers=headers)
    return web.Response(body=got["raw"], content_type="application/json", headers=headers)


@guards.guard("signed_in", reads="none",
              why="a development checkout's captured HK feeds (spikes/, git-ignored); an install has none",
              preview=True)
async def api_fixtures(request: web.Request) -> web.Response:
    base = request.app["cfg"].fixtures
    out = {}
    for kind, name in FIXTURE_FILES.items():
        f = base / name
        if f.is_file():
            out[kind] = json.loads(f.read_text())
    return web.json_response(out)


@guards.guard("signed_in", reads="none", why="the list of HK's card files", preview=True)
async def api_hk_cards(request: web.Request) -> web.Response:
    # the card files loaded at the start and the ones that wait to be used (hk_cards.py)
    app = request.app
    return web.json_response(hk_cards.card_list(app["cfg"].hk_frontend / "cards", lambda rel: hk_path(app, rel)))


def build_app(cfg: Config, token: str, store: Store | None = None, connect_ha: bool = True,
              clock=time.time) -> web.Application:
    # proxy_trust first after Connect's peer check: forwarding, door and identity headers from anyone who
    # may not send them are gone before any other code reads a header. cf_access (inert unless the installation
    # names a Cloudflare Access team) after Ingress, which marks HA Core's linked-mode exception, and before any
    # session handling: a tunnel-door request without a valid Access assertion never reaches a cookie
    app = web.Application(middlewares=[connect_pairing.middleware, proxy_trust.middleware, loopback_only,
                                       ingress.middleware, cf_access.middleware, auth.require_session])
    # every long-lived connection and what it holds (live.py): revocations end them at once, the tick re-checks
    app["live"] = live.Live(lambda: app.get("authz"))
    security_headers.register(app)    # Mantel's own CSP/HSTS/nosniff/..., behind any proxy or none
    hub = Hub(cfg)
    # a restore asked for in Mantel Settings -> Backups: put in place before the database opens (backup.py)
    app["backup_restored"] = backup.apply_pending(cfg) if store is None else None
    app["store"] = store or Store(cfg.data_dir / "mantel.db")
    # Mantel's own settings that were start-up options (server_settings.py): copied once, then the stored ones win;
    # applied to cfg before anything below reads them
    server_settings.load(app, cfg, clock())
    # Connections (connections.py): Mantel's own saved HA/MA credentials win over the installation's files;
    # everything below is built with what is in effect, and retargeted in place when it changes
    conns = connections.Connections(cfg, atrest.SecretBox(cfg.secrets_dir / atrest.KEY_FILE), clock,
                                    install_ha_token=token)
    own_ha, own_ma = conns.current("ha"), conns.current("ma")
    if own_ha is not None and own_ha.source == "mantel":
        cfg.ha_url = own_ha.url
    if own_ma is not None and own_ma.source == "mantel":
        cfg.ma_url = own_ma.url
    token = conns.ha_token()
    app["ma_token_source"] = conns.ma_token
    # a wall tablet's Direct Connection (tablet_links.py; before connections' /{kind} routes, which would take
    # /api/connections/tablets/test for a tablet named "test")
    tablet_links.register(app, tablet_links.TabletLinks(cfg, conns.files.box, clock))
    connections.register(app, conns)
    app["oauth"] = HaOAuth(oauth_url(cfg), cfg.client_id, cfg.redirect_uri,
                           browser=lambda: server_settings.sign_in_address(app))
    app["state_secret"] = secrets.token_bytes(32)
    app["clock"] = clock
    auth.add_routes(app)
    hub.ha = HaClient(cfg.ha_url, token, hub.store, hub.registry, hub.on_change, hub.on_registry,
                      ws_url=cfg.ha_ws_url or None)
    # every (re)connect's first load: the registry may have changed while Home Assistant was away (features.py
    # chains onto this one)
    hub.ha.on_registries_loaded = hub.registry_feed.changed
    app["cfg"] = cfg
    cf_access.register(app)          # Cloudflare Access's assertion on the tunnel door (--cf-access-team/-aud)
    manifest = cfg.web / "shared-assets.json"
    app["shared_assets"] = json.loads(manifest.read_text()) if manifest.is_file() else {}
    app["hub"] = hub
    sessions.register(app, hub)
    accounts.register(app, hub)
    devices.register(app, hub)
    device_claim.register(app)       # a tablet app paired by a one-time code (docs/phase26/ANDROID-APP.md)
    android_app.register(app)        # the tablet app's updates (<data_dir>/android/)
    tablet_app.register(app)         # the tablet app managed from Mantel Settings, through its page's socket
    login_page.register(app, hub)     # /login (passkey, password + TOTP, Sign in with HA via /login/ha)
    admin_page.register(app, hub)     # /admin -> /settings; /admin?plain=1 the plain fallback page; the overview
    setup_guide.register(app)         # Set Up Mantel: the first run's checklist (GET /api/setup)
    pins.register(app, hub)
    alarm_pin.register(app, hub)      # HK's Alarm PIN: the keypad's code checked by Mantel (GATEWAY.md "The alarm")
    ingress.register(app, hub, token)                   # HA App mode / Connect (cfg.ingress); inert otherwise
    wire(app, hub, token, connect_ha)
    connect_pairing.register(app, hub)                  # Mantel Connect (cfg.connect): pairing + the mTLS listener
    direct_tls.register(app)                            # the HA App's built-in HTTPS (cfg.direct_tls == "acme")
    app.router.add_get("/ws", ws_handler)
    app.router.add_get("/", root)
    app.router.add_get("/dev", dev_page)
    app.router.add_get("/home", home_redirect)
    app.router.add_get(r"/home/{view:[A-Za-z0-9_-]{1,40}}", home_redirect)     # a push opens a page of the default screen
    app.router.add_get("/settings", settings_page)          # Mantel Settings: HK's and Mantel's, one page
    app.router.add_get("/hk-settings", hk_settings_redirect)  # its old address
    docs_pages.add_routes(app, docs_pages.Docs(cfg.docs_hk, cfg.docs_mantel))   # /docs: Mantel's docs and HK's
    app.router.add_get("/hk/{path:.+}", hk_file)
    app.router.add_get("/web/{path:.+}", web_file)
    app.router.add_get("/static/mdi/{name}", mdi_file)
    app.router.add_get("/api/registry", api_registry)
    app.router.add_get("/api/fixtures", api_fixtures)
    app.router.add_get("/api/hk-cards", api_hk_cards)
    app.router.add_get("/api/entities", api_entities)
    app.router.add_get("/api/areas", api_areas)
    app.router.add_get("/api/stats", api_stats)

    # last: the page HK's cards draw into, for every view of a dashboard (HK's view host draws the
    # one the address names). A dashboard's address has a hyphen, as HA requires (dashboard-kitchen),
    # so /api/…, /hk/…, /web/… and /static/… never land here.
    app.router.add_get("/{seg}/home", home_page)
    app.router.add_get(r"/{seg:[A-Za-z0-9_]+-[A-Za-z0-9_-]*}/{view:[A-Za-z0-9_-]+}", home_page)

    async def start(app: web.Application) -> None:
        app["http"] = aiohttp.ClientSession()
        app["tick_task"] = asyncio.create_task(policy_tick(app, hub))
        accounts.announce_setup_code(app, startup=True)    # no Owner yet (not Ingress): the setup code, in the log
        if connect_ha:
            hub.readproxy = ReadProxy(cfg.ha_url, conns.ha_token(), ws_url=cfg.ha_ws_url or None)
            app["ha_task"] = asyncio.create_task(hub.ha.run())
            app["tz_task"] = asyncio.create_task(house_tz(app, hub))

    async def stop(app: web.Application) -> None:
        await app["http"].close()
        for name in ("tick_task", "tz_task"):
            if name in app:
                app[name].cancel()
        if app.get("commander") is not None:
            await app["commander"].close()
        if hub.readproxy:
            await hub.readproxy.close()
        if connect_ha:
            app["ha_task"].cancel()
            try:
                await app["ha_task"]
            except (asyncio.CancelledError, Exception):
                pass

    async def close_sockets(app: web.Application) -> None:
        """Every long-lived socket ends now, so the runner does not wait out shutdown_timeout for handlers that
        only finish when their client leaves (a screen's /ws, a stream through the media proxy, a live talk,
        Mantel Link, the proxy test). Docker and the Supervisor kill an App that has not stopped after about 10 s.
        Everything holding a principal is in app["live"]; the proxy test holds none."""
        await app["live"].close_all(live.SHUTDOWN)
        socks = list(app.get("proxy_check_sockets") or ())
        # and any socket its own list still holds (one ended already is a no-op)
        proxy = app.get("media_proxy")
        if proxy is not None:
            socks += [ws for ws in proxy.sockets if not getattr(ws, "closed", False)]
        relay = app.get("talk")
        if relay is not None:
            socks += [s.ws for s in list(relay.streams) if not getattr(s.ws, "closed", False)]

        async def close(ws: web.WebSocketResponse) -> None:
            try:
                await asyncio.wait_for(ws.close(code=WSCloseCode.GOING_AWAY, message=b"server shutting down"), 3)
            except Exception:  # noqa: BLE001 -- gone already, or it will not answer: the runner ends it
                pass

        await asyncio.gather(*(close(ws) for ws in socks))

    app.on_startup.append(start)
    app.on_shutdown.append(close_sockets)
    app.on_cleanup.append(stop)

    async def close_database(app: web.Application) -> None:
        """Last of the cleanups (aiohttp runs them in the order they were added, and this is added last): whatever
        could still write has stopped, so the WAL is checkpointed and the file closed by a clean stop."""
        for name in ("tick_task", "tz_task"):          # cancelled by stop(); let a write in flight finish
            task = app.get(name)
            if task is not None:
                await asyncio.gather(task, return_exceptions=True)
        try:
            app["store"].db.close()
        except Exception:  # noqa: BLE001 -- closing twice, or by a test that owns the store
            log.debug("closing the database failed", exc_info=True)

    app.on_cleanup.append(close_database)
    # last: one table from every route's declaration; a route that is missing or breaks its rules stops the start
    # (route_table.RouteTableError: a programming error, the same on every start of one build; decision 2)
    route_table.install(app)
    return app


# -- P3.7 wiring ------------------------------------------------------------------------------------
def _rbac_identity(request: web.Request) -> dict | None:
    """rbac_store's resolver: the signed-in user (its REST is Owner-only; a device alone is no one)."""
    ident = sessions.identity(request)
    return {"user_id": ident.user.id, "role": ident.user.role} if ident.user is not None else None


def _csrf_ok(request: web.Request) -> bool:
    try:
        sessions.check_csrf(request, sessions.identity(request))
    except web.HTTPForbidden:
        return False
    return True


def screen_origins(cfg: Config) -> list[str]:
    """Where browsers open Mantel's screens (its own address; the HA App's direct access): what Mantel Link's script
    in Home Assistant may believe a framed screen from. None for an Ingress-only App (nothing for HA to frame)."""
    from urllib.parse import urlsplit
    parts = urlsplit(cfg.public_url or "")
    if parts.scheme not in ("https", "http") or not parts.hostname or parts.hostname.endswith(".invalid"):
        return []
    return [f"{parts.scheme}://{parts.netloc}"]


def wire(app: web.Application, hub: Hub, token: str, connect_ha: bool) -> None:
    """Register P3.2 (RBAC), P3.3 (gateway), P3.4 (connectors) and P3.6 (health) with real hooks."""
    cfg: Config = app["cfg"]
    app["door_resolver"] = resolve_door                     # X-Mantel-Door believed from trusted proxies only
    audit = gateway.Audit(app["store"].db, lambda: app["clock"]())
    app["audit"] = audit
    gateway.register_audit(app)                             # GET /api/audit (Owner/Admin)
    store = rbac_store.register(app, hub, identity=_rbac_identity, store=rbac_store.RbacStore(app["store"].db),
                                csrf=_csrf_ok, audit=audit.config_event, guard=guards.guard)
    authz = Authz(app, hub, store, lambda: app["clock"]())
    app["authz"] = authz
    writes = gateway.load_writes()
    app["gateway_writes"] = writes
    commander = commander_for(cfg, token, writes | SERVER_WRITES)        # None unless cfg.commands_enabled
    app["commander"] = commander
    gw = gateway.Gateway(app, authz, audit, commander, writes, lambda: app["clock"]()) if cfg.commands_enabled else None
    app["gateway"] = gw
    # live talk (GATEWAY.md "Doorbell talk-back"): /ws/talk, opened only with a gateway ticket; the
    # relay exists only while commands are on (the route then refuses before the upgrade)
    talk_relay.register(app, audit, authz, lambda: app["clock"]())
    conns: connections.Connections = app["connections"]
    hooks = Hooks(may_read=authz.may_read, may_view=authz.may_view, ma_gate=gw if gw is not None else REFUSE_ALL,
                  ha_token=conns.ha_token if connect_ha else None)
    readproxy.register(app, hub, hooks)
    default_screens.register(app)    # the screen each person or tablet opens on (Mantel Settings)
    ha_dashboards.register(app)      # a screen as a Webpage dashboard in HA's sidebar (a screen's page; HA is the record)
    screens.register(app)            # add, move, split and remove screens (decision 29: one place per screen)
    people_ha.register(app)          # Home Assistant's users, each once: a person, a wall tablet, or neither
    frame_origins.register(app)      # which HA addresses may show Mantel in a frame (HA's own, an Owner's approved ones)
    user_data.register(app, hub)     # HK's per-person frontend user data (the Music page's speaker), Mantel's own
    camera_connector.register(app, hub, hooks)
    camera_still.register(app, hub, authz, conns.ha_token)   # GET /api/camera/<entity>/still (RBAC, HA's token stays here)
    person_picture.register(app, hub, authz, conns.ha_token)
    media_art.register(app, hub, authz, conns.ha_token)      # GET /api/media/<entity>/art (view the player)
    media_photos.register(app, conns.ha_token)                # the screensaver's photos: resolve_media, GET /api/photo/<id>
    ma_connector.register(app, hub, hooks)
    conns.appliers.append(lambda kind, cur: apply_connection(app, hub, connect_ha, kind, cur))
    app["apply_commands"] = lambda on: apply_commands(app, hub, on)
    health.register(app, hub)
    about.register(app)               # Mantel Settings -> About: the version and what Mantel talks to
    performance.register(app)         # About -> Performance: the screens' page health, the hub's fan-out (managers)
    # P3.5: HK's settings from Mantel's own store (reads + settings_write saves). HK's own data, not a
    # house command, so saves work while commands are off; each save asks RBAC `configure`.
    settings_store.register(app, hub, settings_store.SettingsHooks(
        may_configure=settings_store.rbac_may_configure(rbac_store=store, clock=lambda: app["clock"]()),
        may_control=settings_store.rbac_may_control(rbac_store=store, clock=lambda: app["clock"]())))
    # (a Wall Tablet removed in HK Settings signs its devices out: devices.retire_room)
    app["settings"].after_tablet_removed = lambda tid, room, ident: devices.retire_room(app, room, ident, tid)
    # SET-2: house/settings stored merged (before 0.1.78) becomes the stored differences, once, as a version
    settings_store.normalise_house(app["settings"].store)
    # Phase 3 (0.1.86): each screen's menu follows All Screens one setting at a time (menu_custom retired), once
    settings_store.menus_per_setting(app["settings"].store)
    # the Side Pane (2026-10-30): the screensaver's pane and Now Playing's become its groups, once
    settings_store.side_panes_lifted(app["settings"].store)
    # the idle return's retired house-wide helper (2026-12-13, HK Frontend's entry 1.19) goes, once
    settings_store.idle_default_retired(app["settings"].store)
    # no screens and no import yet (a Home Assistant without HK Frontend): a generated Home screen, which the
    # import replaces while it is untouched
    settings_store.seed_home_screen(app["settings"].store)
    # Phase 5: Service accounts (Owner-only REST) and the linked hk_frontend's endpoint (/linked/ws,
    # LAN door + a Service credential with the `linked` scope; Mantel can't call HA through it).
    service_accounts.register(app, hub)
    linked.register(app, hub)
    # HK's settings for a linked HK Frontend's dashboards: one copy, Mantel's (decision 29, TWO-PRODUCTS.md)
    linked_settings.register(app)
    # linked mode's per-tablet ownership (CUTOVER §1 Option A): every tablet HA's until an Owner moves
    # it (PUT /api/linked/owners, audited); HA is told in the link's hello and `owners` frames
    linked_owners.register(app, hub)
    # Mantel Link's pairing codes (docs/phase9/MANTEL-LINK.md 9.4): an Owner's one-time code, traded once at
    # /linked/pair for a `linked` Service credential, both sides proving they know it
    linked_pairing.register(app)
    app["linked"].screen_origins = screen_origins(cfg)
    # Mantel's notifications on people's phones, through Mantel Link and the Companion app (9.7)
    phones.register(app)
    # HK Frontend's music, Clean Areas and automation-snooze actions, forwarded by Mantel Link (9.8)
    linked_actions.register(app)
    # a linked HK Frontend's dashboards' feature reads, answered by Mantel as the person (decision 29)
    linked_reads.register(app)
    # the Lights page's "Tonight" list, from Mantel Link (docs/phase9/NO-HK-FRONTEND.md)
    from .pages import page_headers
    page_headers.register(app, hub)
    # ...and how Home Assistant finds Mantel (9.5): the App's Supervisor announcement, or the zeroconf file
    supervisor_discovery.register(app)
    if getattr(cfg, "announce_file", None) is not None:
        async def write_announcement(_app):
            from .network import announce
            try:
                from .linked.linked_pairing import link_address
                body = announce.write(cfg.announce_file, _app["linked_owners"].instance_id(), cfg.public_url,
                                      link=link_address(_app) or "")
                log.info("announce: wrote %s for the zeroconf announcer (%s%s)", cfg.announce_file, body["url"],
                         f", link {body['link']}" if body.get("link") else "")
            except (OSError, ValueError) as err:
                log.warning("announce: not announcing Mantel by zeroconf: %s", err)
        app.on_startup.append(write_announcement)
    # Phase 4: hk_core's features on Mantel (each off until an Owner enables it; house commands only
    # through the gateway as the `mantel:features` Service actor)
    features.register(app, hub, hooks)
    page_health.register(app)       # a screen's page says how it is doing (the tablets' 15-minute reloads)
    # Phase 4: whole-home music on Mantel, talking to Music Assistant directly (music.py). Its reads answer
    # in front of the interim bridge once MA and the music settings are in Mantel; its actions run only
    # through the gateway (commands off: refused, nothing reaches MA)
    music.register(app, hub, hooks)
    # Phase 17: the Intercom (docs/phase17/INTERCOM.md): /ws/intercom, its settings and its stream listener for Music
    # Assistant; it speaks only through the gateway's intercom command and Music Assistant's play_announcement
    from .intercom import wiring as intercom_wiring
    intercom_wiring.register(app, hub, hooks)
    # Phase 21: timers people set, made as Home Assistant helpers (timers.py), reached only through the gateway
    from .features import timers as timers_host
    timers_host.register(app, hub)
    # Phase 28: the HomePods' timers and alarms, read by the HomePod timer reader and mirrored as helpers (homepod_timers.py)
    from .features import homepod_timers as homepod_timers_host
    homepod_timers_host.register(app, hub)
    # 2026-11-14: ma-airplay-groups' status page, looked at for Settings > Connections and the alerts (airplay_groups.py)
    from .features import airplay_groups as airplay_groups_host
    airplay_groups_host.register(app)
    # 2026-11-09: a vacuum's water tank that ran dry, held until cleared (vacuum_water.py)
    from .features import vacuum_water as vacuum_water_host
    vacuum_water_host.register(app, hub)
    # 2026-11-10 (phase 22): a washer's or dryer's Done, held until someone unloads (laundry.py)
    from .features import laundry as laundry_host
    laundry_host.register(app, hub)
    # 2026-11-30 (phase 39): the dishwasher, read from its watts; its runs learned and its Done held (dishwasher.py)
    from .features import dishwasher as dishwasher_host
    dishwasher_host.register(app, hub)
    # 2026-11-10 (phase 23): the apps each Apple TV opens, their App Store icons, each room's learned input (tv.py)
    from .features import tv as tv_host
    tv_host.register(app, hub)
    # linked mode's notify and the rest of the entry (Seasonal decorations, Alarm PIN through the
    # gateway as the person whose PIN it is, Live TV), published only while Mantel owns `house`
    linked_house.register(app, hub)
    # Phase 31: notifications on the Apple TVs, a picture Mantel draws shown by a HomeKit camera Mantel Link mirrors
    # (tv_alerts.py); its two entities are published beside the house's own (linked_house.py's descriptors)
    from .features import tv_alerts as tv_alerts_host
    tv_alerts_host.register(app, hub)
    # Live TV served by Mantel where it has its own go2rtc (--go2rtc-url); otherwise HA's stays the interim
    live_tv.register(app, hub, hooks)
    # phase 35: a Live TV channel played on a paired AirPlay screen (a HomeView) by Mantel itself (cameras/airplay_out)
    from .cameras.airplay_out import routes as airplay_out
    airplay_out.register(app)
    # Live TV's buttons for Apple's Home app: a channel on a paired screen from a tap there, through Mantel Link's
    # buttons and their own HomeKit Bridge (cameras/live_tv_buttons.py); published by linked_house
    from .cameras import live_tv_buttons
    live_tv_buttons.register(app)
    # direct camera sources (docs/phase13/CAMERAS-DIRECT.md phase 3): camera.mantel_* through Mantel's own go2rtc;
    # after Live TV, so its signaling wraps Live TV's wrapper. Without --go2rtc-url (the HA App) nothing is installed
    cameras_direct.register(app, hub, hooks)
    # a notification's camera shown on paired AirPlay screens (features/airplay_alerts.py)
    from .features import airplay_alerts, airplay_slides
    airplay_alerts.register(app)
    airplay_slides.register(app)         # ...and the walk-in slides: weather, days until, energy
    # the UniFi Protect connector (docs/phase13/CAMERAS-DIRECT.md phase 4): Connections -> UniFi Protect, its cameras
    # into cameras_direct, their events into the notifications, the doorbell's talk (app["direct_talk"]); only where
    # cameras_direct runs (GET /api/protect says so under the HA App)
    protect_connector.register(app, hub)
    # ...and Mantel Settings' Cameras page for them (Add Camera, Test, linked sensors). On every Mantel: under the HA
    # App it says the cameras are Home Assistant's
    camera_setup.register(app)
    # the home's own files (fonts, glyphs, photos; Owner/Admin upload) and the nightly encrypted
    # backup (off unless --backup-target is set)
    user_files.register(app, hub)
    # ...and the home's SF Pro and glyph file, offered to a linked HK Frontend for Home Assistant's own /hk/
    linked_files.register(app)
    photos.register(app, hub)        # Mantel Photos: the screensavers' own photo library (albums, uploads, HA import)
    backup.register(app, hub)
    # Music Assistant's web app and go2rtc under Mantel's own address (/ma/, /go2rtc/; each only when
    # configured), and the Owner's "Test my proxy" (/proxy-check)
    ma_page.register(app, hub)       # the token for the Music Assistant page (Connections; signs the /ma/ frame in)
    media_proxy.register(app, hub)
    proxy_check.register(app, hub)
    app_shell.register(app, hub)     # phase 10: the web app on a Home Screen, push, and the iPhone/iPad/Mac apps
    # phase 14: system alerts (Mantel Settings -> Alerts; after the backups, the features and the pusher it hears)
    alerts.register(app, hub)
    # phase 19: the House Timeline (after the alerts, the Protect connector, the backups and the audit it hears)
    timeline.register(app, hub)
    # Mantel Settings' General and Home Assistant settings that were start-up options (and their one-time moves)
    server_settings.register(app)
    mcp.register(app)                # assistants (docs/phase12/MCP-SERVER.md): /mcp, its sign-in, Settings' page
    # a session, a wall tablet or a link credential revoked, from anywhere: what is open as it ends at once (live.py)
    for name in ("sessions", "devices", "service_accounts"):
        if app.get(name) is not None:
            app[name].on_revoke = app["live"].notify
    if cfg.commands_enabled:
        log.warning("COMMANDS ARE ENABLED on this server: signed-in users may control Home Assistant within "
                    "their roles (an audit row for every command; the Alarm PIN for the alarm)")


async def apply_commands(app: web.Application, hub: Hub, on: bool) -> None:
    """Allow Control of the House changed in Mantel Settings (server_settings.py): the command path is built or
    removed now, as at start (wire). Everything that sends a command looks up app["gateway"] at each use; Music
    Assistant's client is handed the new gate; the live-talk relay follows. Every page socket is closed so each
    reconnects and is told whether it may offer actions (the capabilities frame)."""
    cfg: Config = app["cfg"]
    conns: connections.Connections = app["connections"]
    old_gw, old_cmd = app.get("gateway"), app.get("commander")
    if on and old_gw is None:
        commander = commander_for(cfg, conns.ha_token(), app["gateway_writes"] | SERVER_WRITES)
        gw = gateway.Gateway(app, app["authz"], app["audit"], commander, app["gateway_writes"], lambda: app["clock"]())
        _set(app, "commander", commander)
        _set(app, "gateway", gw)
        _set(app, "ma_gate", gw)
        if app.get("talk") is None:
            from .intercom import talk_relay
            _set(app, "talk", talk_relay.TalkRelay(app, app["audit"], app["authz"], lambda: app["clock"]()))
        log.warning("COMMANDS ARE ENABLED on this server (Mantel Settings): signed-in users may control Home Assistant "
                    "within their roles (an audit row for every command; the Alarm PIN for the alarm)")
    elif not on and old_gw is not None:
        _set(app, "gateway", None)
        _set(app, "commander", None)
        _set(app, "ma_gate", REFUSE_ALL)
        talk = app.get("talk")
        _set(app, "talk", None)
        for closer in (talk, old_cmd):
            if closer is not None:
                try:
                    await (closer.close("refused:commands_disabled") if closer is talk else closer.close())
                except Exception:  # noqa: BLE001 -- off already: nothing can use it
                    log.debug("closing the old command path failed", exc_info=True)
        log.warning("commands are disabled on this server (Mantel Settings): read-only from now on")
    else:
        return
    client = app.get("ma")
    if client is not None:
        client.gate = app["ma_gate"]
    intercom = app.get("intercom")
    if intercom is not None:        # the stream listener follows (its links die with it); open sockets end below
        try:
            await intercom.apply()
        except Exception:  # noqa: BLE001
            log.exception("the Intercom could not follow the commands switch")
    registry: live.Live = app["live"]
    if not on:      # what needed commands (a live talk, a Music Assistant page signed in past the gateway) ends
        await registry.commands_off()
    await registry.close(registry.entries("hub"), "commands_changed")


def _set(app: web.Application, key: str, value) -> None:
    """Replace one app entry after start-up (the MA client is built or removed at run time). aiohttp warns
    about changing a started app's state; this one key is read at each use (app.get("ma")), so it is safe."""
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", DeprecationWarning)
        app[key] = value


async def apply_connection(app: web.Application, hub: Hub, connect_ha: bool, kind: str,
                           cur: "connections.Current | None") -> None:
    """Hot apply (connections.py): a saved, replaced or removed connection takes effect without a restart.
    The HA objects are retargeted in place (nothing holds a stale one); MA's client is built, retargeted or
    removed. Each closes its socket and reconnects at once; pages keep their own sockets to Mantel."""
    cfg: Config = app["cfg"]
    conns: connections.Connections = app["connections"]
    if kind == "ha":
        if conns.app_mode:
            return
        url = cur.url if cur is not None else conns.install_url["ha"]
        token = cur.token if cur is not None else ""
        cfg.ha_url = url
        ws = cfg.ws_url
        hub.ha.retarget(ws, token)
        if hub.readproxy is not None:
            hub.readproxy.retarget(url, token, ws_url=cfg.ha_ws_url or None)
        elif connect_ha:
            hub.readproxy = ReadProxy(url, token, ws_url=cfg.ha_ws_url or None)
        if app.get("commander") is not None:
            app["commander"].retarget(url, ws, token)
        if app.get("ha_directory") is not None:
            app["ha_directory"].retarget(ws, token)
        holder = app.get("camera_signaling_holder")
        if holder is not None:
            if holder.get("proxy") is not None:
                holder["proxy"].retarget(url, token, ws_url=cfg.ha_ws_url or None)
            elif connect_ha:
                from .connectors.camera import SignalingProxy
                holder["proxy"] = SignalingProxy(url, token, ws_url=cfg.ha_ws_url or None)
        app["oauth"].ha_url = url.rstrip("/")             # "Sign in with Home Assistant" goes to the new address
        if connect_ha and cur is not None:
            restart_house_tz(app, hub)                     # (another HA, perhaps another time zone)
        return
    if kind != "ma":            # the HomePod Timer Reader and AirPlay Groups have their own (features/homepod_timers.py, airplay_groups.py)
        return
    # Music Assistant. The music engine (music.py) reads app["ma"] at each use, so it follows at once: with a
    # client it is Mantel's engine (when the music settings are imported), with none the interim bridge to HA.
    client = app.get("ma")
    if cur is None:
        cfg.ma_url = ""
        _set(app, "ma", None)
        if client is not None:
            await client.close()
    else:
        cfg.ma_url = cur.url
        if client is None:
            # a new client takes the page sockets' subscriptions the last one had (ma_connector.register's table)
            client = ma_connector.MaClient(cur.url, cfg.ma_token_file, gate=app.get("ma_gate") or REFUSE_ALL,
                                           token_source=conns.ma_token, listeners=app.get("ma_listeners"))
            _set(app, "ma", client)
            client.start()
        else:
            client.token_source = conns.ma_token
            client.retarget(cur.url, conns.ma_token)
            client.start()           # it may have stopped earlier for want of a token
    music_host = app.get("music")
    if music_host is not None:
        music_host.connection_changed()
    features = app.get("features")
    if features is not None:                       # Music may now turn on by itself (features/auto.py)
        features.spawn(features.auto.connection_changed())


def restart_house_tz(app: web.Application, hub: Hub) -> None:
    old = app.get("tz_task")
    if old is not None and not old.done():
        old.cancel()
    _set(app, "tz_task", asyncio.get_running_loop().create_task(house_tz(app, hub)))


async def policy_tick(app: web.Application, hub: Hub, every: float = POLICY_TICK) -> None:
    """Once a minute: schedules and guest windows open or close, roles change, sessions and devices
    are revoked. Each socket's principal is re-read; a socket whose session is gone is closed."""
    n = 0
    while True:
        await asyncio.sleep(every)
        t0 = time.perf_counter()
        try:
            await tick_once(app, hub)
        except Exception:  # noqa: BLE001 -- the next tick tries again
            log.exception("policy tick failed")
        # how long the minute's work took (Mantel Settings -> About -> Performance); a failed one counts too
        performance.STATS.tick((time.perf_counter() - t0) * 1000.0)
        n += 1
        if n % 60 == 1:      # and once an hour in the log, for whoever reads it there (the App's log, 2026-10-29)
            performance.log_summary(app)


async def tick_once(app: web.Application, hub: Hub) -> None:
    try:   # still no Owner and the setup code expired: log a new one
        accounts.announce_setup_code(app)
    except Exception:  # noqa: BLE001
        log.exception("setup code step failed")
    audit = app.get("audit")
    if audit is not None:
        try:  # the audit's retention window (at most hourly; the maintenance path logs what it deleted)
            audit.maybe_purge(getattr(app["cfg"], "audit_retention_days", 365.0))
        except Exception:  # noqa: BLE001 -- never let maintenance stop the policy tick
            log.exception("audit retention step failed (nothing was deleted)")
    talk = app.get("talk")
    if talk is not None:          # unused live-talk tickets get their audit result (open talks are in app["live"])
        try:
            talk.sweep()
        except Exception:  # noqa: BLE001
            log.exception("live talk tick failed")
    intercom = app.get("intercom")
    if intercom is not None:      # unused Intercom tickets get their result; idle drafts are dropped
        try:
            await intercom.relay.tick()
        except Exception:  # noqa: BLE001
            log.exception("intercom tick failed")
    # every page socket, relayed context, talk, proxied socket, link and subscription (live.py): its principal read
    # again (a session or device gone ends it), then its own check (a feature, a speaker, a camera no longer allowed)
    await app["live"].check(why="policy_tick")
    hub.registry_feed.changed()      # a schedule opened or closed: what a page's registry holds may have too


async def house_tz(app: web.Application, hub: Hub, attempts: int | None = None) -> None:
    """The house's time zone (for grant schedules, guest windows and the nightly backup) from HA's get_config,
    cfg.house_tz until then. It keeps asking (at most a minute apart) until HA answers: given up after about
    26 minutes, a Mantel connected to HA later than that (the first run's Connections page) ran in UTC until
    restarted. A saved Home Assistant connection starts it again (restart_house_tz)."""
    authz: Authz = app["authz"]
    delay = 2.0
    tries = 0
    while attempts is None or tries < attempts:
        tries += 1
        try:
            got = await hub.readproxy.request({"type": "get_config"})  # type: ignore[union-attr]
            if app.get("frame_origins") is not None:
                app["frame_origins"].learn(got)      # HA's own addresses may frame Mantel (frame_origins.py)
            if isinstance(got, dict):
                # latitude and country set the defaults a house has not chosen (hemisphere, US-only themes)
                settings_model.set_house_place(got.get("latitude"), got.get("country"))
            if isinstance(got, dict) and isinstance(got.get("location_name"), str):
                _set(app, "house_name", got["location_name"][:64])     # the house's name in system alerts
            tz = got.get("time_zone") if isinstance(got, dict) else None
            if isinstance(tz, str) and tz:
                if authz.set_tz(tz, "home_assistant"):
                    await tick_once(app, hub)
                log.info("house time zone: %s (from Home Assistant)", authz.tz)
            return
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001 -- HA not up yet: keep the fallback and retry
            log.info("house time zone not read yet (%s); using %s", type(exc).__name__, authz.tz)
        await asyncio.sleep(delay)
        delay = min(delay * 2, 60.0)
