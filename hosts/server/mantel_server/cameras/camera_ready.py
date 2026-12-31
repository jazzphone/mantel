"""A CAMERA'S QUICK STREAM, KEPT READY (2026-12-31, the owner, of a camera AirPlayed to a HomeView: "Airplay started
quickly but the stream took about 10 seconds", then "speed it up!").

An HLS player shows nothing before a whole picture (a key frame), and a camera sends one every few seconds: its copied
stream made each step of the start wait for the next one, 4 to 8 s on the house before the player's own buffering.

* **Quick** (``quick_source``): the picture encoded again, KEY_EVERY_S apart, at most WIDTH wide, on the GPU where Live TV
  uses it. Measured on the house's go2rtc with a player like a HomeView's: a whole picture 0.05 to 0.5 s after asking, for
  about a quarter of a core while it runs (0.24 with VAAPI, 0.6 without).
* **Ready** (``Ready.keep``): Mantel itself watches the stream, reading and dropping it, so the camera is connected and the
  encoder running when a screen asks. For a set time, in memory: a restart forgets it. A stream that ends (go2rtc
  restarted, the camera away) is set up again, RETRY_S apart; a GPU that gives nothing is left for the CPU.

Nothing here decides who may watch: the stream is behind the /go2rtc/ gate as every other of the camera's.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

import aiohttp

log = logging.getLogger("mantel.cameras")

QUICK_TAIL = "_quick_hls"         # <camera stream>_quick_hls (cameras_direct.hls_stream)
KEY_EVERY_S = 0.5
WIDTH = 1280
READ_TIMEOUT_S = 20.0             # nothing for this long: the stream is not running
RETRY_S = (2.0, 5.0, 15.0, 30.0)
HOLD_EVERY_S = 5.0


def quick_source(name: str, hardware: str = "") -> str:
    """go2rtc's source for the quick stream, read from the camera's own (``name``). ``-force_key_frames`` and not ``-g``:
    go2rtc's h264 has a ``-g 50`` of its own after ours. ``-fps_mode passthrough``: live_tv.hls_source says why."""
    gpu = "#hardware=vaapi" if hardware == "vaapi" else ""
    return (f"ffmpeg:{name}#video=h264{gpu}#width={WIDTH}#raw=-force_key_frames#raw=expr:gte(t,n_forced*{KEY_EVERY_S})"
            "#raw=-fps_mode#raw=passthrough#audio=aac")


class Ready:
    """``DirectCameras.ready``."""

    def __init__(self, cams: Any) -> None:
        self.cams = cams
        self.kept: dict[str, tuple[asyncio.Task, float]] = {}      # camera -> (its watcher, until: monotonic)
        self.no_gpu = False                                       # the GPU gave nothing: the CPU from then on
        self.retry: tuple[float, ...] = RETRY_S

    def hardware(self) -> str:
        """The GPU when Live TV uses it (its own first play may have found it doesn't work)."""
        app = self.cams.app
        tv = app.get("live_tv")
        got = getattr(tv, "hardware", None)
        if got is None:
            got = getattr(app.get("cfg"), "live_tv_hardware", "")
        return "" if self.no_gpu else got or ""

    def keep(self, camera: str, seconds: float) -> None:
        """Keep ``camera``'s quick stream ready for ``seconds`` from now (0: no longer). The caller asked who may."""
        old = self.kept.pop(camera, None)
        if seconds <= 0:
            if old is not None:
                old[0].cancel()
            return
        until = self.cams.monotonic() + seconds
        if old is not None and not old[0].done():
            self.kept[camera] = (old[0], until)                   # the watcher goes on, for longer or shorter
            return
        task = asyncio.get_running_loop().create_task(self._watch(camera))
        self.cams._tasks.add(task)                                # canceled with the cameras' other work (stop)
        task.add_done_callback(self.cams._tasks.discard)
        self.kept[camera] = (task, until)

    def left(self, camera: str) -> float:
        got = self.kept.get(camera)
        return max(0.0, got[1] - self.cams.monotonic()) if got is not None else 0.0

    async def _watch(self, camera: str) -> None:
        tries = 0
        try:
            while self.left(camera) > 0:
                got, name = 0, None
                try:
                    name = await self.cams.hls_stream(camera, "high", quick=True)
                    got = await self._read(camera, name)
                except (aiohttp.ClientError, asyncio.TimeoutError, ConnectionError) as exc:
                    log.info("cameras: %s's quick stream stopped (%s)", camera, type(exc).__name__)
                if self.left(camera) <= 0:
                    return
                if name is not None:
                    self.cams.streams.pop(name, None)             # set up afresh: go2rtc may have forgotten it
                if got:
                    tries = 0
                elif name is not None and self.hardware() == "vaapi":
                    self.no_gpu = True
                    log.warning("cameras: the GPU gave nothing for %s's quick stream; using the CPU", camera)
                await asyncio.sleep(self.retry[min(tries, len(self.retry) - 1)])
                tries += 1
        finally:
            if self.kept.get(camera, (None,))[0] is asyncio.current_task():
                self.kept.pop(camera, None)

    async def _read(self, camera: str, name: str) -> int:
        """Watch the stream until it ends or its time is up; how many bytes came."""
        g, got, held = self.cams.go2rtc, 0, float("-inf")
        timeout = aiohttp.ClientTimeout(total=None, sock_connect=10, sock_read=READ_TIMEOUT_S)
        async with g.session().get(f"{g.base}/api/stream.mp4", params={"src": name}, timeout=timeout) as r:
            if r.status != 200:
                raise ConnectionError(f"go2rtc: {r.status}")
            began = time.monotonic()
            async for chunk in r.content.iter_chunked(64 * 1024):
                if not got:
                    log.info("cameras: %s's quick stream is ready (%.1f s)", camera, time.monotonic() - began)
                got += len(chunk)
                if self.left(camera) <= 0:
                    break
                now = self.cams.monotonic()
                if now - held >= HOLD_EVERY_S:
                    held = now
                    self.cams.hold(name)
        return got
