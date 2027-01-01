"""A CAMERA'S QUICK STREAM, for a camera put on a screen (2026-12-31, the owner, of a camera AirPlayed to a HomeView:
"Airplay started quickly but the stream took about 10 seconds", then "speed it up!").

An HLS player shows nothing before a whole picture (a key frame) and a camera sends one every few seconds, so its copied
stream made each step of the start wait for the next one. The quick stream is the picture encoded again, KEY_EVERY_S
apart, at most WIDTH wide, on the GPU where Live TV uses it (about a quarter of a core while it runs, 0.6 without).

ONLY WHILE A SCREEN SHOWS IT. Kept running all day it starts in about a second, and the owner said no to that ("I don't
like the idea of pulling camera streams 24x7"). Started from nothing the camera's own first key frame is still waited for:
2 to 6 s to a whole picture on the house's go2rtc.
"""
from __future__ import annotations

from typing import Any

QUICK_TAIL = "_quick_hls"         # <camera stream>_quick_hls (cameras_direct.hls_stream)
KEY_EVERY_S = 0.5
WIDTH = 1280


def alert_source(name: str, picture: str) -> str:
    """The quick stream with a notification's words on it (``picture``: alert_video.camera_filter), on the CPU: go2rtc's
    GPU pipeline has a filter of its own. About two thirds of a core while it shows, from the camera's medium stream."""
    return (f"ffmpeg:{name}#video=h264#raw=-vf#raw={picture}#raw=-force_key_frames#raw=expr:gte(t,n_forced*{KEY_EVERY_S})"
            "#raw=-fps_mode#raw=passthrough#audio=aac")


def quick_source(name: str, hardware: str = "") -> str:
    """go2rtc's source for the quick stream, read from the camera's own (``name``). ``-force_key_frames`` and not ``-g``:
    go2rtc's h264 has a ``-g 50`` of its own after ours. ``-fps_mode passthrough``: live_tv.hls_source says why."""
    gpu = "#hardware=vaapi" if hardware == "vaapi" else ""
    return (f"ffmpeg:{name}#video=h264{gpu}#width={WIDTH}#raw=-force_key_frames#raw=expr:gte(t,n_forced*{KEY_EVERY_S})"
            "#raw=-fps_mode#raw=passthrough#audio=aac")


def hardware(app: Any) -> str:
    """The GPU when Live TV uses it (its own first play may have found it doesn't work)."""
    got = getattr(app.get("live_tv"), "hardware", None)
    return (getattr(app.get("cfg"), "live_tv_hardware", "") if got is None else got) or ""
