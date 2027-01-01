"""SEVERAL CAMERAS AS ONE VIDEO THAT MANTEL DRAWS ITSELF (2027-01-01, the owner: an alert that draws "up to 4 cameras ...
as events get triggered they get added and then go away after a certain amount of time").

One alert is one unbroken HLS stream. Cameras come and go IN the picture, so the screen plays on and nothing reloads:

    Source   a thread a camera: its stream from go2rtc, decoded; the newest frame, and a little of its sound
    Mix      a thread an alert: FPS times a second the newest frame of each camera (its photo until there is one) in its
             place, the words over them, encoded into half-second parts
    Parts    the playlist: the last KEEP_S seconds of it, for the screens to fetch

* **A photo at once.** A camera can't be hurried: its first whole picture (a key frame) comes when it sends one, and
  nothing is pulled before the alert ("I don't like the idea of pulling camera streams 24x7"). Its still is there in under
  a second and stands in its place until then.
* **What is drawn is a Scene**, made on the event loop (features/airplay_cameras.py) and swapped whole. A scene with other
  cameras fades in over FADE frames; one with only other words does not.
* **The sound** is the newest camera's that has any, as loud as ``loud`` says at each frame (Camera Sound).
* **What it costs**: about a third of a core for one camera and two thirds for four, only while a screen shows it.
"""
from __future__ import annotations

import io
import logging
import struct
import threading
import time
from collections import deque
from collections.abc import Callable, Iterator
from typing import Any, NamedTuple

from .alert_card import SIZE
from .alert_grid import Place, inside
from .alert_video import RATE, Overlay

log = logging.getLogger("mantel.airplay_alerts")

FPS, KEY_EVERY = 20, 10                  # a part is a key frame and what follows it: half a second
LEAD_S = 1.0                             # drawn ahead of the clock, so that a screen has something to start with
KEEP_S = 20.0                            # a screen plays some 3 s behind the newest part
FADE = 6                                 # frames
AGAIN_S = 1.0                            # a camera that didn't answer, or stopped, is asked again this much later
OPEN_S, READ_S = 12.0, 8.0               # the longest a camera's stream is waited for
SOUND_MAX = RATE // 2                    # a camera's sound kept: no more than this behind its picture
EMPTY = (40, 128, 128)                   # a box's own color beside a 4:3 picture (#1C1C1E)


# -- fragmented MP4, as much of it as it takes to cut it into parts ---------------------------------------------------
def boxes(b: bytes) -> Iterator[tuple[bytes, int, int]]:
    """(kind, where it begins, where it ends) of each whole box."""
    at = 0
    while at + 8 <= len(b):
        size, kind = struct.unpack_from(">I4s", b, at)
        if size < 8 or at + size > len(b):
            return
        yield kind, at, at + size
        at += size


class Parts:
    """What the encoder writes, as an HLS playlist and its files (``get(name)``). Written by the mix's thread, read by the
    event loop: each list is replaced or appended to whole."""

    def __init__(self) -> None:
        self.init = b""
        self.live: deque[tuple[int, bytes]] = deque(maxlen=int(KEEP_S * FPS / KEY_EVERY))
        self.made = 0
        self._raw = b""
        self.ready = threading.Event()                   # there is something to play

    def write(self, data: bytes) -> int:
        """PyAV's output file."""
        self._raw += bytes(data)
        done, moof = 0, None
        for kind, start, end in boxes(self._raw):
            if kind == b"moov":
                self.init, done = self._raw[:end], end
            elif kind == b"moof":
                moof = start
            elif kind == b"mdat" and moof is not None:
                self.live.append((self.made, self._raw[moof:end]))
                self.made, done, moof = self.made + 1, end, None
                self.ready.set()
        self._raw = self._raw[done:]
        return len(data)

    def playlist(self) -> bytes:
        live = list(self.live)
        each = KEY_EVERY / FPS
        rows = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-TARGETDURATION:1", f"#EXT-X-MEDIA-SEQUENCE:{live[0][0] if live else 0}",
                "#EXT-X-INDEPENDENT-SEGMENTS", '#EXT-X-MAP:URI="init.mp4"']
        for n, _ in live:
            rows += [f"#EXTINF:{each:.3f},", f"v{n}.m4s"]
        return ("\n".join(rows) + "\n").encode()

    def get(self, name: str) -> bytes | None:
        if name == "index.m3u8":
            return self.playlist() if self.live else None
        if name == "init.mp4":
            return self.init or None
        if not name.startswith("v"):
            return None
        n = int(name[1:].removesuffix(".m4s"))
        return next((part for m, part in list(self.live) if m == n), None)


