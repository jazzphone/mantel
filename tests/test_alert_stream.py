"""cameras/alert_stream.py: a photo, then the camera live, as one HLS playlist."""
import io

from PIL import Image

from mantel_server.cameras import alert_stream as S, alert_video as V
from test_alert_video import draw


def film(seconds=4, size=(800, 600)):
    out = io.BytesIO()
    Image.new("RGB", size, (200, 30, 30)).save(out, "JPEG")
    return V.photo(out.getvalue(), V.words(*draw(look="camera", shape=size[0] / size[1])), size[0] / size[1], seconds)


def rows(stream):
    return [r for r in stream.playlist().decode().split("\n") if r and not r.startswith("#EXTINF")]


def test_the_photo_stands_where_the_live_picture_will():
    import av
    init, parts = film(2)
    assert [s for s, _ in parts] == [1.0, 1.0]
    with av.open(io.BytesIO(init + parts[0][1])) as got:
        v = next(got.decode(video=0))
        im = v.to_image()
    assert im.size == (1080, 1080) and v.colorspace == 1
    assert abs(im.getpixel((540, 400))[0] - 200) < 14 and im.getpixel((1060, 1060)) == (0, 0, 0)


def test_how_long_a_part_is():
    init, parts = film(2)
    scales = S.timescales(init)
    assert len(scales) == 1                                             # the picture's track, not the sound's
    assert [round(S.length(scales, p), 3) for _, p in parts] == [1.0, 1.0]
    assert S.length(scales, b"") == 0 == S.length(scales, parts[0][1][:7]) and S.timescales(b"") == {}


def test_photos_are_listed_as_time_goes_and_end_where_the_camera_starts():
    now = [100.0]
    st = S.AlertStream((b"init", [(1.0, b"%d" % i) for i in range(6)]), "camera.x", clock=lambda: now[0])
    assert rows(st)[-2:] == ["p0.m4s", "p1.m4s"] and "#EXT-X-ENDLIST" not in rows(st)
    now[0] += 2.5
    assert rows(st)[-1] == "p3.m4s"
    st.add(b"live", 1.4, b"a")
    now[0] += 60
    st.add(b"live", 0.5, b"b")
    got = rows(st)                                                      # what was listed stays as it was
    assert got[-5:] == ["p3.m4s", "#EXT-X-DISCONTINUITY", '#EXT-X-MAP:URI="live.mp4"', "v0.m4s", "v1.m4s"]
    assert (st.get("live.mp4"), st.get("v1.m4s"), st.get("v2.m4s"), st.get("p0.m4s")) == (b"live", b"b", None, b"0")


def test_a_camera_that_never_answers_keeps_its_photo():
    now = [0.0]
    st = S.AlertStream((b"init", [(1.0, b"x")] * 5), "camera.x", clock=lambda: now[0])
    rows(st)
    now[0] = 99.0
    assert rows(st)[-1] == "p4.m4s" and st.get("live.mp4") is None


async def test_a_stream_that_will_not_start_is_asked_again(monkeypatch):
    monkeypatch.setattr(S, "PULL_S", 0)
    init, parts = film(1)
    asked, held = [], []

    class Go2rtc:
        async def hls(self, tail):
            asked.append(tail)
            if tail.startswith("stream"):
                return b"hls/playlist.m3u8?id=abc" if len(asked) > 2 else None
            if tail.startswith("hls/init"):
                return init if asked.count(tail) > 1 else None          # no whole picture yet
            return parts[0][1]
    st = S.AlertStream((init, parts), "camera.x")
    await st.pull(Go2rtc(), "cam", lambda: len(st.live) < 2, held.append)
    assert [s for s, _ in st.live] == [1.0, 1.0] and st.live_init == init and "cam" in held
