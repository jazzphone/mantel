"""AIRPLAY OUT'S DOORS (phase 35): the sender that plays a Live TV channel on a paired screen, and how pages and the
iPhone app ask it.

* ``Sender`` (``app["airplay_sender"]``): ``play(principal, channel, screen)`` asks Live TV for the channel's stream
  and its keyed address exactly as Apple's player on the Live TV page does (``live_tv.hls``: feature ``live_tv`` and
  ``view`` on the channel's camera, a key minted for this person and re-checked on every fetch), then hands the
  screen that address (session.Show). One show a screen: a second play replaces the first. The screen's fetches hold
  the stream (``live_tv.hold``); when the show ends the hold runs out with its lease. Every play and stop is in the
  audit before the screen is told (a play once Live TV has said yes).
* The socket (HK's pages): ``hk_tv/screens`` (the screens a person may send to, and what each plays),
  ``hk_tv/play_on`` / ``hk_tv/play_off``; HK Settings' AirPlay Screens, Owner and Admin: ``hk_tv/screens/manage``
  (the paired ones with their addresses, and those on the network), ``hk_tv/camera_on`` (a camera on one or more
  screens for some seconds: camera.py), ``hk_tv/screen_pair`` (begin: the code shows;
  finish: the code), ``hk_tv/screen_remove``, ``hk_tv/screen_rename``.
* The app (``apps/app_tv.py``): ``POST /api/app/tv/play`` and ``/api/app/tv/stop`` for the Live TV widget's Play On.
* **A show ends by itself**: paused on the screen's remote, PAUSE_END_S after (the remote's press reaches Mantel at
  once; a paused player goes on fetching for minutes); once its stream goes unwatched (``stream_dropped``: the screen
  left it, nobody fetched it for live_tv.SCREEN_HOLD_S); and, whatever the screen does, MAX_SHOW_S after it started (2026-11-25, the owner: "We probably should close a
  stream after 2 hours or so as well as a safety net"), so a screen left playing never holds the tuner for good.
  Playing it again starts the time again. ``on_change`` hears each screen whose show started or ended (the Home app's
  TVs, cameras/live_tv_buttons.py).
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Callable

from ...connectors import Ctx, Forbidden, read_routes
from ...storage import audit
from . import hap
from .rtsp import AirPlayError
from .screens import Screens
from .session import Show

log = logging.getLogger("mantel.airplay_out")

START_TIMEOUT = 20.0
MAX_SHOW_S = 2 * 3600.0           # the safety net: a show ends this long after it started
LET_GO_S = 5.0                    # a screen's player may say it still plays this long after its show ended
PAUSE_END_S = 5.0                 # a show paused on the screen's remote ends this long after, unless played again


class Sender:
    def __init__(self, app: Any, screens: Screens) -> None:
        self.app, self.screens = app, screens
        self.shows: dict[str, tuple[Show, dict]] = {}          # screen id -> (its show, {channel, name, by})
        self.max_show, self.pause_end = MAX_SHOW_S, PAUSE_END_S
        self._limits: dict[str, asyncio.TimerHandle] = {}      # screen id -> its show's safety net
        self._pauses: dict[str, asyncio.TimerHandle] = {}      # screen id -> its paused show's end
        self._where: dict[str, dict] = {}                      # screen id -> its {host, name}, as last sent to
        self._let_go: dict[str, float] = {}                    # screen id -> when its last show ended (the loop's clock)
        self.on_change: list[Callable[[str], None]] = []       # a screen's show started or ended (its id)

    def _base(self) -> str:
        url = getattr(self.app.get("cfg"), "public_url", "") or ""
        if not url.startswith("https://"):
            raise ConnectionError("Mantel has no https address a screen can fetch a picture from")
        return url.rstrip("/")

    async def play(self, principal: Any, number: str, sid: str, via: str | None = None) -> dict:
        tv = self.app.get("live_tv")
        screen = self.screens.get(sid) if isinstance(sid, str) else None
        if tv is None or screen is None:
            raise LookupError("no such screen")
        ch = next((c for c in tv.channels() if c.get("number") == number), None) if isinstance(number, str) else None
        if ch is None:
            raise LookupError("no such channel")
        user = getattr(getattr(principal, "identity", None), "user", None)
        detail = {"channel": number, "channel_name": ch.get("name"), "screen": sid, "screen_name": screen.get("name"),
                  **({"via": via} if via else {})}
        # Live TV's own question first (feature, the channel's camera): a refused play leaves no audit row
        # the screen's picture (a square HomeView's Fill, say: Home App's Picture and Blurred Edges,
        # cameras/live_tv_buttons.py)
        buttons = self.app.get("live_tv_buttons")
        picture = buttons.look(sid) if buttons is not None else None
        got = await tv.hls(Ctx(send=_quiet, identity=principal), {"type": "hk_tv/hls", "entity_id": ch["camera"],
                                                                  **({"picture": picture} if picture else {})})
        if not isinstance(got, dict) or not got.get("shared"):
            raise ConnectionError("Live TV gave no address a screen can play")
        audit.config(None, principal, "live_tv.airplay.play", detail, app=self.app)
        await self.send(sid, screen, f"{self._base()}/go2rtc/{got['shared']}",
                        {"channel": number, "name": ch.get("name"), "by": getattr(user, "id", None),
                         "stream": got["shared"].split("src=", 1)[-1].split("&", 1)[0]}, self.max_show)
        return {"playing": {"channel": number, "name": ch.get("name")}, "screen": sid}

    async def send(self, sid: str, screen: dict, url: str, info: dict, limit: float) -> None:
        """The screen handed ``url`` as its one show (an earlier one replaced), ended ``limit`` seconds on. The caller
        has asked who may and written the audit. PermissionError: pair it again; ConnectionError: it didn't play."""
        old = self.shows.pop(sid, None)
        if old is not None:
            await old[0].stop()
        creds = hap.Credentials.loads(screen["creds"])
        show = Show(screen["host"], creds, int(screen.get("port") or 7000), psi=screen.get("psi") or None,
                    on_end=lambda s, sid=sid: self._ended(sid, s),
                    on_pause=lambda s, paused, sid=sid: self._paused(sid, s, paused))
        self.shows[sid] = (show, info)
        self._where[sid] = {"host": screen.get("host"), "name": screen.get("name")}
        try:
            await asyncio.wait_for(show.start(url), START_TIMEOUT)
        except (AirPlayError, hap.PairingError, OSError, asyncio.TimeoutError) as exc:
            self.shows.pop(sid, None)
            self._let_go[sid] = asyncio.get_running_loop().time()
            self._changed(sid)
            if isinstance(exc, hap.PairingError) and exc.code == 2:
                raise PermissionError("the screen no longer knows Mantel: pair it again in Settings") from exc
            raise ConnectionError(f"the screen didn't play it ({type(exc).__name__})") from exc
        old_limit = self._limits.pop(sid, None)
        if old_limit is not None:
            old_limit.cancel()
        self._limits[sid] = asyncio.get_running_loop().call_later(limit, self._too_long, sid, show)
        self._changed(sid)

    async def stop(self, principal: Any, sid: str, via: str | None = None) -> dict:
        got = self.shows.get(sid) if isinstance(sid, str) else None
        if got is None or got[0].ended.is_set():
            return {"playing": None, "screen": sid}
        audit.config(None, principal, "live_tv.airplay.stop", {"screen": sid, "channel": got[1].get("channel"),
                     **({"via": via} if via else {})}, app=self.app)
        await got[0].stop()
        return {"playing": None, "screen": sid}

    def stream_dropped(self, name: str) -> None:
        """Live TV let a stream go (live_tv.on_drop): nobody fetched it for its lease (HLS_LEASE_S), so a screen that
        played it has paused or stopped it. Its show ends: the screen leaves AirPlay instead of sitting paused on a
        stream that is gone (2026-11-24, the owner: "there doesn't look like there is a way to stop it")."""
        for sid, (show, info) in list(self.shows.items()):
            if info.get("stream") == name and not show.ended.is_set():
                log.info("airplay show on %s: its stream went unwatched; ending it", info.get("name"))
                asyncio.ensure_future(show.stop())

    def playing(self, sid: str) -> dict | None:
        """What Live TV plays there, or None (a camera's show is not Live TV: camera.py)."""
        got = self.shows.get(sid)
        if got is None or got[0].ended.is_set() or "channel" not in got[1]:
            return None
        return {k: v for k, v in got[1].items() if k != "stream"}

    def on_now(self) -> list[dict]:
        """The screens ({host, name}) a show of Mantel's is on, or was until LET_GO_S ago: what their players say
        they play is Mantel's own, never music (music/music_states.py)."""
        if not self.shows and not self._let_go:
            return []
        now = asyncio.get_running_loop().time()
        self._let_go = {sid: at for sid, at in self._let_go.items() if now - at < LET_GO_S}
        return [self._where[sid] for sid in {*self.shows, *self._let_go} if sid in self._where]

    def _too_long(self, sid: str, show: Show) -> None:
        """A show's time is up (Live TV's safety net, MAX_SHOW_S; a camera's own seconds): the show still on the screen
        ends; nobody asked, so nothing is audited."""
        cur = self.shows.get(sid)
        if cur is not None and cur[0] is show and not show.ended.is_set():
            log.info("airplay show of %s: its time is up; ending it", cur[1].get("name"))
            asyncio.ensure_future(show.stop())

    def _paused(self, sid: str, show: Show, paused: bool) -> None:
        """The screen's remote paused the show (or played it again). Paused, it ends PAUSE_END_S later: Live TV's
        pause would only fall behind live, and the screen goes back to what it showed (2026-11-25, the owner: "Should
        we kill after 5 seconds for example. Worst case, someone just has to restart right?")."""
        old = self._pauses.pop(sid, None)
        if old is not None:
            old.cancel()
        if paused:
            self._pauses[sid] = asyncio.get_running_loop().call_later(self.pause_end, self._pause_over, sid, show)

    def _pause_over(self, sid: str, show: Show) -> None:
        self._pauses.pop(sid, None)
        cur = self.shows.get(sid)
        if cur is not None and cur[0] is show and show.paused and not show.ended.is_set():
            log.info("airplay show of %s: paused on the screen; ending it", cur[1].get("name"))
            asyncio.ensure_future(show.stop())

    def _changed(self, sid: str) -> None:
        for fn in list(self.on_change):
            try:
                fn(sid)
            except Exception:                                   # a listener's fault never stops a show
                log.exception("airplay show listener")

    def _ended(self, sid: str, show: Show) -> None:
        cur = self.shows.get(sid)
        if cur is not None and cur[0] is show:
            del self.shows[sid]
            self._let_go[sid] = asyncio.get_running_loop().time()
            for timers in (self._limits, self._pauses):
                t = timers.pop(sid, None)
                if t is not None:
                    t.cancel()
            self._changed(sid)

    async def close(self, _app: Any = None) -> None:
        for t in [*self._limits.values(), *self._pauses.values()]:
            t.cancel()
        for show, _ in list(self.shows.values()):
            await show.stop()

    def visible(self) -> list[dict]:
        """The screens anyone with Live TV may send to: a name and what it plays."""
        return [{"id": s["id"], "name": s["name"], "playing": self.playing(s["id"])} for s in self.screens.listed()]