# -- a camera ------------------------------------------------------------------------------------------------------
def open_stream(url: str) -> Any:
    import av
    return av.open(url, timeout=(OPEN_S, READ_S), options={"fflags": "nobuffer", "probesize": "1000000",
                                                           "analyzeduration": "1000000"})


class Source:
    """One camera's stream, read while anything shows it: ``frame`` its newest picture, ``sound(n)`` its sound since."""

    def __init__(self, camera: str, url: str, opener: Callable[[str], Any] = open_stream) -> None:
        self.camera, self.url, self.opener = camera, url, opener
        self.frame: Any = None
        self.frames = 0
        self._sound: deque[Any] = deque()
        self._has = 0
        self.lock, self.over = threading.Lock(), threading.Event()
        self.began = time.monotonic()
        self.thread = threading.Thread(target=self._run, name=f"alert-{camera}", daemon=True)
        self.thread.start()

    @property
    def shape(self) -> float | None:
        f = self.frame
        return f.width / f.height if f is not None else None

    def close(self) -> None:
        self.over.set()

    def _run(self) -> None:
        while not self.over.is_set():
            try:
                with self.opener(self.url) as got:
                    self._read(got)
            except Exception as exc:  # noqa: BLE001 -- asked again; its photo or last picture stays meanwhile
                if not self.over.is_set():
                    log.info("airplay alert: %s's live picture stopped (%s)", self.camera, type(exc).__name__)
            self.over.wait(AGAIN_S)
        self.frame = None

    def _read(self, got: Any) -> None:
        import av
        streams = [*got.streams.video[:1], *got.streams.audio[:1]]
        if not got.streams.video:
            raise ValueError("no picture")
        got.streams.video[0].thread_type = "SLICE"            # (frame threads would hold pictures back)
        even = av.AudioResampler(format="fltp", layout="stereo", rate=RATE)
        for packet in got.demux(*streams):
            if self.over.is_set():
                return
            try:
                frames = packet.decode()
            except av.error.InvalidDataError:                 # before the first key frame
                continue
            for f in frames:
                if isinstance(f, av.VideoFrame):
                    if self.frame is None:
                        log.info("airplay alert: %s's live picture came in %.1f s", self.camera, time.monotonic() - self.began)
                    self.frame, self.frames = f, self.frames + 1
                else:
                    with self.lock:
                        for s in even.resample(f):
                            self._sound.append(s.to_ndarray())
                            self._has += s.samples
                        while self._has > SOUND_MAX:
                            self._has -= self._sound.popleft().shape[1]

    @property
    def heard(self) -> bool:
        return self._has > 0

    def sound(self, n: int) -> Any:
        """The next ``n`` samples of it, silence where there is none yet."""
        import numpy as np
        out, at = np.zeros((2, n), dtype=np.float32), 0
        with self.lock:
            while at < n and self._sound:
                first = self._sound.popleft()
                take = min(n - at, first.shape[1])
                out[:, at:at + take] = first[:, :take]
                if take < first.shape[1]:
                    self._sound.appendleft(first[:, take:])
                at, self._has = at + take, self._has - take
        return out


# -- the picture ---------------------------------------------------------------------------------------------------
class Shown(NamedTuple):
    source: Source | None
    photo: Any                                          # its still, an av.VideoFrame, or None
    place: Place


class Scene(NamedTuple):
    cameras: tuple[str, ...]                            # oldest first: another set fades in
    shown: tuple[Shown, ...]
    words: Overlay


def photo_frame(jpeg: bytes) -> Any:
    import av
    from PIL import Image
    with Image.open(io.BytesIO(jpeg)) as im:
        return av.VideoFrame.from_image(im.convert("RGB"))


