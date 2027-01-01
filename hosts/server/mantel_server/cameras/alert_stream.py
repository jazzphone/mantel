"""A CAMERA'S ALERT AS ONE STREAM: a photo at once, then the camera live (2027-01-01, the owner, of the front door on a
HomeView: "it did take about 10 seconds").

A camera can't be hurried: its first whole picture (a key frame) comes when the camera sends one, and nothing is pulled
before the alert ("I don't like the idea of pulling camera streams 24x7"). Its still is there in under a second. So the
screen is handed one HLS playlist that Mantel writes as it goes:

    the photo with the words on it (alert_video.photo), a part a second, AHEAD of them listed at a time
    #EXT-X-DISCONTINUITY
    the camera live with the same words and LIVE, as go2rtc hands it over (``pull``), from its first key frame

and the screen plays from one into the other as one video: nothing reloads, the words don't move. A camera that never
answers leaves its photo up for the whole time. All the screens of an alert read the same parts, so the camera and its
encoder run once however many show it.

Plain media: who may watch is features/airplay_alerts.py's question, asked on every fetch.
"""
from __future__ import annotations

import asyncio
import logging
import re
import struct
import time
from collections.abc import Callable, Iterator
from typing import Any

import aiohttp

from .live_tv import Go2rtcError

log = logging.getLogger("mantel.airplay_alerts")

AHEAD = 2                    # photo parts listed, the one playing among them: what a live picture then waits behind
PULL_S = 0.5                 # how often what go2rtc has gathered is taken (its own parts' length)
MISSES = 12                  # empty answers in a row: the camera stopped
BYTES_MAX = 64 << 20         # the live parts kept, for the alert's half minute
SESSION = re.compile(r"hls/playlist\.m3u8\?id=([A-Za-z0-9_-]{1,64})")


# -- fragmented MP4, as much of it as says how long a part is ------------------------------------------------------
def _boxes(b: bytes, at: int, end: int) -> Iterator[tuple[bytes, int, int]]:
    while at + 8 <= end:
        size, kind = struct.unpack_from(">I4s", b, at)
        if size < 8 or at + size > end:
            return
        yield kind, at + 8, at + size
        at += size


def _inside(b: bytes, at: int, end: int, *path: bytes) -> Iterator[tuple[int, int]]:
    for kind, s, e in _boxes(b, at, end):
        if kind == path[0]:
            if len(path) == 1:
                yield s, e
            else:
                yield from _inside(b, s, e, *path[1:])


def timescales(init: bytes) -> dict[int, int]:
    """{a track's id: its ticks a second}, the picture's alone when there is one."""
    out, picture = {}, {}
    for s, e in _inside(init, 0, len(init), b"moov", b"trak"):
        tk, md = next(_inside(init, s, e, b"tkhd"))[0], next(_inside(init, s, e, b"mdia", b"mdhd"))[0]
        track = struct.unpack_from(">I", init, tk + (20 if init[tk] else 12))[0]
        out[track] = struct.unpack_from(">I", init, md + (20 if init[md] else 12))[0]
        handler = next(_inside(init, s, e, b"mdia", b"hdlr"), None)
        if handler and init[handler[0] + 8:handler[0] + 12] == b"vide":
            picture[track] = out[track]
    return picture or out


def length(scales: dict[int, int], part: bytes) -> float:
    """A part's seconds: its samples' durations added up (go2rtc's playlist says 0.5 whatever the part holds)."""
    ticks: dict[int, int] = {}
    for s, e in _inside(part, 0, len(part), b"moof", b"traf"):
        h = next(_inside(part, s, e, b"tfhd"))[0]
        flags, track = struct.unpack_from(">II", part, h)
        if track not in scales:
            continue
        at = h + 8 + (8 if flags & 1 else 0) + (4 if flags & 2 else 0)
        each = struct.unpack_from(">I", part, at)[0] if flags & 8 else 0
        for t, _ in _inside(part, s, e, b"trun"):
            tf, count = struct.unpack_from(">II", part, t)
            at, step = t + 8 + (4 if tf & 1 else 0) + (4 if tf & 4 else 0), 4 * bin(tf & 0xF00).count("1")
            ticks[track] = ticks.get(track, 0) + (sum(struct.unpack_from(">I", part, at + i * step)[0] for i in range(count))
                                                  if tf & 0x100 else each * count)
    return max((n / scales[t] for t, n in ticks.items()), default=0.0)


