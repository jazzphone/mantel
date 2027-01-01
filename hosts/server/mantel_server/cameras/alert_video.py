"""A NOTIFICATION AS A SHORT VIDEO (2026-12-31): an AirPlay screen plays video, so a card (alert_card.py) is one.

    film(svg, fonts, family, seconds, sound)   the card, held ``seconds``, with its sound: an HLS playlist and its parts
    words(svg, fonts, family)                  a camera's words as a small clear PNG, for ``camera_filter``
    camera_filter(png, shape)                  ffmpeg's filter: the camera's picture at the top, the words over the rest
    photo(jpeg, png, shape, seconds)           the same picture from the camera's still, as parts a live stream goes on from

``film``, ``words`` and ``photo`` run in the image worker (imaging.run), so this imports nothing of the server's. The film is made
whole before the screen is asked to play it: a still picture, FPS a second, so a minute of it takes well under a second.

THE WORDS GO IN THE FILTER ITSELF, as a ``data:`` address: go2rtc reaches no file of Mantel's, and an address it could
fetch would be one more thing open. Kept to a few colors, they are some 10 KB; an argument may be 128 KB (WORDS_MAX).
"""
from __future__ import annotations

import base64
import io
import math
import re
import tempfile
from pathlib import Path

from .alert_card import PT, SIZE, picture_height

FPS = 5
PHOTO_FPS = 1                # a photo's: drawn while someone waits for it, and nothing in it moves
RATE = 48000
PART_S = 4
WORDS_MAX = 90_000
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


def words(svg: str, font_files: list[str], family: str) -> bytes:
    from PIL import Image
    with Image.open(io.BytesIO(_png(svg, font_files, family))) as im:
        rgba = im.convert("RGBA")
        for colors in (96, 32, 12):
            out = io.BytesIO()
            rgba.quantize(colors, method=Image.Quantize.FASTOCTREE).save(out, "PNG", optimize=True)
            if len(out.getvalue()) * 4 / 3 < WORDS_MAX:
                break
        return out.getvalue()


def camera_filter(png: bytes, shape: float | None) -> str:
    """One argument with no space in it (go2rtc splits there). A camera taller than 4:3 stands whole in the middle."""
    h = round(picture_height(shape) * SIZE / PT / 2) * 2
    data = base64.b64encode(png).decode("ascii")
    if len(data) > 120_000:
        raise ValueError("the words are too large for ffmpeg's command line")
    return (f"scale={SIZE}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,"
            f"pad={SIZE}:{SIZE}:(ow-iw)/2:({h}-ih)/2:black[v];"
            rf"movie=filename=data\\:image/png\;base64\,{data}[w];[v][w]overlay")


def photo(jpeg: bytes | None, png: bytes, shape: float | None, seconds: float) -> tuple[bytes, list[tuple[float, bytes]]]:
    """(the init file, [(seconds, a part)]): fragmented MP4, as go2rtc's live parts are (alert_stream.py joins the two),
    with the still where ``camera_filter`` puts the live picture. No still: the words alone."""
    import av
    import numpy as np
    from PIL import Image
    h = round(picture_height(shape) * SIZE / PT / 2) * 2
    whole = Image.new("RGB", (SIZE, SIZE))
    if jpeg:
        with Image.open(io.BytesIO(jpeg)) as im:
            fit = min(SIZE / im.width, h / im.height)
            at = im.convert("RGB").resize((round(im.width * fit), round(im.height * fit)), Image.Resampling.LANCZOS)
            whole.paste(at, ((SIZE - at.width) // 2, (h - at.height) // 2))
    with Image.open(io.BytesIO(png)) as im:
        over = im.convert("RGBA")
        whole.paste(over, (0, 0), over)
    still = av.VideoFrame.from_image(whole).reformat(format="yuv420p", dst_colorspace="ITU709")      # a camera's colors
    still.colorspace = 1
    with tempfile.TemporaryDirectory() as td:
        opts = {"hls_time": "1", "hls_list_size": "0", "hls_segment_type": "fmp4", "hls_fmp4_init_filename": "init.mp4",
                "hls_segment_filename": f"{td}/%d.m4s"}
        with av.open(f"{td}/index.m3u8", "w", format="hls", options=opts) as out:
            v = out.add_stream("libx264", rate=PHOTO_FPS, options={"preset": "superfast", "crf": "20", "tune": "stillimage",
                                                             "g": str(PHOTO_FPS), "bf": "0", "profile": "high"})
            v.width, v.height, v.pix_fmt = SIZE, SIZE, "yuv420p"
            v.codec_context.colorspace = v.codec_context.color_primaries = v.codec_context.color_trc = 1
            a = out.add_stream("aac", rate=RATE, layout="stereo", bit_rate=64_000)
            quiet = np.zeros((2, RATE // PHOTO_FPS), dtype=np.float32)
            for n in range(int(seconds * PHOTO_FPS)):
                still.pts, still.time_base = n, v.codec_context.time_base
                out.mux(v.encode(still))
                f = av.AudioFrame.from_ndarray(quiet, format="fltp", layout="stereo")
                f.sample_rate, f.pts = RATE, n * quiet.shape[1]
                out.mux(a.encode(f))
            out.mux(v.encode(None))
            out.mux(a.encode(None))
        lengths = re.findall(r"#EXTINF:([0-9.]+)", Path(td, "index.m3u8").read_text())
        return Path(td, "init.mp4").read_bytes(), [(float(s), Path(td, f"{i}.m4s").read_bytes()) for i, s in enumerate(lengths)]
