"""A camera live on the Apple TV (apps/app_camera_stream.py, phase 40 B3): the app asks for a direct camera's HLS under
the camera's own key (cameras/stream_keys.py), as the person its credential is; AVPlayer fetches it with no proof. Who
may is the WebRTC offer's question; the key opens one stream, as that person asked again on every fetch, for ten
minutes renewed by asking again; the stream is held while it is fetched. A fake go2rtc, a fictional house."""
from __future__ import annotations

import re

from test_app_auth import sign_in_app
from test_cameras_direct import kitchen_cam, porch_cam, rig  # noqa: F401 -- the direct cameras' rig (a fixture)
from mantel_server.cameras import cameras_direct as D
from mantel_server.cameras import stream_keys as K
from mantel_server.identity.rbac import Grant

PATH = "/api/app/camera/stream"
FRONT, HLS = "camera.mantel_front", "mantel_cam_front_high_hls"


async def _phone(r, username="ann", role="adult", tunnel=False):
    phone, _ = await sign_in_app(r.env.m, username, role, tunnel=tunnel)
    r.env.m.forget_cookies()
    return phone


def _key(url):
    return re.match(r"^/go2rtc/key/([A-Za-z0-9_-]+)/api/stream\.m3u8\?src=([a-z0-9_]+)&mp4$", url).groups()