class AlertStream:
    """The playlist and its parts, as a film's files are: ``get(name)``."""

    def __init__(self, photo: tuple[bytes, list[tuple[float, bytes]]], camera: str,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self.camera, self.clock = camera, clock
        self.init, self.photo = photo
        self.live_init, self.live = b"", []                    # type: bytes, list[tuple[float, bytes]]
        self.began: float | None = None                        # the first screen asked for the playlist
        self.photos: int | None = None                         # how many photo parts came before the live ones

    def listed(self) -> int:
        if self.photos is not None:
            return self.photos
        t, n = 0.0 if self.began is None else self.clock() - self.began, 0
        for seconds, _ in self.photo:                          # the one playing now, and the rest of AHEAD after it
            if t < 0:
                break
            t, n = t - seconds, n + 1
        return min(len(self.photo), n + AHEAD - 1)

    def add(self, init: bytes, seconds: float, part: bytes) -> None:
        if not self.live:
            self.photos, self.live_init = self.listed(), init
        self.live.append((seconds, part))

    def playlist(self) -> bytes:
        if self.began is None:
            self.began = self.clock()
        n = self.listed()
        longest = max(s for s, _ in self.photo[:n] + self.live)
        rows = ["#EXTM3U", "#EXT-X-VERSION:7", f"#EXT-X-TARGETDURATION:{max(1, int(longest + 0.5))}",
                "#EXT-X-MEDIA-SEQUENCE:0", '#EXT-X-MAP:URI="photo.mp4"']
        for i, (seconds, _) in enumerate(self.photo[:n]):
            rows += [f"#EXTINF:{seconds:.3f},", f"p{i}.m4s"]
        if self.live:
            rows += ["#EXT-X-DISCONTINUITY", '#EXT-X-MAP:URI="live.mp4"']
        for i, (seconds, _) in enumerate(self.live):
            rows += [f"#EXTINF:{seconds:.3f},", f"v{i}.m4s"]
        return ("\n".join(rows) + "\n").encode()

    def get(self, name: str) -> bytes | None:
        if name == "index.m3u8":
            return self.playlist()
        if name in ("photo.mp4", "live.mp4"):
            return (self.init if name == "photo.mp4" else self.live_init) or None
        parts = self.photo if name[0] == "p" else self.live
        i = int(name[1:].removesuffix(".m4s"))
        return parts[i][1] if i < len(parts) else None

    async def pull(self, go2rtc: Any, name: str, going: Callable[[], bool], hold: Callable[[str], None]) -> None:
        """The camera's own stream read into ``live`` while ``going()``. One that won't start is asked again; one that
        stopped after it played is over (the screen holds its last picture)."""
        while going() and not self.live:
            try:
                await self._session(go2rtc, name, going, hold)
            except (aiohttp.ClientError, asyncio.TimeoutError, Go2rtcError, struct.error, StopIteration) as exc:
                log.info("airplay alert: %s's live picture stopped (%s)", self.camera, type(exc).__name__)
            if not self.live:
                await asyncio.sleep(PULL_S)

    async def _session(self, go2rtc: Any, name: str, going: Callable[[], bool], hold: Callable[[str], None]) -> None:
        got = await go2rtc.hls(f"stream.m3u8?src={name}&mp4")
        m = SESSION.search((got or b"").decode("utf-8", "replace"))
        if m is None:
            return
        init, scales, misses, size, began = None, {}, 0, 0, time.monotonic()
        while going() and misses < MISSES and size < BYTES_MAX:
            hold(name)
            if init is None:
                init = await go2rtc.hls(f"hls/init.mp4?id={m[1]}")
                scales = timescales(init) if init else {}
            part = await go2rtc.hls(f"hls/segment.m4s?id={m[1]}&n={len(self.live)}") if init else None
            seconds = length(scales, part) if part else 0.0
            if seconds > 0:
                if not self.live:
                    log.info("airplay alert: %s's live picture came in %.1f s", self.camera, time.monotonic() - began)
                self.add(init, seconds, part)
                size, misses = size + len(part), 0
            else:
                misses += 1
            await asyncio.sleep(PULL_S)
