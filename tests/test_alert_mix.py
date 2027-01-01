"""cameras/alert_grid.py and alert_mix.py: one to four cameras in one picture, and that picture as one unbroken stream."""
import io
import time

import numpy as np
import pytest
from PIL import Image

from mantel_server.cameras import alert_grid as G, alert_mix as M, alert_video as V
from mantel_server.cameras.alert_card import SIZE
from test_alert_video import FONTS, GLYPHS, card

RED, GREEN, BLUE = (200, 30, 30), (30, 160, 40), (40, 60, 200)
CLEAR = [(np.full((n, n), 256, np.uint16), np.zeros((n, n), np.uint16)) for n in (SIZE, SIZE // 2, SIZE // 2)]


def photo(color, size=(640, 360)):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "JPEG")
    return M.photo_frame(out.getvalue())


def scene(*colors, shapes=None, words=CLEAR, sources=None):
    shapes = shapes or [16 / 9] * len(colors)
    photos = [photo(c, (480, 360) if s < 1.5 else (640, 360)) if c else None for c, s in zip(colors, shapes)]
    return M.Scene(tuple(f"camera.{i}{c}" for i, c in enumerate(colors)), tuple(
        M.Shown(src, p, at) for src, p, at in zip(sources or [None] * len(colors), photos, G.places(shapes))), words)


def seen(planes, x, y):
    import av
    f = av.VideoFrame.from_ndarray(planes, format="yuv420p")
    f.colorspace = f.color_range = 1
    return f.to_image().getpixel((x, y))


def near(a, b):
    return all(abs(x - y) < 14 for x, y in zip(a, b))


@pytest.mark.parametrize("n", [1, 2, 3, 4])
@pytest.mark.parametrize("shape", [16 / 9, 4 / 3, 9 / 16])
def test_every_camera_is_whole_in_a_box_of_its_own(n, shape):
    at = G.places([shape] * n)
    assert len(at) == n
    for i, p in enumerate(at):
        (x, y, w, h), (px, py, pw, ph) = p.box, p.picture
        assert 0 <= x and 0 <= y and x + w <= SIZE and y + h <= SIZE
        assert x <= px and y <= py and px + pw <= x + w and py + ph <= y + h
        assert abs(pw / ph - shape) < 0.03, "never cropped or stretched"
        assert not any(v % 2 for v in (x, y, w, px, py, pw)) and not h % 4 and not ph % 4
        for q in at[:i]:
            assert x + w <= q.box[0] or q.box[0] + q.box[2] <= x or y + h <= q.box[1] or q.box[1] + q.box[3] <= y
    assert [p.large for p in at] == {1: [True], 2: [True] * 2, 3: [False, False, True], 4: [False] * 4}[n]


def test_how_long_ago():
    assert [G.ago(s) for s in (0, 4.9, 5, 29, 61)] == ["now", "now", "5 sec ago", "25 sec ago", "1 min ago"]


def test_the_words_leave_each_picture_clear_and_say_live_of_a_live_one():
    FONTS.refresh()
    tiles = [card(look="camera", title=t, kind="person", age=a, live=t == "Porch", shape=16 / 9)
             for t, a in (("Drive", 20), ("Yard", 12), ("Gate", 5), ("Porch", 0))]
    svg = G.svg(tiles, "8:42 PM", FONTS, GLYPHS)
    assert all(w in svg for w in ("Drive", "Person, 20 sec ago", "Person, now", "4 Cameras")) and svg.count("LIVE") == 1
    rest, _ = V.overlay(svg, FONTS.files, FONTS.family)[0]
    for p in G.places([16 / 9] * 4):
        x, y, w, h = p.box
        assert rest[y + h // 2, x + w // 2] == 256 and rest[y + 2, x + 2] == 0, "a clear middle, a round corner"
    assert "Activity, now" in G.svg([{**t, "kind": "other", "age": 0} for t in tiles[:2]], "", FONTS, GLYPHS)


def test_each_camera_is_drawn_in_its_place_and_a_new_one_fades_in():
    canvas = M.Canvas()
    one = canvas.draw(scene(RED))
    assert near(seen(one, 540, 300), RED) and seen(one, 540, 900) == (0, 0, 0)
    two = scene(RED, GREEN, shapes=[16 / 9, 4 / 3])
    first = canvas.draw(two)
    assert not near(seen(first, 540, 800), GREEN)                       # on its way
    for _ in range(M.FADE):
        last = canvas.draw(two)
    assert near(seen(last, 540, 200), RED) and near(seen(last, 540, 800), GREEN)
    assert near(seen(last, 130, 800), (28, 28, 30)), "beside a 4:3 picture"
    assert (canvas.draw(two._replace(words=list(CLEAR))) == last).all(), "other words alone don't fade"
    assert seen(canvas.draw(scene(None)), 540, 300) is not None          # a camera with no photo yet


def film(seconds=2, color=BLUE, sound=True):
    """A camera's stream."""
    import av
    out = io.BytesIO()
    with av.open(out, "w", format="mpegts") as o:
        v = o.add_stream("libx264", rate=10, options={"preset": "ultrafast", "g": "10", "bf": "0"})
        v.width, v.height, v.pix_fmt = 640, 360, "yuv420p"
        a = o.add_stream("aac", rate=V.RATE, layout="stereo") if sound else None
        for n in range(seconds * 10):
            f = av.VideoFrame.from_ndarray(np.full((360, 640, 3), color, np.uint8), format="rgb24")
            o.mux(v.encode(f.reformat(format="yuv420p", dst_colorspace="ITU709")))
            if a is not None:
                t = np.arange(4800) / V.RATE
                s = av.AudioFrame.from_ndarray(np.stack([0.5 * np.sin(2770 * t)] * 2).astype(np.float32), format="fltp", layout="stereo")
                s.sample_rate, s.pts = V.RATE, n * 4800
                o.mux(a.encode(s))
        o.mux(v.encode(None))
        if a is not None:
            o.mux(a.encode(None))
    return out.getvalue()


def until(cond, seconds=8):
    end = time.monotonic() + seconds
    while not cond():
        assert time.monotonic() < end, "never happened"
        time.sleep(0.01)


def test_a_photo_then_the_camera_live_in_one_unbroken_stream(monkeypatch):
    import av
    monkeypatch.setattr(M, "AGAIN_S", 0.01)
    data, asked = film(), []

    def opener(url):
        asked.append(url)
        if len(asked) == 1:
            raise OSError("not yet")                                     # asked again
        return av.open(io.BytesIO(data))
    source = M.Source("camera.x", "http://go2rtc/x", opener)
    mix = None
    try:
        until(lambda: source.frame is not None and source.heard)
        mix = M.Mix(scene(RED))
        assert mix.parts.ready.wait(5)
        until(lambda: mix.parts.made >= 2)
        mix.scene = scene(RED, sources=[source])
        at = mix.parts.made
        until(lambda: mix.parts.made >= at + 4)
        rows = mix.parts.playlist().decode().split("\n")
        assert "#EXT-X-DISCONTINUITY" not in rows and "#EXT-X-ENDLIST" not in rows and "v0.m4s" in rows
        whole = mix.parts.get("init.mp4") + b"".join(part for _, part in mix.parts.live)
        with av.open(io.BytesIO(whole)) as got:
            v = got.streams.video[0]
            assert (v.width, v.height, len(got.streams.audio)) == (SIZE, SIZE, 1)
            frames = list(got.decode(v))
        times = [float(f.pts * f.time_base) for f in frames]
        # (the first frame also covers the sound encoder's run-up, 21 ms)
        assert np.allclose(np.diff(times)[1:], 1 / M.FPS, atol=0.002), "no gap where the live picture begins"
        assert near(frames[0].to_image().getpixel((540, 300)), RED) and near(frames[-1].to_image().getpixel((540, 300)), BLUE)
    finally:
        source.close()
        if mix is not None:
            mix.close()
    mix.thread.join(5)
    source.thread.join(5)
    assert not mix.thread.is_alive() and not source.thread.is_alive() and source.frame is None


def test_a_camera_is_as_loud_as_camera_sound_says():
    import av

    class Camera:
        frame, heard = None, True

        def sound(self, n):
            return np.full((2, n), 0.5, np.float32) * np.where(np.arange(n) % 40 < 20, 1, -1).astype(np.float32)
    level, got = [1.0], []
    mix = M.Mix(scene(RED, sources=[Camera()]), lambda: level[0])
    try:
        for level[0] in (1.0, 0.12, 0.0):                               # turned down while it plays
            at = mix.parts.made
            until(lambda at=at: mix.parts.made >= at + 4)
            whole = mix.parts.get("init.mp4") + mix.parts.live[-1][1]
            with av.open(io.BytesIO(whole)) as part:
                heard = np.concatenate([f.to_ndarray() for f in part.decode(audio=0)], axis=1)[:, 4096:]
            got.append(float(np.sqrt((heard ** 2).mean())))
    finally:
        mix.close()
    mix.thread.join(5)
    assert got[0] > 0.3 and 0.08 < got[1] / got[0] < 0.17 and got[2] < 0.001, got


def test_the_playlist_keeps_the_last_parts_alone():
    p = M.Parts()
    assert p.get("index.m3u8") is None and p.get("init.mp4") is None

    def box(kind, body=b""):
        return (8 + len(body)).to_bytes(4, "big") + kind + body
    p.write(box(b"ftyp") + box(b"moov", b"x")[:8])
    assert not p.init
    p.write(box(b"moov", b"x")[8:])
    for i in range(60):
        whole = box(b"moof", bytes([i])) + box(b"mdat", b"y")
        p.write(whole[:5])                                               # however the encoder hands it over
        p.write(whole[5:])
    rows = p.playlist().decode()
    assert "#EXT-X-MEDIA-SEQUENCE:20\n" in rows and "v19.m4s" not in rows and "v20.m4s" in rows and "v59.m4s" in rows
    assert p.get("v19.m4s") is None and p.get("v59.m4s") == box(b"moof", bytes([59])) + box(b"mdat", b"y")
    assert p.get("0.ts") is None


def test_a_cameras_sound_never_falls_behind():
    s = object.__new__(M.Source)
    import threading
    from collections import deque
    s._sound, s._has, s.lock = deque([np.ones((2, 100), np.float32)]), 100, threading.Lock()
    got = s.sound(60)
    assert got.all() and s._has == 40
    got = s.sound(60)
    assert got[:, :40].all() and not got[:, 40:].any() and not s.heard
