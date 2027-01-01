"""A camera shown on paired AirPlay screens for some seconds (cameras/airplay_out/camera.py, 2026-12-31), on the direct
cameras' rig (test_cameras_direct.py) with fake screens (airplay_fakes.py)."""
from __future__ import annotations

import asyncio
import re

import pytest

from airplay_fakes import FakeScreen
from test_airplay_out_routes import _paired
from mantel_server.pages.feature_pages import PageError
from test_cameras_direct import porch_cam, rig  # noqa: F401 -- the fixture

FRONT, HLS = "camera.mantel_front", "mantel_cam_front_high_quick_hls"


def _address(screen: FakeScreen) -> str:
    return next(d["inner"]["item"]["Content-Location"] for _, _, d in screen.requests
                if isinstance(d, dict) and "inner" in d and d["inner"]["type"] == "insertPlayQueueItem")


def _part() -> tuple[bytes, bytes]:
    """A camera's init file and one second of it, as go2rtc hands them over."""
    from mantel_server.cameras import alert_video as V
    init, parts = V.photo(None, V.words('<svg xmlns="http://www.w3.org/2000/svg"/>', [], ""), None, 1)
    return init, parts[0][1]


async def _until(cond) -> None:
    for _ in range(200):
        if cond():
            return
        await asyncio.sleep(0.01)
    raise AssertionError("never happened")


async def test_one_camera_on_two_screens_at_once_and_it_ends_by_itself(rig, monkeypatch):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    one = await FakeScreen().start()
    two = await FakeScreen(psi="5B1D7C30-0A52-4E0B-9E53-0C2F5C1A7D11").start()
    try:
        sender = r.app["airplay_sender"]
        monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
        ws = await r.socket("owner1", "owner")
        sids = [await _paired(r, ws, one), await _paired(r, ws, two)]
        assert len(set(sids)) == 2 and len(r.app["airplay_screens"].listed()) == 2
        got = (await r.ask(ws, 21, {"type": "hk_tv/camera_on", "entity_id": FRONT, "screens": sids}))["result"]
        assert got["seconds"] == 30 and [s["screen"] for s in got["screens"]] == sids
        assert all("error" not in s and s["took"] >= 0 for s in got["screens"]), got
        # both were handed one stream's address, under the camera's key, and it opens signed out
        assert _address(one) == _address(two)
        m = re.fullmatch(r"https://house\.example(/go2rtc/key/[A-Za-z0-9_-]+/api/stream\.m3u8\?src=" + HLS + "&mp4)",
                         _address(one))
        assert m, _address(one)
        r.env.m.forget_cookies()
        assert (await r.env.m.client.get(m.group(1))).status == 200
        rows = [row for row in r.app["audit"].rows() if row["action"] == "camera.airplay.play"]
        assert len(rows) == 1 and "/key/" not in str(dict(rows[0]))
        # not Live TV: the Home app's TVs stay off, and either screen is stopped by itself
        assert [sender.playing(s) for s in sids] == [None, None] and set(sender.shows) == set(sids)
        await r.env.login("owner1", "owner")
        await r.ask(ws, 22, {"type": "hk_tv/play_off", "screen": sids[0]})
        assert set(sender.shows) == {sids[1]}
        # its time is up: the screen is told to leave
        show = sender.shows[sids[1]][0]
        assert 0 < sender._limits[sids[1]].when() - asyncio.get_running_loop().time() <= 30
        sender._too_long(sids[1], show)
        await _until(lambda: not sender.shows)
        assert any(w.startswith("TEARDOWN") for w, _, _ in two.requests) and not sender._limits
        await ws.close()
    finally:
        await one.close()
        await two.close()