def _planes(frame: Any, w: int, h: int) -> tuple[Any, Any, Any]:
    """The frame at ``w`` by ``h``, as its three planes in BT.709. One that doesn't say what its colors are is taken as
    that (every camera's), never as a small old picture's."""
    rgb = frame.format.name.startswith("rgb")
    spaces = {} if not rgb and int(frame.colorspace) in (1, 2) else {"dst_colorspace": "ITU709"}
    if int(frame.color_range) == 2:                      # every brightness a byte has, where video keeps to 16-235
        spaces["dst_color_range"] = "MPEG"
    got = frame.reformat(width=w, height=h, format="yuv420p", **spaces).to_ndarray()
    return got[:h], got[h:h + h // 4].reshape(h // 2, w // 2), got[h + h // 4:].reshape(h // 2, w // 2)


class Canvas:
    """The frames of a mix, one after another."""

    def __init__(self) -> None:
        self.cameras: tuple[str, ...] = ()
        self.last: list[Any] | None = None
        self.old: list[Any] | None = None
        self.left = 0
        self._photos: dict[tuple[int, int, int], Any] = {}

    def _picture(self, s: Shown) -> tuple[tuple[int, int, int, int], tuple[Any, Any, Any]] | None:
        live = s.source.frame if s.source is not None else None
        f = live if live is not None else s.photo
        if f is None:
            return None
        x, y, w, h = inside(s.place.box, f.width / f.height)
        if live is not None:
            return (x, y, w, h), _planes(live, w, h)
        key = (id(f), w, h)
        if key not in self._photos:
            self._photos[key] = _planes(f, w, h)
        return (x, y, w, h), self._photos[key]

    def draw(self, scene: Scene) -> Any:
        import numpy as np
        out = [np.full((SIZE, SIZE), 16, np.uint8), *(np.full((SIZE // 2, SIZE // 2), 128, np.uint8) for _ in range(2))]
        for s in scene.shown:
            pic = self._picture(s)
            for i, k in enumerate((1, 2, 2)):
                if len(scene.shown) > 1:
                    bx, by, bw, bh = (v // k for v in s.place.box)
                    out[i][by:by + bh, bx:bx + bw] = EMPTY[i]
                if pic is not None:
                    x, y, w, h = (v // k for v in pic[0])
                    out[i][y:y + h, x:x + w] = pic[1][i]
        planes = [((p.astype(np.uint16) * rest + mine) >> 8).astype(np.uint8)
                  for p, (rest, mine) in zip(out, scene.words, strict=True)]
        if scene.cameras != self.cameras:
            self.old, self.left, self.cameras = self.last, FADE if self.last is not None else 0, scene.cameras
            self._photos.clear()
        if self.left and self.old is not None:
            new = (FADE + 1 - self.left) * 256 // (FADE + 1)
            planes = [((p.astype(np.uint16) * new + q.astype(np.uint16) * (256 - new)) >> 8).astype(np.uint8)
                      for p, q in zip(planes, self.old, strict=True)]
            self.left -= 1
        else:
            self.old = None
        self.last = planes
        return np.concatenate([planes[0], *(p.reshape(SIZE // 4, SIZE) for p in planes[1:])])


class Mix:
    """An alert's video, from its first scene until ``close``."""

    def __init__(self, scene: Scene, loud: Callable[[], float] = lambda: 1.0) -> None:
        self.parts, self.scene, self.over, self.loud = Parts(), scene, threading.Event(), loud
        self.thread = threading.Thread(target=self._run, name="alert-mix", daemon=True)
        self.thread.start()

    def close(self) -> None:
        self.over.set()

    def _run(self) -> None:
        try:
            self._encode()
        except Exception:  # the screens keep the last picture until the alert's time is up
            log.exception("airplay alert: its video stopped")

    def _encode(self) -> None:
        import av
        import numpy as np
        with av.open(self.parts, "w", format="mp4", options={
                "movflags": "empty_moov+default_base_moof+frag_keyframe", "flush_packets": "1"}) as out:
            v = out.add_stream("libx264", rate=FPS, options={
                "preset": "superfast", "crf": "23", "maxrate": "8M", "bufsize": "8M", "g": str(KEY_EVERY),
                "keyint_min": str(KEY_EVERY), "sc_threshold": "0", "bf": "0", "profile": "high", "tune": "zerolatency"})
            v.width, v.height, v.pix_fmt = SIZE, SIZE, "yuv420p"
            v.codec_context.colorspace = v.codec_context.color_primaries = v.codec_context.color_trc = 1
            v.codec_context.color_range = 1
            a = out.add_stream("aac", rate=RATE, layout="stereo", bit_rate=96_000)
            canvas, each, n, began = Canvas(), RATE // FPS, 0, time.monotonic() - LEAD_S
            while not self.over.is_set():
                late = time.monotonic() - began - n / FPS
                if late < 0:
                    self.over.wait(-late)
                    continue
                if late > LEAD_S + 1:                         # the computer is busy: the clock waits for it
                    began += late - LEAD_S
                scene = self.scene
                frame = av.VideoFrame.from_ndarray(canvas.draw(scene), format="yuv420p")
                frame.pts, frame.time_base, frame.colorspace, frame.color_range = n, v.codec_context.time_base, 1, 1
                out.mux(v.encode(frame))
                talks = next((s.source for s in reversed(scene.shown) if s.source is not None and s.source.heard), None)
                sound = av.AudioFrame.from_ndarray(talks.sound(each) * np.float32(self.loud()) if talks else quiet(each), format="fltp", layout="stereo")
                sound.sample_rate, sound.pts = RATE, n * each
                out.mux(a.encode(sound))
                n += 1


def quiet(n: int) -> Any:
    import numpy as np
    return np.zeros((2, n), dtype=np.float32)
