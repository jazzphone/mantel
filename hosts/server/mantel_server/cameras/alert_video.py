"""A NOTIFICATION AS A SHORT VIDEO (2026-12-31): an AirPlay screen plays video, so a card (alert_card.py) is one.

    film(svg, fonts, family, seconds, sound)   the card, held ``seconds``, with its sound: an HLS playlist and its parts
    overlay(svg, fonts, family)                the words over an alert's cameras, as alert_mix.py lays them on each frame

Both run in the image worker (imaging.run), so this imports nothing of the server's. The film is made whole before the
screen is asked to play it: a still picture, FPS a second, so a minute of it takes well under a second.
"""
from __future__ import annotations

import io
import math
import tempfile
from pathlib import Path
from typing import Any

from .alert_card import SIZE

Overlay = list[tuple[Any, Any]]               # (256 less the words' share, their color by it), for Y, U and V

FPS = 5
RATE = 48000
PART_S = 4
# (seconds from its start, pitch, how long it rings, how loud: 1 is full scale)
ALARM = [(t, f, 0.34, 0.5) for t, f in ((0.0, 880.0), (0.4, 1108.7), (0.8, 880.0), (1.2, 1108.7))]
ALARM_EVERY = 3.0
CHIME = [(0.15, 783.99, 1.3, 0.16), (0.42, 1046.5, 1.8, 0.16)]


def _png(svg: str, font_files: list[str], family: str) -> bytes:
    import resvg_py
    return bytes(resvg_py.svg_to_bytes(svg_string=svg, font_files=list(font_files), skip_system_fonts=True,
                                       font_family=family, sans_serif_family=family, width=SIZE, height=SIZE))


def tone(sound: str | None, seconds: float):
    """The sound as mono floats: ``alarm`` again and again, ``chime`` once, or silence."""
    import numpy as np
    out = np.zeros(int(seconds * RATE), dtype=np.float32)
    notes = []
    if sound == "alarm":
        notes = [(at + n * ALARM_EVERY, f, ring, loud) for n in range(math.ceil(seconds / ALARM_EVERY))
                 for at, f, ring, loud in ALARM]
    elif sound == "chime":
        notes = CHIME
    for at, f, ring, loud in notes:
        i = int(at * RATE)
        t = np.arange(min(int(ring * RATE), len(out) - i)) / RATE if i < len(out) else np.zeros(0)
        if not len(t):
            continue
        shape = np.minimum(t / 0.006, 1) * np.exp(-t * 4.5 / ring) * np.clip((ring - t) / 0.03, 0, 1)
        out[i:i + len(t)] += (loud * shape * (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) / 1.25
                              ).astype(np.float32)
    return out


def film(svg: str, font_files: list[str], family: str, seconds: float, sound: str | None) -> dict[str, bytes]:
    """{"index.m3u8": ..., "0.ts": ...}"""
    import av
    import numpy as np
    from PIL import Image
    with Image.open(io.BytesIO(_png(svg, font_files, family))) as im:
        still = av.VideoFrame.from_image(im.convert("RGB")).reformat(format="yuv420p")
    with tempfile.TemporaryDirectory() as td:
        opts = {"hls_time": str(PART_S), "hls_playlist_type": "vod", "hls_segment_filename": f"{td}/%d.ts"}
        with av.open(f"{td}/index.m3u8", "w", format="hls", options=opts) as out:
            v = out.add_stream("libx264", rate=FPS, options={"preset": "veryfast", "crf": "16", "tune": "stillimage",
                                                             "g": str(FPS * PART_S), "bf": "0", "profile": "high"})
            v.width, v.height, v.pix_fmt = SIZE, SIZE, "yuv420p"
            a = out.add_stream("aac", rate=RATE, layout="stereo", bit_rate=128_000)
            pcm, step = tone(sound, seconds), RATE // FPS
            for n in range(int(seconds * FPS)):
                still.pts, still.time_base = n, v.codec_context.time_base
                out.mux(v.encode(still))
                part = pcm[n * step:(n + 1) * step]
                f = av.AudioFrame.from_ndarray(np.stack([part, part]), format="fltp", layout="stereo")
                f.sample_rate, f.pts = RATE, n * step
                out.mux(a.encode(f))
            out.mux(v.encode(None))
            out.mux(a.encode(None))
        return {p.name: p.read_bytes() for p in Path(td).iterdir()}


def overlay(svg: str, font_files: list[str], family: str) -> Overlay:
    """The words as the mixer lays them over every frame: how much of each pixel is theirs, and their own color planes,
    already multiplied by it (BT.709, as a camera's picture is)."""
    import numpy as np
    from PIL import Image
    with Image.open(io.BytesIO(_png(svg, font_files, family))) as im:
        px = np.asarray(im.convert("RGBA"), dtype=np.float32)
    r, g, b, a = (px[..., i] for i in range(4))
    luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    planes, a = (16 + luma * 219 / 255, 128 + (b - luma) / 1.8556 * 224 / 255, 128 + (r - luma) / 1.5748 * 224 / 255), a / 255

    def half(p):
        return p.reshape(SIZE // 2, 2, SIZE // 2, 2).mean(axis=(1, 3))
    small = half(a)
    alphas = a, small, small
    mine = planes[0] * a, half(planes[1] * a), half(planes[2] * a)
    return [((256 - np.rint(al * 256)).astype(np.uint16), np.rint(m * 256).astype(np.uint16))
            for al, m in zip(alphas, mine, strict=True)]