async def test_the_quick_stream_is_the_cameras_only_while_shown(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    r.app["live_tv"].hardware = "vaapi"
    assert await r.cams.hls_stream(FRONT, "high", quick=True) == HLS
    src = r.go2rtc.streams[HLS]
    assert src.startswith("ffmpeg:mantel_cam_front_high#video=h264#hardware=vaapi#width=1280")
    assert "#raw=-force_key_frames#raw=expr:gte(t,n_forced*0.5)" in src
    assert r.cams._held(HLS) > 0 and r.cams._held("mantel_cam_front_high") > 0      # held with the stream it reads
    # nobody fetches it: both go, and the camera is let go
    r.cams.holds.clear()
    for name in (HLS, "mantel_cam_front_high"):
        r.cams._schedule_stop(name, 0)
    await _until(lambda: not r.go2rtc.streams)


async def test_go2rtcs_streams_are_changed_one_at_a_time(rig):  # noqa: F811
    r = await rig()
    now, most, patch = 0, 0, r.cams.go2rtc.session().patch

    def slow(*a, **k):
        from contextlib import asynccontextmanager

        @asynccontextmanager
        async def ctx():
            nonlocal now, most
            now += 1
            most = max(most, now)
            try:
                async with patch(*a, **k) as got:
                    await asyncio.sleep(0.005)
                    yield got
            finally:
                now -= 1
        return ctx()

    class Session:
        def __init__(self): self.patch = slow
    r.cams.go2rtc.session = r.app["live_tv"].go2rtc.session = Session
    await asyncio.gather(*(g.put_stream(f"mantel_x{i}", "ffmpeg:x") for i in range(4)
                           for g in (r.cams.go2rtc, r.app["live_tv"].go2rtc)))
    assert most == 1


async def test_a_notification_shows_its_camera_on_the_free_screens(rig, monkeypatch):  # noqa: F811
    from hk_core.house import State
    from mantel_server.features import airplay_alerts as AA
    from mantel_server.identity import authz
    assert authz.NOTIFY_ACTOR == AA.ACTOR
    r = await rig()
    await r.cams.put(porch_cam())
    one = await FakeScreen().start()
    two = await FakeScreen(psi="5B1D7C30-0A52-4E0B-9E53-0C2F5C1A7D11").start()
    try:
        sender, alerts, n = r.app["airplay_sender"], r.app["airplay_alerts"], r.app["features"].notifier
        monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
        ws = await r.socket("owner1", "owner")
        sids = [await _paired(r, ws, one), await _paired(r, ws, two)]
        assert r.app["authz"].may_view(alerts.principal(), FRONT) is False           # nothing names it yet
        sensor = "binary_sensor.porch_person"
        item = {"id": "a1", "entity": sensor, "when": "on", "only": "always", "cooldown": 300, "snap": True,
                "camera": FRONT, "tap": "camera", "airplay": sids}
        n.configure({"options": {}, "items": [item]})
        # music plays on the second screen's speaker: only the first shows it
        monkeypatch.setattr(alerts, "why_not", lambda sid, emergency=False: "music is playing" if sid == sids[1] else
                            AA.AirplayAlerts.why_not(alerts, sid))
        n.deliver(item, State(sensor, "on", {}), sensor)
        await _until(lambda: alerts.shown)
        assert set(sender.shows) == {sids[0]} and alerts.shown[0]["left"] == {sids[1]: "music is playing"}
        # the words are on a stream of its own, made from the camera's
        await _until(lambda: any(n.endswith("_quick_hls") for n in r.go2rtc.streams))
        made = next(n for n in r.go2rtc.streams if n.endswith("_quick_hls"))
        assert alerts.shown[0]["look"] == "camera" and r.cams.hls_from[made] in r.go2rtc.streams
        assert "base64" in str(r.go2rtc.streams[made]) and " " not in str(r.go2rtc.streams[made])
        # its key opens that camera's stream, signed out, and the actor may view nothing else
        r.env.m.forget_cookies()
        path = _address(one).removeprefix("https://house.example")
        get = r.env.m.client.get
        first = await (await get(path)).text()
        assert "photo.mp4" in first and "p1.m4s" in first and "DISCONTINUITY" not in first       # a photo at once
        assert (await get(path.replace("index.m3u8", "p0.m4s"))).status == 200
        assert (await get(path.replace("index.m3u8", "live.mp4"))).status == 404
        # the camera's first picture is in: the same address goes on into it
        r.go2rtc.hls_media = _part()
        stream = next(f for _, f in alerts.films.values())
        await _until(lambda: stream.live)
        then = await (await get(path)).text()
        assert then.startswith(first.split("#EXTINF")[0]) and then.index("p1.m4s") < then.index("DISCONTINUITY") < then.index("v0.m4s")
        assert await (await get(path.replace("index.m3u8", "v0.m4s"))).read() == r.go2rtc.hls_media[1]
        may = r.app["authz"].may_view
        assert may(alerts.principal(), FRONT) is True and may(alerts.principal(), "camera.doorbell") is False
        row = [row for row in r.app["audit"].rows() if row["action"] == "camera.airplay.play"][-1]
        assert AA.ACTOR in str(dict(row))
        # again while it shows: left alone, not started over
        show = sender.shows[sids[0]][0]
        n.deliver(item, State(sensor, "on", {}), sensor)
        await _until(lambda: len(alerts.shown) == 2)
        assert sender.shows[sids[0]][0] is show and alerts.shown[1]["left"][sids[0]] == "already showing something"
        # no notification names a screen any more: its key opens nothing
        n.configure({"options": {}, "items": [{**item, "airplay": []}]})
        assert (await r.env.m.client.get(path)).status == 404
        await ws.close()
    finally:
        await sender.close()
        await one.close()
        await two.close()


async def test_a_test_is_for_these_screens_alone_and_the_camera_is_let_go_after(rig, monkeypatch):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    den = await FakeScreen().start()
    try:
        sender, alerts, n = r.app["airplay_sender"], r.app["airplay_alerts"], r.app["features"].notifier
        monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
        ws = await r.socket("owner1", "owner")
        sid = await _paired(r, ws, den)
        sensor = "binary_sensor.porch_person"
        item = {"id": "a1", "entity": sensor, "when": "on", "only": "always", "cooldown": 300, "snap": True, "camera": FRONT,
                "airplay": [sid]}
        n.configure({"options": {}, "items": [item]})
        monkeypatch.setattr(n, "send", lambda *a, **k: pytest.fail("a test for a screen went everywhere"))
        pages = r.app["features"].pages
        r.go2rtc.hls_media = _part()
        got = await pages.notify_test({"item": "a1", "screens": [sid]})
        assert [s["screen"] for s in got["screens"]] == [sid] and "took" in got["screens"][0] and not got["left"]
        await _until(lambda: r.go2rtc.hls_taken)
        # the screen goes back: the camera is not read any more
        await sender.shows[sid][0].stop()
        await _until(lambda: not alerts.pulls)
        # Do Not Disturb holds for a test too, and says so; a screen it isn't paired with, and no screens at all
        monkeypatch.setattr(AA_NA(), "dnd_on", lambda *a: True)
        got = await pages.notify_test({"item": "a1", "screens": [sid]})
        assert got == {"screens": [], "left": {sid: "Do Not Disturb is on"}} and not sender.shows
        monkeypatch.setattr(AA_NA(), "dnd_on", lambda *a: False)
        gone = "s" + "0" * 12
        assert (await pages.notify_test({"item": "a1", "screens": [gone]}))["left"] == {gone: "no longer paired"}
        for bad in ([], ["den"], "den"):
            with pytest.raises(PageError):
                await pages.notify_test({"item": "a1", "screens": bad})
        await ws.close()
    finally:
        await sender.close()
        await den.close()


async def test_a_notification_with_no_camera_is_a_film_of_its_own(rig, monkeypatch):  # noqa: F811
    from hk_core.house import State
    r = await rig()
    den = await FakeScreen().start()
    try:
        sender, alerts, n = r.app["airplay_sender"], r.app["airplay_alerts"], r.app["features"].notifier
        monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
        ws = await r.socket("owner1", "owner")
        sid = await _paired(r, ws, den)
        leak = {"id": "a1", "entity": "binary_sensor.sink_leak", "when": "on", "only": "always", "cooldown": 0,
                "title": "Mail", "message": "Delivered", "airplay": [sid]}
        n.configure({"options": {}, "items": [leak]})
        n.deliver(leak, State("binary_sensor.sink_leak", "on", {}), "binary_sensor.sink_leak")
        await _until(lambda: alerts.shown)
        assert alerts.shown[0]["look"] == "black" and "took" in alerts.shown[0]["screens"][0]
        # fetched signed out by its key, and by nothing else
        r.env.m.forget_cookies()
        path, get = _address(den).removeprefix("https://house.example"), r.env.m.client.get
        got = await get(path)
        assert got.status == 200 and "0.ts" in await got.text()
        assert (await (await get(path.replace("index.m3u8", "0.ts"))).read())[:1] == b"G"
        key = path.split("/")[3]
        assert (await get(path.replace(key, "x" * 43))).status == 404 == (await get(path.replace("index.m3u8", "99.ts"))).status
        # a screen in use is left alone, except by an emergency
        show = sender.shows[sid][0]
        assert alerts.why_not(sid) == "already showing something" and alerts.why_not(sid, emergency=True) is None
        monkeypatch.setattr(AA_NA(), "emergency", lambda house, payload: True)
        n.deliver(leak, State("binary_sensor.sink_leak", "on", {}), "binary_sensor.sink_leak")
        await _until(lambda: len(alerts.shown) == 2)
        assert alerts.shown[1]["look"] == "red" and sender.shows[sid][0] is not show and show.ended.is_set()
        # its time is up: its key opens nothing
        alerts.films[key] = (0.0, alerts.films[key][1])
        assert (await get(path)).status == 404
        await ws.close()
    finally:
        await sender.close()
        await den.close()


def AA_NA():
    from hk_core.notifications import airplay
    return airplay


async def test_a_screens_own_speaker_says_whether_music_plays(rig, monkeypatch):  # noqa: F811
    from hk_core.house import State
    r = await rig()
    alerts, sender = r.app["airplay_alerts"], r.app["airplay_sender"]
    monkeypatch.setattr(sender.screens, "get", lambda sid: {"id": sid, "name": "Den HomeView"} if sid == "s1" else None)
    monkeypatch.setattr(r.app["live_tv_buttons"], "speakers", lambda: {"media_player.den": "Den HomeView"})
    states = {}
    monkeypatch.setattr(alerts.host, "house", type("H", (), {"state": staticmethod(states.get)})())
    assert alerts.why_not("s1") is None and alerts.why_not("s2") == "no longer paired"
    for state, why in (("playing", "music is playing"), ("paused", "music is playing"), ("idle", None)):
        states["media_player.den"] = State("media_player.den", state, {})
        assert alerts.why_not("s1") == why


async def test_who_may_and_what_is_refused(rig, monkeypatch):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    screen = await FakeScreen().start()
    try:
        sender = r.app["airplay_sender"]
        monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
        ws = await r.socket("owner1", "owner")
        sid = await _paired(r, ws, screen)
        ask = {"type": "hk_tv/camera_on", "entity_id": FRONT, "screens": [sid]}
        for user, role in (("adult1", "adult"), ("kid1", "child")):
            other = await r.socket(user, role)
            assert "error" in await r.ask(other, 31, ask), role
            await other.close()
        for change in ({"entity_id": "camera.doorbell"}, {"screens": []}, {"screens": ["nope"]}, {"screens": [sid, sid]},
                       {"seconds": "9"}):
            got = (await r.ask(ws, 32, {**ask, **change}))["result"]
            assert got["error"] == "not_found", change
        # Live TV there is left alone
        monkeypatch.setattr(sender, "playing", lambda s: {"channel": "4.1"})
        got = (await r.ask(ws, 33, ask))["result"]
        assert got["screens"][0]["error"] == "busy"
        assert not sender.shows and "camera.airplay.play" not in [row["action"] for row in r.app["audit"].rows()]
        await ws.close()
    finally:
        await screen.close()
