"""A camera shown on paired AirPlay screens for some seconds (cameras/airplay_out/camera.py, 2026-12-31), on the direct
cameras' rig (test_cameras_direct.py) with fake screens (airplay_fakes.py)."""
from __future__ import annotations

import asyncio
import re

from airplay_fakes import FakeScreen
from test_airplay_out_routes import _paired
from test_cameras_direct import porch_cam, rig  # noqa: F401 -- the fixture

FRONT, HLS = "camera.mantel_front", "mantel_cam_front_high_quick_hls"


def _address(screen: FakeScreen) -> str:
    return next(d["inner"]["item"]["Content-Location"] for _, _, d in screen.requests
                if isinstance(d, dict) and "inner" in d and d["inner"]["type"] == "insertPlayQueueItem")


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


async def test_a_camera_kept_ready_is_watched_until_its_time_is_up(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    ready, fake = r.cams.ready, r.go2rtc
    ready.retry = (0.01,)
    r.app["live_tv"].hardware = "vaapi"
    fake.silent = {"vaapi"}                                 # a GPU that gives nothing: the CPU takes over
    ws = await r.socket("owner1", "owner")
    ask = {"type": "hk_tv/camera_ready", "entity_id": FRONT, "minutes": 10}
    assert (await r.ask(ws, 41, ask))["result"] == {"camera": FRONT, "minutes": 10}
    await _until(lambda: getattr(fake, "watching", 0) == 1 and r.cams._held(HLS) > 0)
    assert ready.no_gpu and [("vaapi" in s) for n, s in fake.patched if n == HLS] == [True, False]
    assert "-force_key_frames#raw=expr:gte(t,n_forced*0.5)" in fake.streams[HLS]
    assert r.cams._held("mantel_cam_front_high") > 0, "the camera's own stream is held with it"
    task = ready.kept[FRONT][0]
    # asked again: the same watcher, a new end; 0 ends it
    await r.ask(ws, 42, {**ask, "minutes": 1})
    assert ready.kept[FRONT][0] is task and ready.left(FRONT) <= 60
    await r.ask(ws, 43, {**ask, "minutes": 0})
    await _until(lambda: fake.watching == 0)
    assert not ready.kept and task.done()
    for minutes in (-1, 99999, "5", True):
        assert (await r.ask(ws, 44, {**ask, "minutes": minutes}))["result"]["error"] == "not_found"
    kid = await r.socket("kid1", "child")
    assert "error" in await r.ask(kid, 45, ask) and not ready.kept
    await kid.close()
    await ws.close()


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