async def _quiet(_msg: dict) -> None:
    return None


def _only(msg: dict, keys: set[str]) -> None:
    from ...ha.readproxy import ReadBlocked
    if set(msg) - {"type", "id"} - keys:
        raise ReadBlocked(f"{msg.get('type')} carries {', '.join(sorted(keys)) or 'nothing'} only")


async def _manager(app: Any, ctx: Ctx) -> None:
    from ...settings_store.docs import Scope
    service = app.get("settings")
    if service is None or not await service.allowed(ctx.identity, Scope("house", "settings")):
        raise Forbidden("AirPlay Screens needs configure on settings")


def register(app: Any) -> Sender | None:
    """``app["airplay_screens"]`` and ``app["airplay_sender"]``, and the socket's doors. Call after Live TV."""
    if "airplay_sender" in app:
        return app["airplay_sender"]
    cfg, box = app.get("cfg"), app.get("secret_box")
    if cfg is None or box is None:
        return None
    from ...connections import SealedFiles
    from .screens import ScreensFile
    screens = Screens(SealedFiles(cfg.connections_dir, box, record=ScreensFile), _found_dir(cfg),
                      clock=app.get("clock") or time.time)
    sender = Sender(app, screens)
    app["airplay_screens"], app["airplay_sender"] = screens, sender
    tv = app.get("live_tv")
    if tv is not None and hasattr(tv, "on_drop"):
        tv.on_drop.append(sender.stream_dropped)
    music = app.get("music")
    if music is not None:            # (what its player says it plays is then Mantel's own, never music)
        sender.on_change.append(lambda _sid: music.states.screens_changed(LET_GO_S + 0.1))
    if hasattr(app, "on_cleanup"):
        app.on_cleanup.append(sender.close)

    async def listed(ctx: Ctx, msg: dict):
        _only(msg, set())
        return {"screens": sender.visible()}

    async def manage(ctx: Ctx, msg: dict):
        _only(msg, set())
        await _manager(app, ctx)
        return {"screens": [{**s, "playing": sender.playing(s["id"])} for s in screens.listed()],
                "found": screens.found()}

    async def pair(ctx: Ctx, msg: dict):
        _only(msg, {"step", "host", "port", "name", "model", "psi", "pairing", "code"})
        await _manager(app, ctx)
        step = msg.get("step")
        try:
            if step == "begin":
                return {"pairing": await screens.begin(msg.get("host"), msg.get("port") or 7000,
                                                       msg.get("name") or "", msg.get("model") or "", msg.get("psi") or "")}
            if step == "finish":
                user = getattr(getattr(ctx.identity, "identity", None), "user", None)
                audit.config(None, ctx.identity, "live_tv.airplay.screen_paired", {"pairing": str(msg.get("pairing"))[:24]},
                             app=app)
                return {"screen": await screens.finish(msg.get("pairing"), str(msg.get("code") or ""),
                                                       getattr(user, "id", None))}
            if step == "cancel":
                screens.cancel(msg.get("pairing"))
                return {"canceled": True}
        except hap.PairingError as exc:
            return {"error": "wrong_code" if exc.code == 2 else "refused", "message": str(exc)}
        except (AirPlayError, OSError, asyncio.TimeoutError) as exc:
            return {"error": "unreachable", "message": f"the screen didn't answer ({type(exc).__name__})"}
        except (ValueError, LookupError) as exc:
            return {"error": "invalid", "message": str(exc)}
        finally:
            if step == "finish":
                _screens_changed(app)
        return {"error": "invalid", "message": "step is begin, finish or cancel"}

    async def remove(ctx: Ctx, msg: dict):
        _only(msg, {"screen"})
        await _manager(app, ctx)
        sid = msg.get("screen")
        if not isinstance(sid, str) or screens.get(sid) is None:
            return {"error": "not_found"}
        audit.config(None, ctx.identity, "live_tv.airplay.screen_removed", {"screen": sid,
                     "name": screens.get(sid).get("name")}, app=app)
        if sid in sender.shows:
            await sender.shows[sid][0].stop()
        screens.remove(sid)
        _screens_changed(app)
        return {"removed": sid}

    async def rename(ctx: Ctx, msg: dict):
        _only(msg, {"screen", "name"})
        await _manager(app, ctx)
        sid = msg.get("screen")
        if not isinstance(sid, str) or screens.get(sid) is None:
            return {"error": "not_found"}
        audit.config(None, ctx.identity, "live_tv.airplay.screen_renamed", {"screen": sid}, app=app)
        got = screens.rename(sid, str(msg.get("name") or ""))
        _screens_changed(app)
        return {"screen": {k: got.get(k) for k in ("id", "name")}}

    async def play_on(ctx: Ctx, msg: dict):
        _only(msg, {"channel", "screen"})
        return await _answer(sender.play(ctx.identity, msg.get("channel"), msg.get("screen")))

    async def play_off(ctx: Ctx, msg: dict):
        _only(msg, {"screen"})
        return await _answer(sender.stop(ctx.identity, msg.get("screen")))

    async def camera_on(ctx: Ctx, msg: dict):
        _only(msg, {"entity_id", "screens", "seconds"})
        await _manager(app, ctx)
        return await _answer(show_camera(sender, ctx.identity, msg.get("entity_id"), msg.get("screens"),
                                         msg.get("seconds", SECONDS)))

    from ...connectors import Route
    from .camera import SECONDS, show_camera
    read_routes(app).update({
        "hk_tv/screens": Route(request=listed), "hk_tv/screens/manage": Route(request=manage),
        "hk_tv/screen_pair": Route(request=pair), "hk_tv/screen_remove": Route(request=remove),
        "hk_tv/screen_rename": Route(request=rename), "hk_tv/play_on": Route(request=play_on),
        "hk_tv/play_off": Route(request=play_off), "hk_tv/camera_on": Route(request=camera_on),
    })
    return sender


def _screens_changed(app: Any) -> None:
    """A screen paired, renamed or removed: the Home app's buttons for it follow (cameras/live_tv_buttons.py)."""
    house, host = app.get("linked_house"), app.get("features")
    if house is not None and host is not None:
        host.spawn(house.refresh())


def _found_dir(cfg: Any):
    """Where the announcer lists the screens it sees: the volume the two share, else the data folder."""
    from pathlib import Path
    if getattr(cfg, "found_dir", None):
        return Path(cfg.found_dir)
    return Path(cfg.data_dir).expanduser() if getattr(cfg, "data_dir", None) else None


async def _answer(job) -> dict:
    """A play or stop as the page and the app read it: the result, or ``error`` (forbidden, not_found, unpaired,
    unavailable) with the reason."""
    try:
        return await job
    except Forbidden as exc:
        return {"error": "forbidden", "message": str(exc)}
    except LookupError as exc:
        return {"error": "not_found", "message": str(exc)}
    except PermissionError as exc:
        return {"error": "unpaired", "message": str(exc)}
    except ConnectionError as exc:
        return {"error": "unavailable", "message": str(exc)}