async def test_a_direct_camera_plays_by_its_own_key_and_nothing_else(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    await r.cams.put(kitchen_cam())
    phone = await _phone(r)
    resp, got = await phone.call("POST", PATH, {"id": FRONT, "quality": "main"})
    assert resp.status == 200, got
    key, src = _key(got["url"])
    assert src == HLS and got["expires_in"] == K.CAMERA_KEY_TTL == 600
    # the camera's main stream as an offer sets it up, and an HLS one read from it (Live TV's recipe)
    assert r.go2rtc.streams[HLS] == "ffmpeg:mantel_cam_front_high#video=copy#audio=aac"
    assert r.go2rtc.streams["mantel_cam_front_high"].startswith("rtspx://")
    assert r.app["go2rtc_streams"].kind_of(HLS) == ("camera", FRONT)
    assert r.env.audit() == [], "watching a camera is not a command"
    # signed out, as AVPlayer fetches it: the key opens that stream's HLS
    m = r.env.m
    master = await m.client.get(got["url"])
    assert master.status == 200
    sid = re.search(r"id=(\w+)", await master.text()).group(1)
    base = f"/go2rtc/key/{key}/"
    assert (await m.client.get(base + f"api/hls/playlist.m3u8?id={sid}")).status == 200
    # ... and nothing else: not the stream it reads, not another camera's, not a still, never without the key
    assert (await m.client.get(base + "api/stream.m3u8?src=mantel_cam_front_high&mp4")).status == 404
    assert (await m.client.get(base + "api/frame.jpeg?src=" + HLS)).status == 404
    _, other = await phone.call("POST", PATH, {"id": "camera.mantel_kitchen", "quality": "low"})
    assert _key(other["url"])[1] == "mantel_cam_kitchen_high_hls"       # no low stream: the nearest it has
    assert (await m.client.get(base + "api/stream.m3u8?src=mantel_cam_kitchen_high_hls&mp4")).status == 404
    assert (await m.client.get(f"/go2rtc/api/stream.m3u8?src={HLS}&mp4")).status in (401, 403)
    assert (await m.client.get("/go2rtc/key/" + "x" * 43 + f"/api/stream.m3u8?src={HLS}&mp4")).status == 404
    # the grid's low stream is a stream (and a key) of its own
    _, low = await phone.call("POST", PATH, {"id": FRONT, "quality": "low"})
    assert _key(low["url"])[1] == "mantel_cam_front_low_hls" and _key(low["url"])[0] != key


async def test_who_may_is_the_offers_question_asked_first(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    phone = await _phone(r)
    for body in ({"id": "light.kitchen"}, {"id": FRONT, "quality": "high"}, {"id": FRONT, "extra": 1}, {"quality": "main"},
                 ["camera.mantel_front"], {"id": "camera.Front"}):
        resp, got = await phone.call("POST", PATH, body)
        assert (resp.status, got["error"]) == (400, "invalid"), body
    # Home Assistant's camera, its video not in Mantel's go2rtc: the app shows its stills
    resp, got = await phone.call("POST", PATH, {"id": "camera.doorbell"})
    assert (resp.status, got["error"]) == (409, "not_direct")
    # a child may not view cameras: refused before anything says whether it is direct, and go2rtc never asked
    kid = await _phone(r, "kid", "child")
    calls = list(r.go2rtc.calls)
    for eid in (FRONT, "camera.doorbell"):
        resp, got = await kid.call("POST", PATH, {"id": eid})
        assert (resp.status, got["error"]) == (403, "forbidden"), eid
    assert r.go2rtc.calls == calls
    # a deny on the entity wins over the role's grant
    r.app["rbac"].add_grant(Grant(effect="deny", actions=("view",), resource_kind="entity", resource=FRONT,
                                  roles={"adult"}))
    assert (await phone.call("POST", PATH, {"id": FRONT}))[0].status == 403
    # the app credential only: no cookie, no proof
    assert (await r.env.m.client.post(PATH, json={"id": FRONT})).status == 401


async def test_under_the_ha_app_there_is_no_camera_stream(rig):  # noqa: F811
    r = await rig(go2rtc=False)
    phone = await _phone(r)
    resp, got = await phone.call("POST", PATH, {"id": FRONT})
    assert (resp.status, got["error"]) == (404, "unavailable")


async def test_go2rtc_unavailable_is_a_503(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    r.go2rtc.fail_patch = True
    phone = await _phone(r)
    resp, got = await phone.call("POST", PATH, {"id": FRONT})
    assert (resp.status, got["error"]) == (503, "unavailable") and HLS not in r.cams.streams


async def test_an_ha_camera_whose_video_is_direct_plays_as_its_own(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    r.cams.set_matches({"front": "camera.doorbell"}, {"camera.doorbell": "front"})
    phone = await _phone(r)
    resp, got = await phone.call("POST", PATH, {"id": "camera.doorbell"})
    assert resp.status == 200 and _key(got["url"])[1] == HLS
    assert r.app["go2rtc_streams"].kind_of(HLS) == ("camera", "camera.doorbell")    # Home Assistant's entity decides


async def test_the_keys_person_is_asked_again_on_every_fetch(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    m = r.env.m
    phone = await _phone(r)
    _, got = await phone.call("POST", PATH, {"id": FRONT})
    assert (await m.client.get(got["url"])).status == 200
    # a grant taken away: the key opens nothing
    r.app["rbac"].add_grant(Grant(effect="deny", actions=("view",), resource_kind="entity", resource=FRONT,
                                  roles={"adult"}))
    assert (await m.client.get(got["url"])).status == 404
    # the app signed out (its session gone): nothing, whatever its grants
    phone2 = await _phone(r, "bo", "owner")
    _, got2 = await phone2.call("POST", PATH, {"id": FRONT})
    assert (await m.client.get(got2["url"])).status == 200
    assert (await phone2.call("POST", "/api/app/sign-out"))[0].status == 200
    assert (await m.client.get(got2["url"])).status == 404


async def test_the_tunnels_camera_rules_follow_the_key(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    m = r.env.m
    phone = await _phone(r, "bo", "adult", tunnel=True)
    resp, got = await phone.call("POST", PATH, {"id": FRONT}, tunnel=True)
    assert resp.status == 200
    assert (await m.client.get(got["url"])).status == 200
    r.app["rbac"].set_override("adult", {"tunnel_cameras": False})     # Cameras from Outside off for Adults
    assert (await m.client.get(got["url"])).status == 404, "made on the tunnel: the tunnel's rules"
    assert (await phone.call("POST", PATH, {"id": FRONT}, tunnel=True))[0].status == 403


async def test_a_cameras_key_lives_ten_minutes_and_asking_again_renews_it(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    m = r.env.m
    t = [5000.0]
    r.app["stream_keys"].clock = lambda: t[0]
    phone = await _phone(r)
    _, got = await phone.call("POST", PATH, {"id": FRONT})
    t[0] += 480                                            # the app asks again at 80%: the same address, renewed
    _, again = await phone.call("POST", PATH, {"id": FRONT})
    assert again["url"] == got["url"]
    t[0] += 590
    assert (await m.client.get(got["url"])).status == 200
    # another person asking for the same camera gets a key of their own
    other = await _phone(r, "bo", "owner")
    _, theirs = await other.call("POST", PATH, {"id": FRONT})
    assert theirs["url"] != got["url"]
    t[0] += 20                                             # nobody renewed it: it runs out
    assert (await m.client.get(got["url"])).status == 404
    assert (await m.client.get(theirs["url"])).status == 200
    _, fresh = await phone.call("POST", PATH, {"id": FRONT})
    assert fresh["url"] != got["url"]
    # Live TV's keys keep their eight hours and their own reuse
    keys = K.StreamKeys(clock=lambda: t[0])
    p = object()
    k = keys.mint(p, "mantel_tv_4_1_hls")
    assert keys.get(k).expires - t[0] == K.KEY_TTL and keys.mint(p, "mantel_tv_4_1_hls") == k
    assert keys.mint(object(), "mantel_tv_4_1_hls") != k


async def test_the_stream_is_held_while_fetched_and_goes_after_the_grace(rig):  # noqa: F811
    r = await rig()
    await r.cams.put(porch_cam())
    m = r.env.m
    clock = [100.0]
    r.cams.monotonic = lambda: clock[0]
    r.cams.cam_hooks = D.DirectHooks(tick=3600.0, stop_grace=0.05, screen_hold=30.0)
    phone = await _phone(r)
    _, got = await phone.call("POST", PATH, {"id": FRONT})
    assert r.cams._held(HLS) == 30.0 and r.cams._held("mantel_cam_front_high") == 30.0   # for the first fetch
    clock[0] += 20
    assert (await m.client.get(got["url"])).status == 200            # a fetch holds both again
    assert r.cams._held(HLS) == 30.0 and r.cams._held("mantel_cam_front_high") == 30.0
    await r.cams._drop_if_idle(HLS)
    await r.cams._drop_if_idle("mantel_cam_front_high")
    assert HLS in r.cams.streams and "mantel_cam_front_high" in r.cams.streams
    await r.cams.reap()
    assert HLS in r.go2rtc.streams, "the tick's reap leaves a held stream alone"
    # nobody fetches: after the hold, the streams go and the key with them
    clock[0] += 31
    await r.cams._drop_if_idle(HLS)
    await r.cams._drop_if_idle("mantel_cam_front_high")
    assert r.cams.streams == {} and HLS not in r.go2rtc.streams
    assert r.app["go2rtc_streams"].kind_of(HLS) is None
    key = _key(got["url"])[0]
    assert r.app["stream_keys"].get(key) is None
    assert (await m.client.get(got["url"])).status == 404
