"""Phase 4 on Mantel (mantel_server/features/): hk_core's features running in Mantel Server with
Mantel's House, against a full app on a temp database, a FICTIONAL house and fakes only. House
commands are off in every test here except where a FakeCommander stands in for Home Assistant
(it checks frames and tickets as HaCommander does and sends nothing anywhere)."""
import asyncio
import json
from datetime import datetime, timedelta, timezone

import pytest
from aiohttp import WSMsgType
from aiohttp.test_utils import TestClient, TestServer

import gateway_fakes as GF
from conftest import Mantel
from mantel_server import features as F
from mantel_server.connectors import Hooks
from mantel_server.house import HouseCommandRefused, HouseCommandsDisabled
from mantel_server.settings_store import Actor

KIOSK = "0123456789abcdef0123456789abcdef"
KP = {"screen": "light.hall_kiosk_screen", "active": "switch.hall_kiosk_screensaver_active",
      "armed": "switch.hall_kiosk_screensaver", "mode": "select.hall_kiosk_screensaver_mode",
      "app": "sensor.hall_kiosk_foreground_app", "touched": "sensor.hall_kiosk_last_interaction",
      "front": "button.hall_kiosk_bring_to_front"}
MOTION, DOOR, VACUUM = "binary_sensor.hall_motion", "binary_sensor.front_door", "vacuum.robot"
AREAS = GF.HOUSE_AREAS + [{"area_id": "hall", "name": "Hall"}]
DEVICES = [{"id": KIOSK, "area_id": "hall", "name": "Hall Kiosk"}]
ENTITIES = GF.HOUSE_ENTITIES + [{"entity_id": e, "device_id": KIOSK, "platform": "kiosk_satellite"} for e in KP.values()] + [
    {"entity_id": MOTION, "area_id": "hall"}, {"entity_id": DOOR, "area_id": "porch"},
    {"entity_id": VACUUM, "area_id": "kitchen", "options": {"vacuum": {"area_mapping": {"kitchen": ["16"]}}}}]
STATES = {
    KP["screen"]: {"s": "on", "a": {"brightness": 174}, "lc": 1.0},
    KP["active"]: {"s": "off", "a": {}, "lc": 1.0}, KP["armed"]: {"s": "off", "a": {}, "lc": 1.0},
    KP["mode"]: {"s": "Black", "a": {}, "lc": 1.0}, KP["app"]: {"s": "me.jxl.kiosk_satellite", "a": {}, "lc": 1.0},
    KP["touched"]: {"s": "2026-01-01T00:00:00+00:00", "a": {}, "lc": 1.0}, KP["front"]: {"s": "unknown", "a": {}, "lc": 1.0},
    MOTION: {"s": "off", "a": {"device_class": "motion", "friendly_name": "Hall Motion"}, "lc": 1.0},
    DOOR: {"s": "off", "a": {"device_class": "door", "friendly_name": "Front Door"}, "lc": 1.0},
    VACUUM: {"s": "docked", "a": {"supported_features": 16384}, "lc": 1.0},
    "zone.home": {"s": "1", "a": {}, "lc": 1.0}, "sun.sun": {"s": "below_horizon", "a": {}, "lc": 1.0},
}
TABLET = {"name": "Hall", "screen": "dashboard-hall", "room": "hall", "user": "", "app": "kiosk_satellite",
          "device": KIOSK, "black_screen": "hk", "uid": "hall",
          "sleep": {"decided_by": "automation", "presence": [MOTION], "linger": 0}}
ENTRY = "e2e0entry0id"
UID = {k: f"{ENTRY}_hall_{k}" for k in ("black_screen", "photo_screensaver", "screen_in_use", "sleep_screen")}
DOOR_ITEM = {"id": "n_door", "entity": DOOR, "when": "on", "title": "", "message": ""}


class FakeProxy:
    def __init__(self, prefs):
        self.prefs, self.asked = prefs, []

    async def request(self, msg, **kw):
        self.asked.append(msg)
        return self.prefs

    async def close(self):
        pass


def own(app, *units):
    """The fixture's starting ownership (linked_owners.py): these units Mantel's. Not a move under test,
    so no audit row (the moves themselves are tested in test_linked_owners.py)."""
    owners = app["linked_owners"]
    audit, owners.audit = owners.audit, None
    try:
        for u in units:
            owners.set(u, "mantel", by="test")
    finally:
        owners.audit = audit


async def build(tmp_path, monkeypatch, *, commands=False, settings=None, tablet=None, hooks=None, popups=(),
                owned=("hall",)):
    app, store, now, fake = await GF.make(tmp_path, monkeypatch, commands=commands)
    hub = app["hub"]
    hub.registry.load(AREAS, DEVICES, ENTITIES)
    hub.store.apply_event({"a": {k: dict(v) for k, v in STATES.items()}})
    st = app["settings"].store
    docs = [("board", "dashboard-hall", {}), ("tablet", "hall", dict(tablet or TABLET)),
            ("house", "popups", {"items": [{"hash": h, "name": h.title()} for h in popups]})]
    if settings is not None:
        docs.append(("house", F.FEATURES_DOC, F.check_settings(settings)))
    st.write(docs, actor=Actor(label="test"))
    own(app, *owned)
    h = {"may_read": app["authz"].may_read, "tick": 3600.0, **(hooks or {})}
    host = F.register(app, hub, h)
    return app, store, now, fake, host


@pytest.fixture
async def make_env(tmp_path, monkeypatch):
    envs = []

    async def make(**kw):
        app, store, now, fake, host = await build(tmp_path, monkeypatch, **kw)
        client = TestClient(TestServer(app))
        await client.start_server()
        origin = str(client.make_url("")).rstrip("/")
        client.session.headers["Origin"] = origin
        env = GF.Env(Mantel(app, client, store, now, origin), fake)
        env.host = host
        envs.append((client, store))
        return env
    yield make
    for client, store in envs:
        await client.close()
        store.db.close()


async def until(test, timeout=3.0):
    t0 = asyncio.get_running_loop().time()
    while not test():
        if asyncio.get_running_loop().time() - t0 > timeout:
            return False
        await asyncio.sleep(0.02)
    return True


def change(app, eid, state, **attrs):
    hub = app["hub"]
    touched = hub.store.apply_event({"c": {eid: {"+": {"s": state, "lc": 2.0, **({"a": attrs} if attrs else {})}}}})
    hub.ha.on_change(touched)            # what HaClient calls: chained to the features


async def events(env, ws):
    """Subscribe to the screens' feed; -> the frames it replays at once (every screen as it is, on or off)."""
    await ws.send_json({"type": "read_subscribe", "id": 7, "msg": {"type": "hk_frontend/events/subscribe"}})
    replayed, answered = [], False
    while not answered:
        got = await GF.recv(ws)
        if got.get("type") == "read_event" and got.get("id") == 7:
            replayed.append(got["event"])
            continue
        assert got == {"type": "read_result", "id": 7, "result": None}, got
        answered = True
    # (the replay may follow the answer: what comes in the next moment is part of it)
    while True:
        try:
            got = await GF.recv(ws, 0.3)
        except Exception:
            break
        assert got.get("type") == "read_event" and got["event"].get("type") == "screen", got
        replayed.append(got["event"])
    return replayed


async def next_event(ws, timeout=3):
    while True:
        m = await GF.recv(ws, timeout)
        if m.get("type") == "read_event" and m.get("id") == 7:
            return m["event"]


class Linked:
    def __init__(self, env):
        self.env = env
        _acct, self.token = env.app["service_accounts"].create("home-assistant", ["linked"])

    async def connect(self):
        self.ws = await self.env.m.client.ws_connect("/linked/ws", headers={"Authorization": f"Bearer {self.token}"})
        return await self.ws.receive_json(timeout=5)

    async def call(self, mid, **body):
        await self.ws.send_json({"id": mid, **body})
        frames = []
        while True:
            m = await self.ws.receive(timeout=5)
            assert m.type == WSMsgType.TEXT
            f = json.loads(m.data)
            if f.get("type") == "result" and f.get("id") == mid:
                return f, frames
            frames.append(f)


async def linked_ws(env):
    # linked.py refuses any request with an Origin header: a client session without the browser one
    lk = Linked(env)
    env.m.client.session.headers.pop("Origin", None)
    hello = await lk.connect()
    env.m.client.session.headers["Origin"] = env.m.origin
    return lk, hello


# ----------------------------------------------------------------------------------- off by default
async def test_every_piece_is_off_until_the_settings_turn_it_on(make_env):
    env = await make_env()
    host = env.host
    assert host.status()["pieces"] == {p: False for p in F.PIECES}
    handler = env.app["linked"].handler
    assert type(handler).__name__ == "LinkedHandler" and handler.features is env.host.linked, \
        "linked mode's hook point is wired (notify and the house-level entities wrap FeatureLinked)"
    change(env.app, DOOR, "on")
    assert not host.notifier.sent and not host.engines and host.acting_entities() == set()
    with pytest.raises(Exception) as e:
        await host.linked.call_service("show_popup", {"popup": "x"}, [], None)
    assert getattr(e.value, "code", None) == "not_set_up"
    assert env.audit() == [] and env.fake is None


def test_the_settings_are_checked():
    assert F.check_settings(None) == F.DEFAULTS
    for bad in ({"radio": {}}, {"music": {"enabled": "yes"}}, {"sleep": {"enabled": "yes"}}, {"linked": {"entry_id": "a b"}},
                {"linked": {"backlights": {"hall": "switch.x"}}}, {"live_tv": {"guide_url": "file:///etc/passwd"}},
                {"notifications": {"items": [{"entity": DOOR}]}}, {"energy": {"options": []}}, {"sleep": {"x": 1}}):
        with pytest.raises(ValueError):
            F.check_settings(bad)
    got = F.check_settings({"live_tv": {"enabled": True, "tuner": "192.0.2.5", "channels": ["4.1"]}})
    assert got["live_tv"]["tuner"] == "192.0.2.5" and got["sleep"] == {"enabled": False}


async def test_feature_settings_rest_is_owner_only(make_env):
    env = await make_env()
    await env.login("adult1", "adult")
    r = await env.m.client.put("/api/features/settings", json={"sleep": {"enabled": True}}, headers=env.m.headers())
    assert r.status == 403
    assert (await env.m.get("/api/features/status")).status == 403
    await env.login("owner1", "owner")
    r = await env.m.client.put("/api/features/settings", json={"sleep": {"enabled": "on"}}, headers=env.m.headers())
    assert r.status == 400 and (await r.json())["error"]["code"] == "invalid"
    r = await env.m.client.put("/api/features/settings", json={"notifications": {"enabled": True, "items": [DOOR_ITEM]}},
                               headers=env.m.headers())
    assert r.status == 200 and env.host.on("notifications") and env.host.notifier.cache.keys() == {DOOR}
    hist = env.app["settings"].store.history("house", F.FEATURES_DOC)
    assert hist[0]["actor"] is not None, "the change is versioned with who made it"
    status = await (await env.m.get("/api/features/status")).json()
    assert status["commands_enabled"] is False and status["pieces"]["notifications"] is True


# ------------------------------------------------------------------------------------- notifications
async def test_a_state_change_sets_off_a_notification_on_every_screen(make_env):
    env = await make_env(settings={"notifications": {"enabled": True, "items": [DOOR_ITEM], "options": {"wake": True}},
                                   "sleep": {"enabled": True}},
                         tablet={**TABLET, "sleep": {**TABLET["sleep"], "decided_by": "shadow"}})
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await events(env, ws)
    change(env.app, DOOR, "on")
    ev = await next_event(ws)
    assert ev["type"] == "notification" and ev["item"] == "n_door" and ev["entity"] == DOOR
    assert ev["title"] == "Front Door" and ev["kind"] == "door" and ev["snap"] is None
    assert ev["mute"] == f"n_door:{DOOR}"
    sent = env.host.notifier.sent[-1]
    assert sent["screens"] == 1 and sent["woke"] == ["hall"], "Wakes the Screen: the hall's Sleep Screen engine"
    assert env.host.engines["hall"].facts_now.get("notice") == "Front Door"
    change(env.app, DOOR, "off")
    change(env.app, MOTION, "on")                            # not watched: nothing
    with pytest.raises(asyncio.TimeoutError):
        await next_event(ws, timeout=0.3)
    # Mute 1 Hour, kept in the settings store
    await ws.send_json({"type": "notify_mute", "id": 3, "key": f"n_door:{DOOR}"})
    got = await GF.recv(ws)
    assert got["type"] == "notify_mute_result" and got["result"]["until"] > 0
    assert f"n_door:{DOOR}" in env.app["settings"].store.body("house", F.MUTES_DOC)["mutes"]
    change(env.app, DOOR, "on")
    with pytest.raises(asyncio.TimeoutError):
        await next_event(ws, timeout=0.3)
    assert env.audit(kind="command") == [], "notifications call nothing in the house"
    assert [r["action"] for r in env.audit(kind="config")] == ["notify.mute"], "the mute is audited, as a setting"
    await ws.close()


async def test_only_a_person_who_may_control_notifications_mutes_one_and_the_audit_row_comes_first(make_env):
    """SRV-9 (third audit pass): any signed-in person, a Guest included, muted a notification category (smoke, say)
    for the whole house for 24 hours, with no audit row. A mute is house-wide: it needs control of the Notifications
    feature (an Adult, Owner or Admin by default; the sheet's Mute stays an Adult's), and no row, no change."""
    env = await make_env(settings={"notifications": {"enabled": True, "items": [DOOR_ITEM], "options": {}}})
    key = f"n_door:{DOOR}"
    await env.login("adult1", "adult")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "notify_mute", "id": 9, "key": key, "seconds": 3600})
    assert (await GF.recv(ws))["result"]["until"] > 0, "an Adult mutes, as the notification sheet offers"
    await ws.close()
    env.host.notifier.mutes.clear()
    assert len(env.audit(kind="config")) == 1
    for who, role in (("guest1", "guest"), ("kid1", "child")):
        await env.login(who, role)
        ws = await env.socket(expect_caps=False)
        await ws.send_json({"type": "notify_mute", "id": 1, "key": key, "seconds": 86400})
        got = await GF.recv(ws)
        assert got["error"] == {"code": "forbidden"}, role
        await ws.close()
    assert not env.host.notifier.mutes and len(env.audit(kind="config")) == 1, "the Adult's row only"
    await env.login("admin1", "admin")
    ws = await env.socket(expect_caps=False)
    broken = env.app["audit"].config_event
    env.app["audit"].config_event = lambda event: (_ for _ in ()).throw(RuntimeError("disk full"))
    await ws.send_json({"type": "notify_mute", "id": 2, "key": key, "seconds": 86400})
    assert (await GF.recv(ws))["error"] == {"code": "audit_unavailable"}
    assert not env.host.notifier.mutes, "no row, no change"
    env.app["audit"].config_event = broken
    await ws.send_json({"type": "notify_mute", "id": 3, "key": key, "seconds": 86400})
    assert (await GF.recv(ws))["result"]["until"] > 0
    row = env.audit(kind="config")[-1]
    assert row["action"] == "notify.mute" and json.loads(row["target"]) == {"key": key, "seconds": 86400}
    await ws.close()


async def test_a_frame_for_some_people_reaches_only_them():
    feed = F.Feed()

    class P:
        def __init__(self, uid):
            self.user = type("U", (), {"id": uid, "ha_user_id": "ha-" + uid, "username": uid})()
    got = {"a": [], "b": []}
    feed.subscribe(P("a"), got["a"].append)
    feed.subscribe(P("b"), got["b"].append)
    assert feed.send({"type": "popup", "popup": "x", "users": ["ha-b"]}) == 1
    assert got == {"a": [], "b": [{"type": "popup", "popup": "x", "users": ["ha-b"]}]}
    assert feed.send({"type": "popup", "popup": "y", "users": []}) == 2


# ------------------------------------------------------------------------------------------ linked
async def test_a_touch_on_the_screensavers_own_controls_is_not_the_screen_in_use(make_env):
    """2026-11-02, the owner: "when touching the buttons on the Music Slide... skip, browse, speaker... it kills the
    screensaver and goes back to the dashboard". A touch on the screensaver's own controls (saver: true) keeps the sleep
    away and nothing more, as Home Assistant's integration has it: never the screen in use, which takes the screensaver
    down."""
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}})
    lk, _ = await linked_ws(env)
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "screen_report", "id": 1, "tablet": "hall", "touch": True, "saver": True})
    assert (await GF.recv(ws))["result"] == {"changed": False}
    with pytest.raises(asyncio.TimeoutError):
        while True:
            f = await lk.ws.receive_json(timeout=1.5)
            assert f.get("unique_id") != UID["screen_in_use"], f
    # ...a touch of the screen itself is
    await ws.send_json({"type": "screen_report", "id": 2, "tablet": "hall", "touch": True})
    assert (await GF.recv(ws))["result"] == {"changed": False}
    while True:
        f = await lk.ws.receive_json(timeout=3)
        if f.get("unique_id") == UID["screen_in_use"]:
            assert f["state"] == "on"
            break


async def test_linked_publishes_the_tablets_entities_and_keeps_the_handshake(make_env):
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}}, popups=("doorbell",))
    lk, hello = await linked_ws(env)
    ents = {e["unique_id"]: e for e in hello["entities"]}
    assert set(ents) == set(UID.values())
    black = ents[UID["black_screen"]]
    assert (black["entity_id"], black["platform"], black["translation_key"]) == \
        ("switch.hall_black_screen", "switch", "black_screen")
    assert black["device"] == {"identifier": f"{ENTRY}_hall", "name": "Hall", "manufacturer": "HK Frontend",
                               "model": "Wall Tablet"}
    assert ents[UID["sleep_screen"]]["state"] == "automation"
    assert ents[UID["screen_in_use"]]["platform"] == "binary_sensor"
    target = [{"entity_id": "switch.hall_black_screen", "unique_id": UID["black_screen"]}]
    res, before = await lk.call(1, type="call_service", service="set_black_screen",
                                data={"black": True, "brightness": 174}, targets=target)
    assert res["success"] and res["result"] == {"switch.hall_black_screen": {"on": True}}
    assert [f["type"] for f in before] == ["state"], "the state is pushed BEFORE the result"
    assert before[0]["state"] == "on" and before[0]["attributes"]["confirmed"] is False
    assert before[0]["attributes"]["brightness"] == 174 and before[0]["attributes"]["black_screen"] == "hk"
    # the page reports black (Mantel's screen_report): confirmed
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "screen_report", "id": 2, "tablet": "hall", "black": True})
    assert (await GF.recv(ws))["result"] == {"changed": True}
    f = await lk.ws.receive_json(timeout=3)
    assert f["type"] == "state" and f["unique_id"] == UID["black_screen"] and f["attributes"]["confirmed"] is True
    # a tap: touched (in use), and the black off
    await ws.send_json({"type": "screen_report", "id": 3, "tablet": "hall", "touch": True, "black": False})
    assert (await GF.recv(ws))["result"] == {"changed": True}
    seen = {}
    while len(seen) < 2:
        f = await lk.ws.receive_json(timeout=3)
        seen[f["unique_id"]] = f
    assert seen[UID["screen_in_use"]]["state"] == "on" and seen[UID["black_screen"]]["state"] == "off"
    # pop-ups: to the screens' feed, checked against Mantel's pop-ups
    await events(env, ws)
    res, _ = await lk.call(4, type="call_service", service="show_popup", data={"popup": "#Doorbell"})
    assert res["success"] and res["result"]["screens"] == 1
    assert await next_event(ws) == {"type": "popup", "popup": "doorbell", "dashboards": [], "users": []}
    res, _ = await lk.call(5, type="call_service", service="show_popup", data={"popup": "garage"})
    assert res["error"]["code"] == "unknown_popup"
    res, _ = await lk.call(6, type="call_service", service="close_popup", data={"popup": "doorbell"})
    assert res["success"] and (await next_event(ws))["type"] == "popup_close"
    # a switch command from HA: the photo screensaver
    res, before = await lk.call(7, type="entity_command", unique_id=UID["photo_screensaver"], command="turn_on", data={})
    assert res["result"] == {"on": True} and before[0]["unique_id"] == UID["photo_screensaver"] and before[0]["state"] == "on"
    assert (await next_event(ws)) == {"type": "screen", "tablet": "hall", "photos": True, "dashboards": [], "users": []}
    assert env.audit() == [], "no house command: Mantel's own screens only"
    await ws.close()
    await lk.ws.close()


async def test_a_page_that_opens_under_a_black_screen_is_told_so(make_env):
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}})
    lk, _hello = await linked_ws(env)
    target = [{"entity_id": "switch.hall_black_screen", "unique_id": UID["black_screen"]}]
    res, _ = await lk.call(1, type="call_service", service="set_black_screen",
                           data={"black": True, "brightness": 174}, targets=target)
    assert res["success"]
    res, _ = await lk.call(2, type="entity_command", unique_id=UID["photo_screensaver"], command="turn_on", data={})
    assert res["success"]
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "read_subscribe", "id": 7, "msg": {"type": "hk_frontend/events/subscribe"}})
    frames, answered = [], False
    while not (answered and len(frames) >= 2):         # the frames and the answer, in whichever order
        m = await GF.recv(ws)
        if m.get("type") == "read_result":
            answered = True
        else:
            frames.append(m["event"])
    assert frames ==[{"type": "screen", "tablet": "hall", "black": True, "brightness": 174, "confirmed": False, "dashboards": [], "users": []},
                      {"type": "screen", "tablet": "hall", "photos": True, "dashboards": [], "users": []}]
    assert env.audit() == []
    await ws.close()
    await lk.ws.close()


async def test_a_page_that_reconnects_is_told_the_black_is_over(make_env):
    """A wake's "black off" sent while the page's socket was down: the page reconnects still holding "black on",
    and the replay must say "off" -- only the "on"s were replayed, and the Loft lit onto HK's black (2026-11-12)."""
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}})
    lk, _hello = await linked_ws(env)
    target = [{"entity_id": "switch.hall_black_screen", "unique_id": UID["black_screen"]}]
    res, _ = await lk.call(1, type="call_service", service="set_black_screen",
                           data={"black": True, "brightness": 174}, targets=target)
    assert res["success"]
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    first = await events(env, ws)
    assert {"type": "screen", "tablet": "hall", "black": True, "brightness": 174, "confirmed": False,
            "dashboards": [], "users": []} in first
    await ws.close()                                   # the socket drops...
    res, _ = await lk.call(2, type="call_service", service="set_black_screen",
                           data={"black": False}, targets=target)     # ...as the wake turns the black off
    assert res["success"]
    ws = await env.socket(expect_caps=False)           # the page's next socket
    again = await events(env, ws)
    black = [f for f in again if f.get("tablet") == "hall" and "black" in f]
    photos = [f for f in again if f.get("tablet") == "hall" and "photos" in f]
    assert black and black[0]["black"] is False and black[0]["confirmed"] is False
    assert photos == [], "the photos never heard of since Mantel started: not told (a restart's 'off' is not knowing)"
    await ws.close()
    await lk.ws.close()


async def test_a_restarted_mantel_tells_a_page_nothing_it_has_not_heard(make_env):
    """2026-11-14, 08:37: a hotfix restarted Mantel, every page reconnected and was told "photos off" -- Mantel's
    default, not what it knew -- and every tablet showing its screensaver went to its dashboard."""
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}})
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    assert [f for f in await events(env, ws) if f.get("type") == "screen"] == []
    await ws.send_json({"type": "screen_report", "id": 1, "tablet": "hall", "photos": True})   # its screensaver came up
    assert (await GF.recv(ws))["result"]["changed"] is True
    await ws.close()
    ws = await env.socket(expect_caps=False)           # the page's next socket: told what Mantel heard, and only that
    again = [f for f in await events(env, ws) if f.get("type") == "screen"]
    assert again == [{"type": "screen", "tablet": "hall", "photos": True, "dashboards": [], "users": []}]
    await ws.close()


async def test_a_page_speaks_only_for_its_own_tablet(make_env):
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}},
                         tablet={**TABLET, "user": "hallpanel"})
    await env.login("adult1", "adult")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "screen_report", "id": 1, "tablet": "hall", "touch": True})
    assert (await GF.recv(ws))["error"]["code"] == "forbidden"
    await ws.send_json({"type": "screen_report", "id": 2, "tablet": "hall", "touch": "yes"})
    assert (await GF.recv(ws))["error"]["code"] == "invalid"
    assert env.host.screens.get("hall") is None or env.host.screens["hall"].touch is None
    await ws.close()


async def test_the_linked_backlight_with_commands_off_is_audited_and_listed_not_sent(make_env):
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY, "backlight": True}})
    assert env.host.acting_entities() == {KP["screen"]}, "the Service actor may touch the kiosk's screen only"
    lk, _ = await linked_ws(env)
    target = [{"entity_id": "switch.hall_black_screen", "unique_id": UID["black_screen"]}]
    res, before = await lk.call(1, type="call_service", service="set_black_screen", data={"black": True}, targets=target)
    assert res["success"] and before[0]["state"] == "on"
    assert await until(lambda: env.host.status()["would"])
    would = env.host.status()["would"]
    assert [(w["action"], w["data"], w["as"], w["why"]) for w in would] == \
        [("light.turn_on", {"entity_id": KP["screen"], "brightness": 1}, F.FEATURE_ACTOR, "linked:hall")]
    row = env.audit(id=would[0]["audit_id"])[0]
    assert (row["actor"], row["actor_name"], row["role"], row["decision"], row["reason"], row["result"]) == \
        (F.FEATURE_ACTOR, F.FEATURE_ACTOR_NAME, "service", "denied", "commands_disabled", "not_sent")
    assert env.app["commander"] is None and env.app["gateway"] is None
    await lk.ws.close()


async def test_the_linked_backlight_with_commands_on_goes_through_the_gateway(make_env):
    env = await make_env(commands=True, settings={"linked": {"enabled": True, "entry_id": ENTRY, "backlight": True,
                                                             "backlights": {"hall": "light.kitchen"}}})
    lk, _ = await linked_ws(env)
    target = [{"entity_id": "switch.hall_black_screen", "unique_id": UID["black_screen"]}]
    await lk.call(1, type="call_service", service="set_black_screen", data={"black": True, "brightness": 120}, targets=target)
    assert await until(lambda: env.fake.sent)
    await lk.call(2, type="call_service", service="set_black_screen", data={"black": False}, targets=target)
    assert await until(lambda: len(env.fake.sent) == 2)
    assert [f["service_data"] for f in env.fake.frames] == [{"entity_id": "light.kitchen", "brightness": 1},
                                                            {"entity_id": "light.kitchen", "brightness": 120}]
    rows = env.audit(actor=F.FEATURE_ACTOR)
    assert [(r["action"], r["decision"], r["result"], r["role"]) for r in rows] == \
        [("light.turn_on", "allowed", "ok", "service")] * 2
    # the Service actor's grants are only what the features act on
    with pytest.raises(HouseCommandRefused) as e:
        await env.host.house.call_service("lock", "unlock", {"entity_id": "lock.front_door"}, context="test")
    assert e.value.code == "forbidden" and len(env.fake.sent) == 2
    with pytest.raises(HouseCommandRefused):
        await env.host.house.call_service("homeassistant", "restart", {}, context="test")
    # an Owner's deny grant naming the Service actor wins
    from mantel_server.identity.rbac import Grant
    env.app["authz"].rbac.add_grant(Grant(effect="deny", actions=("*",), resource_kind="all", users={F.FEATURE_ACTOR}))
    with pytest.raises(HouseCommandRefused) as e:
        await env.host.house.call_service("light", "turn_on", {"entity_id": "light.kitchen"}, context="test")
    assert e.value.code == "forbidden" and len(env.fake.sent) == 2
    await lk.ws.close()


# ------------------------------------------------------------------------------------ Sleep Screen
@pytest.fixture
def fast(monkeypatch):
    for k in ("CONFIRM_S", "CONFIRM_LONG_S", "KIOSK_WAIT_S", "SETTLE_S", "BACKSTOP_S"):
        monkeypatch.setattr(F.MantelSleep, k, 0.05)


SLEEPING = {**TABLET, "sleep": {**TABLET["sleep"], "decided_by": "hk"}}
KIOSK_BLACK = {**SLEEPING, "black_screen": "kiosk"}     # Black Screen: Kiosk Satellite's (its own screensaver)


async def test_an_engine_made_before_the_registries_finds_its_kiosk_when_they_load(make_env, fast, monkeypatch):
    # an App start (0.1.29, 2026-10-19): the engines were made a moment before HA's registries arrived, kept
    # an empty kiosk, and so never turned a display off nor raised the kiosk's Black screensaver
    real = F.MantelSleep.options
    reg = {"loaded": True}

    def options(self, board):
        if reg["loaded"]:
            real(self, board)
        else:
            real(self, board)
            self.kiosk = {}                                    # as if HA's registries had not arrived yet
    monkeypatch.setattr(F.MantelSleep, "options", options)
    reg["loaded"] = False
    env = await make_env(settings={"sleep": {"enabled": True}, "linked": {"enabled": True, "entry_id": ENTRY}},
                         tablet=SLEEPING)
    eng = env.host.engines["hall"]
    assert eng.kiosk == {}
    reg["loaded"] = True
    hub = env.m.app["hub"]
    hub.registry.load(AREAS, DEVICES, ENTITIES)                # the registries arrive
    env.host.on_registry()
    assert await until(lambda: env.host.engines["hall"].kiosk == KP)
    assert env.host.engines["hall"] is eng                     # the same engine, now with its kiosk


def test_the_house_index_follows_every_registry_load():
    from mantel_server.house import MantelHouse
    from mantel_server.ha.registry import Registry
    from mantel_server.ha.state import StateStore
    reg = Registry()
    house = MantelHouse(StateStore(), reg)
    assert house.device_entities(KIOSK) == []
    reg.load(AREAS, DEVICES, ENTITIES)
    assert {e.entity_id for e in house.device_entities(KIOSK)} == set(KP.values())
    reg.load(AREAS, [], [])
    assert house.device_entities(KIOSK) == []


async def test_the_sleep_screen_with_commands_off_records_what_it_would_do(make_env, fast):
    env = await make_env(settings={"sleep": {"enabled": True}, "linked": {"enabled": True, "entry_id": ENTRY}},
                         tablet=SLEEPING)
    eng = env.host.engines["hall"]
    assert eng.acting and eng.kiosk == KP
    assert await until(lambda: eng.actions and eng.actions[0]["calls"] and eng._task is None)
    act = eng.actions[0]
    assert act["what"] == "sleep" and act["reason"] == "nobody here"
    calls = [(c["call"], c["data"].get("entity_id"), c["outcome"]) for c in act["calls"]]
    assert calls[0] == ("switch.turn_on", "switch.hall_photo_screensaver", "mantel"), "Mantel's own photos"
    assert not [c for c in calls if c[1] in (KP["armed"], KP["active"])], "HK's black: never the kiosk's under it"
    assert all(o in ("mantel", "would") for *_, o in calls)
    scr = env.host.screens["hall"]
    assert scr.black.on and not scr.black.confirmed, "Mantel's own black: its state, not a house command"
    assert eng.want == "dark" and eng.actual == "dark" and eng.action() is None, "no loop"
    st = env.host.status()
    assert st["sleep"]["hall"]["actions"][0]["calls"] == act["calls"]
    assert {w["action"] for w in st["would"]} == {"light.turn_on"}, "the backlight down: the page did not confirm"
    assert all(r["decision"] == "denied" and r["reason"] == "commands_disabled" and r["actor"] == F.FEATURE_ACTOR
               for r in env.audit())
    # its sensor, published to linked HA
    sensor = env.app["linked"].registry.get(UID["sleep_screen"])
    assert sensor["state"] == "dark" and sensor["attributes"]["reason"] == "nobody here"
    # somebody walks in: awake again (the wake)
    change(env.app, MOTION, "on")
    assert await until(lambda: len(eng.actions) >= 2 and eng._task is None)
    assert eng.actions[-1]["what"] == "wake" and not env.host.screens["hall"].black.on


async def test_the_sleep_screen_with_commands_on_drives_the_kiosk_through_the_gateway(make_env, fast):
    env = await make_env(commands=True, settings={"sleep": {"enabled": True}}, tablet=KIOSK_BLACK)
    eng = env.host.engines["hall"]
    assert await until(lambda: eng.actions and eng._task is None and eng.actions[0]["calls"])
    assert "switch.turn_on" in env.fake.sent
    sent_ids = [f["service_data"]["entity_id"] for f in env.fake.frames]
    assert KP["armed"] in sent_ids and KP["active"] in sent_ids
    assert all(r["actor"] == F.FEATURE_ACTOR and r["decision"] == "allowed" for r in env.audit())
    assert env.host.acting_entities() == set(KP.values()) - {KP["app"], KP["touched"]}


# HK's black and Kiosk Satellite's screensaver (2026-10-21: the Master Bedroom lit at 05:18 and 05:59)
HK_BLACK = {**SLEEPING, "black_screen": "hk"}


def _kiosk_calls(eng):
    return [c for a in eng.actions for c in a["calls"]
            if c["call"] == "switch.turn_on" and c["data"].get("entity_id") in (KP["armed"], KP["active"])]


async def _quiet_engine(make_env, monkeypatch):
    monkeypatch.setattr(F.MantelSleep, "CONFIRM_LONG_S", 0.2)
    env = await make_env(settings={"sleep": {"enabled": True}, "linked": {"enabled": True, "entry_id": ENTRY}},
                         tablet=HK_BLACK)
    eng = env.host.engines["hall"]
    assert await until(lambda: eng._task is None)
    eng.actions.clear()
    env.host.screens["hall"].black.set(False)
    return env, eng


async def test_hks_black_is_confirmed_by_the_page_through_mantel_not_has_mirror(make_env, fast, monkeypatch):
    """The page's confirmation is Mantel's own: HA's mirror of the black switch (a round trip through Home
    Assistant) lagging -- HA finishing its backup -- no longer reads as unconfirmed."""
    env, eng = await _quiet_engine(make_env, monkeypatch)
    task = asyncio.get_running_loop().create_task(eng.sleep(False))
    assert await until(lambda: env.host.screens["hall"].black.on)
    await env.host.page_says("hall", True)                 # the page: black now (to Mantel, not HA)
    await task
    assert env.host.screens["hall"].black.confirmed and _kiosk_calls(eng) == [], "no kiosk screensaver under it"


async def test_a_page_that_never_confirms_gets_the_backlight_down_never_the_kiosks_screensaver(make_env, fast, monkeypatch):
    """Kiosk Satellite's own screensaver ends by itself when another tablet sleeps or wakes, so HK's black
    never has it put under it: a page that does not answer (reconnecting, crashed) gets its backlight at the
    minimum instead, and the quiet hours' display off still happens."""
    env, eng = await _quiet_engine(make_env, monkeypatch)
    change(env.app, KP["screen"], "on", brightness=120)
    await eng.sleep(True)
    calls = [(c["call"], c["data"].get("entity_id"), c["data"].get("brightness")) for a in eng.actions for c in a["calls"]]
    assert _kiosk_calls(eng) == [], calls
    assert ("light.turn_on", KP["screen"], 1) in calls, "the backlight at its minimum"
    assert ("light.turn_off", KP["screen"], None) in calls, "power off still follows (the bedroom's quiet hours)"


async def test_the_screens_are_told_when_a_black_is_confirmed(make_env, fast, monkeypatch):
    """A page already black when the house came back says so again while its switch reads unconfirmed
    (hk-saver hkUnheard); once Mantel hears it, the screens' copy says confirmed, and the page stops."""
    env, eng = await _quiet_engine(make_env, monkeypatch)
    frames: list = []
    env.host.feed.taps.append(lambda e: frames.append(e) if e.get("type") == "screen" else None)
    await env.host.set_black("hall", black=True, why="sleep")
    assert frames[-1]["black"] is True and frames[-1]["confirmed"] is False
    await env.host.page_says("hall", True)
    assert frames[-1]["black"] is True and frames[-1]["confirmed"] is True
    n = len(frames)
    await env.host.page_says("hall", True)                 # said again: nothing new to tell
    assert len(frames) == n


# MANTEL FOR ANDROID'S OWN SCREEN (2026-11-29): a tablet running the app with no Kiosk device in Home Assistant
APP_TABLET = {**HK_BLACK, "app": "android_app", "device": "",
              "sleep": {**HK_BLACK["sleep"], "dark_display": "off"}}
APP_SCREEN = "mantel_app.hall_screen"


class FakeAppPage:
    """The tablet's page over the hub, answering for the app as mantel-native.js does (its status on every answer)."""

    def __init__(self, app, device_id, screen=True, brightness=0.5):
        from mantel_server.apps import tablet_app as TA
        self.TA, self.app, self.gone, self.sent = TA, app, False, []
        self.principal = type("P", (), {"device": type("D", (), {"id": device_id, "room": "hall"})()})()
        self.status = {"screen": screen, "brightness": brightness, "curtain": False, "admin": True}

    async def send(self, msg, count=True):
        self.sent.append((msg["command"], msg["value"]))
        if msg["command"] == "screen":
            self.status["screen"] = msg["value"]
        elif msg["command"] == "brightness":
            self.status["brightness"] = msg["value"]
        st = self.TA.apps_of(self.app)
        st.waiting[msg["nonce"]].set_result({"ok": True, "status": dict(self.status), "message": ""})
        st.heard(self.principal.device.id, dict(self.status))
        await self.TA._tell(st, self.principal.device.id)


async def _app_env(make_env, commands):
    env = await make_env(commands=commands, settings={"sleep": {"enabled": True}}, tablet=APP_TABLET)
    dev, _, _ = env.app["devices"].enroll("Hall Tablet", "wall_tablet", "hall", None)
    page = FakeAppPage(env.app, dev)
    env.app["hub"].sessions.add(page)
    from mantel_server.apps import tablet_app as TA
    TA.apps_of(env.app).heard(dev, dict(page.status))
    return env, env.host.engines["hall"], page, dev


async def test_an_android_app_tablet_with_no_kiosk_device_has_the_apps_own_screen(make_env, fast):
    env, eng, page, dev = await _app_env(make_env, commands=True)
    assert eng.kiosk == {"screen": APP_SCREEN} and eng.trusted()
    assert APP_SCREEN not in eng.listens() and APP_SCREEN not in env.host.acting_entities(), "no Home Assistant entity"
    st = eng._st(APP_SCREEN)
    assert st.state == "on" and st.attributes["brightness"] == 128
    await env.host.reload()                                  # a reload keeps it (the host's parts_now)
    assert env.host.engines["hall"].kiosk == {"screen": APP_SCREEN}
    # nobody here: HK's black, then the display off through the app, with its audit row first
    task = asyncio.get_running_loop().create_task(eng.sleep(True))
    assert await until(lambda: env.host.screens["hall"].black.on)
    await env.host.page_says("hall", True)
    await task
    assert page.sent == [("screen", False)] and eng._st(APP_SCREEN).state == "off"
    rows = env.audit(action="device.app_command")
    assert rows and rows[-1]["actor"] == F.FEATURE_ACTOR and '"screen"' in rows[-1]["target"]
    # somebody walks in: lit through the app at its brightness, and HK's black lifted
    page.sent.clear()
    await eng.wake()
    assert page.sent == [("screen", True)], "no brightness to set (Brightness: Leave It)"
    assert eng._st(APP_SCREEN).state == "on" and not env.host.screens["hall"].black.on
    # a brightness (Day and Night) on a lit screen: the app's brightness only
    page.sent.clear()
    assert await eng._app_call("turn_on", {"entity_id": APP_SCREEN, "brightness": 174}) == "app"
    assert page.sent == [("brightness", 0.682)] and eng._st(APP_SCREEN).attributes["brightness"] == 174


async def test_the_apps_screen_with_commands_off_sends_nothing(make_env, fast):
    env, eng, page, dev = await _app_env(make_env, commands=False)
    assert await eng._app_call("turn_off", {"entity_id": APP_SCREEN}) == "would" and page.sent == []


async def test_the_apps_screen_with_its_page_gone_sends_nothing(make_env, fast):
    env, eng, page, dev = await _app_env(make_env, commands=True)
    page.gone = True
    assert await eng._app_call("turn_off", {"entity_id": APP_SCREEN}) == "failed:not_connected" and page.sent == []


async def test_a_tablet_with_its_kiosk_device_keeps_home_assistants_screen(make_env, fast):
    env = await make_env(settings={"sleep": {"enabled": True}}, tablet={**APP_TABLET, "device": KIOSK})
    assert env.host.engines["hall"].kiosk == KP and env.host.engines["hall"].app_screen is None


# ---------------------------------------------------------------------- clean areas, energy, live TV
async def test_clean_areas_runs_as_the_person_who_asked(make_env):
    env = await make_env(commands=True, settings={"clean_areas": {"enabled": True}})
    await env.login("owner1", "owner")
    ws = await env.socket()
    await ws.send_json({"type": "read", "id": 1, "msg": {"type": "mantel/clean_areas/coverage"}})
    got = await GF.recv(ws)
    assert got["result"]["offered"] == ["kitchen"] and got["result"]["coverage"][0]["how"] == "map"
    await ws.send_json({"type": "clean_areas_run", "id": 2, "areas": ["kitchen"], "dry_run": True})
    got = await GF.recv(ws)
    assert got["result"]["dry_run"] is True and env.fake.sent == []
    await ws.send_json({"type": "clean_areas_run", "id": 3, "areas": ["kitchen"]})
    got = await GF.recv(ws)
    assert got["result"]["ok"] is True and env.fake.sent == ["vacuum.clean_area"]
    row = env.audit(action="vacuum.clean_area")[0]
    assert row["role"] == "owner" and row["actor"] != F.FEATURE_ACTOR, "the person's own rights and name"
    await ws.close()


async def test_the_clean_areas_coverage_lists_only_the_vacuums_a_person_may_view(make_env):
    """SRV-5 (third audit pass): ``mantel/clean_areas/coverage`` answered every vacuum's id and rooms to any
    signed-in person; its sibling, the picker's subscribe, already cut them to the vacuums the subject may view."""
    env = await make_env(commands=True, settings={"clean_areas": {"enabled": True}})
    await env.login("guest1", "guest")
    ws = await env.socket()
    await ws.send_json({"type": "read", "id": 1, "msg": {"type": "mantel/clean_areas/coverage"}})
    got = (await GF.recv(ws))["result"]
    assert got == {"configured": True, "offered": [], "coverage": []}, got
    await ws.send_json({"type": "read_subscribe", "id": 2, "msg": {"type": "hk_clean_areas/subscribe"}})
    await GF.recv(ws)
    assert (await GF.recv(ws))["event"]["areas"] == [], "the two reads agree"
    await ws.close()
    await env.login("owner1", "owner")
    ws = await env.socket()
    await ws.send_json({"type": "read", "id": 1, "msg": {"type": "mantel/clean_areas/coverage"}})
    got = (await GF.recv(ws))["result"]
    assert got["offered"] == ["kitchen"] and [v["vacuum"] for v in got["coverage"]] == [VACUUM]
    # ...and by HK's own name, the same answer (a vacuum sheet's rooms, 2026-11-10)
    await ws.send_json({"type": "read", "id": 2, "msg": {"type": "hk_clean_areas/coverage"}})
    assert (await GF.recv(ws))["result"] == got
    await ws.close()


async def test_clean_areas_with_commands_off_answers_the_plan_and_sends_nothing(make_env):
    env = await make_env(settings={"clean_areas": {"enabled": True}})
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "clean_areas_run", "id": 1, "areas": ["kitchen"]})
    got = (await GF.recv(ws))["result"]
    assert got["ok"] is False and got["failed"][0]["vacuum"] == VACUUM
    assert "disabled" in got["failed"][0]["error"]
    assert env.audit()[0]["reason"] == "commands_disabled"
    await ws.close()


PREFS = {"energy_sources": [{"type": "grid", "flow_from": [{"stat_energy_from": "sensor.grid_import"}]}],
         "device_consumption": [{"stat_consumption": "sensor.coffee_energy"}]}


async def test_the_energy_plan_reads_has_energy_prefs_and_mantels_house(make_env):
    env = await make_env(settings={"energy": {"enabled": True}})
    env.app["hub"].readproxy = proxy = FakeProxy(PREFS)
    env.app["hub"].store.apply_event({"a": {
        "sensor.grid_import": {"s": "1200", "a": {"unit_of_measurement": "kWh", "device_class": "energy"}, "lc": 1.0},
        "sensor.coffee_energy": {"s": "3.2", "a": {"unit_of_measurement": "kWh", "friendly_name": "Office Coffee"},
                                 "lc": 1.0}}})
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "read", "id": 1, "msg": {"type": "mantel/energy/plan"}})
    got = await GF.recv(ws)
    assert got["result"]["configured"] is True and proxy.asked == [{"type": "energy/get_prefs"}]
    plan = got["result"]["plan"]
    assert any(t.get("key") == "sensor.coffee_energy" for s in plan["sections"] for t in s.get("items", s.get("tiles", [])))
    await ws.close()
    await env.login("guest1", "guest")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "read", "id": 2, "msg": {"type": "mantel/energy/plan"}})
    assert (await GF.recv(ws))["error"]["code"] == "forbidden"
    await ws.close()


XMLTV = b"""<?xml version="1.0"?><tv>
<channel id="c1"><display-name>4.1</display-name><display-name>NATIONAL BROADCASTING COMPANY</display-name></channel>
<programme channel="c1" start="20261018150000 +0000" stop="20261018170000 +0000"><title>The Fictional Hour</title></programme>
<programme channel="c1" start="20261018170000 +0000" stop="20261018180000 +0000"><title>Made-up News</title></programme>
</tv>"""


async def test_the_live_tv_guide_from_the_configured_urls(make_env):
    asked = []

    async def fetch(url):
        asked.append(url)
        if url.endswith("lineup.json"):
            return json.dumps([{"GuideNumber": "4.1", "GuideName": "WNBC", "HD": 1}]).encode()
        return XMLTV
    now = datetime(2026, 10, 18, 16, 0, tzinfo=timezone.utc)
    env = await make_env(settings={"live_tv": {"enabled": True, "tuner": "192.0.2.5",
                                               "guide_url": "http://192.0.2.9/guide.xml"}},
                         hooks={"fetch": fetch, "now": lambda: now})
    await until(lambda: env.host.tv.fetched_at)
    assert asked[:2] == ["http://192.0.2.5/lineup.json", "http://192.0.2.9/guide.xml"]
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "read", "id": 1, "msg": {"type": "mantel/live_tv/guide"}})
    got = (await GF.recv(ws))["result"]
    ch = got["channels"][0]
    assert (ch["number"], ch["name"], ch["network"]) == ("4.1", "WNBC", "NBC")
    assert ch["now"]["title"] == "The Fictional Hour" and ch["next"]["title"] == "Made-up News"
    await ws.close()


async def test_a_feature_call_without_a_gateway_is_refused_clearly():
    caller = F.FeatureCaller({}, lambda: set())
    with pytest.raises(HouseCommandsDisabled):
        await caller("light", "turn_on", {"entity_id": "light.x"}, "test")
    assert caller.log[-1]["outcome"] == "would"


class SourcesProxy(FakeProxy):
    """HA's answers: the Energy settings, and the helpers' sources through the server-only read: Mantel Link's
    mantel/energy/sources, or (``answers``) HK Frontend's hk_energy/sources."""
    def __init__(self, prefs, sources=None, error=None, answers=("mantel/energy/sources",)):
        super().__init__(prefs)
        self.sources, self.error, self.server_asked, self.answers = sources, error, [], answers

    async def read_server(self, msg):
        self.server_asked.append(msg)
        if self.error or msg["type"] not in self.answers:
            raise RuntimeError(self.error or "unknown_command")
        return {"sources": self.sources}


UTILITY_PREFS = {"energy_sources": [{"type": "grid", "flow_from": [{"stat_energy_from": "sensor.grid_import"}]}],
                 "device_consumption": [{"stat_consumption": "sensor.office_utility"},
                                        {"stat_consumption": "sensor.downstairs_ac_utility"}]}
UTILITY_STATES = {"sensor.grid_import": {"s": "1200", "a": {"unit_of_measurement": "kWh", "device_class": "energy"}, "lc": 1.0},
                  # the house's meters: Utility Meters, NO source attribute; the Integral sensors have one
                  "sensor.office_utility": {"s": "2.4", "a": {"unit_of_measurement": "kWh", "device_class": "energy",
                                                              "friendly_name": "Office Utility", "status": "collecting"}, "lc": 1.0},
                  "sensor.downstairs_ac_utility": {"s": "0.5", "a": {"unit_of_measurement": "kWh", "device_class": "energy",
                                                                      "friendly_name": "Downstairs AC Utility"}, "lc": 1.0},
                  "sensor.office": {"s": "3", "a": {"unit_of_measurement": "kWh", "device_class": "energy",
                                                    "source": "sensor.office_live"}, "lc": 1.0},
                  "sensor.office_live": {"s": "350", "a": {"unit_of_measurement": "W", "device_class": "power"}, "lc": 1.0},
                  "sensor.downstairs_ac": {"s": "1", "a": {"unit_of_measurement": "kWh", "device_class": "energy"}, "lc": 1.0},
                  "sensor.downstairs_ac_live": {"s": "1500", "a": {"unit_of_measurement": "W", "device_class": "power"}, "lc": 1.0}}
UTILITY_SOURCES = {"sensor.office_utility": "sensor.office", "sensor.office": "sensor.office_live",
                   "sensor.downstairs_ac_utility": "sensor.downstairs_ac", "sensor.downstairs_ac": "sensor.downstairs_ac_live"}


async def _utility_plan(make_env, proxy):
    env = await make_env(settings={"energy": {"enabled": True}})
    env.app["hub"].readproxy = proxy
    env.app["hub"].store.apply_event({"a": UTILITY_STATES})
    await env.login("owner1", "owner")
    ws = await env.socket(expect_caps=False)
    await ws.send_json({"type": "read", "id": 1, "msg": {"type": "mantel/energy/plan"}})
    got = await GF.recv(ws)
    await ws.close()
    plan = got["result"]["plan"]
    return {i["key"]: i for s in plan["sections"] for i in s.get("items", [])}


async def test_the_energy_plan_asks_hk_for_the_utility_meters_sources(make_env):
    """The house: every device meter a Utility Meter without a `source` attribute; HA's hk_energy/sources
    (admin read, once per plan) gives meter -> Integral -> power sensor. Mantel only ever reads it
    (server-only read)."""
    proxy = SourcesProxy(UTILITY_PREFS, UTILITY_SOURCES)
    items = await _utility_plan(make_env, proxy)
    assert proxy.server_asked[0] == {"type": "mantel/energy/sources"}, "Mantel Link's: no HK Frontend needed"
    assert {"type": "hk_energy/sources"} not in proxy.server_asked
    assert items["sensor.office_utility"]["power"] == "sensor.office_live"
    assert items["sensor.downstairs_ac_utility"]["power"] == "sensor.downstairs_ac_live"


async def test_a_house_with_only_hk_frontend_still_gets_the_sources(make_env):
    proxy = SourcesProxy(UTILITY_PREFS, UTILITY_SOURCES, answers=("hk_energy/sources",))
    items = await _utility_plan(make_env, proxy)
    assert proxy.server_asked[:2] == [{"type": "mantel/energy/sources"}, {"type": "hk_energy/sources"}]
    assert items["sensor.office_utility"]["power"] == "sensor.office_live"


async def test_without_hks_sources_the_plan_falls_back_to_the_sources_the_states_carry(make_env):
    """An HK that predates the read (an error answer): no crash; a Utility Meter's chain is lost (it has no
    attribute) but nothing else changes -- the plan is built, the tiles show kWh."""
    proxy = SourcesProxy(UTILITY_PREFS, error="unknown_command")
    items = await _utility_plan(make_env, proxy)
    assert {"type": "hk_energy/sources"} in proxy.server_asked
    assert items["sensor.office_utility"]["power"] is None


async def _power_art(make_env, art):
    env = await make_env(settings={"energy": {"enabled": True, "options": {"power": {"art": art}}}})
    env.app["hub"].readproxy = FakeProxy(PREFS)
    return env, (await env.host.energy_plan())["power"]["art"]


async def test_a_picture_folder_mantel_does_not_serve_becomes_the_house_that_ships(make_env):
    """The house (2026-10-19): Energy's Picture folder is /hk/art/power-v2/, a folder in HK's Your files inside
    HA. Mantel's /hk/ has no art.json there (its Your files never carry one), so the Power page asked for it,
    got 404 and drew no house on any screen. The plan Mantel hands its screens names the house that ships."""
    from hk_core.energy.power import BUILT_IN_ART
    env, art = await _power_art(make_env, "/hk/art/power-v2/")
    assert art == BUILT_IN_ART == "/hk/power-house/"
    from mantel_server.server import hk_path
    assert hk_path(env.app, "art/power-v2/art.json") is None and hk_path(env.app, "power-house/art.json")
    for elsewhere in ("/local/art/", "/hk/../secrets/"):
        assert (await _power_art(make_env, elsewhere))[1] == BUILT_IN_ART
    assert (await _power_art(make_env, BUILT_IN_ART))[1] == BUILT_IN_ART


async def test_a_picture_folder_mantel_serves_is_kept(make_env, tmp_path, monkeypatch):
    env = await make_env(settings={"energy": {"enabled": True, "options": {"power": {"art": "/hk/art/mine"}}}})
    env.app["hub"].readproxy = FakeProxy(PREFS)
    folder = tmp_path / "hk-files"
    (folder / "art/mine").mkdir(parents=True)
    (folder / "art/mine/art.json").write_text("{}")
    monkeypatch.setattr(env.app["cfg"], "hk_files", folder)
    assert (await env.host.energy_plan())["power"]["art"] == "/hk/art/mine"


def test_hk_energy_sources_is_a_server_only_read_and_not_a_page_read():
    from mantel_server.ha import readproxy as RP
    assert "hk_energy/sources" in RP.SERVER_ONLY_READS and RP.READ_ALLOWED["hk_energy/sources"] == frozenset()


def test_the_energy_plan_follows_a_meters_helper_chain_to_its_power_sensor():
    """Utility Meter -> Integral -> power sensor, on three devices (nothing shared): each helper's
    `source` attribute is the link. Without it no device had watts and the page's "Where it's going
    now" drew 0 W on every row (the house, 2026-10-18)."""
    from mantel_house_fakes import mantel_house_of
    from hk_core.energy import plan as EP
    from hk_core.house import Device, Entity, State
    kwh = {"unit_of_measurement": "kWh", "device_class": "energy"}

    class Fake:
        _states = {"sensor.grid_import": State("sensor.grid_import", "1200", kwh),
                   "sensor.office_utility": State("sensor.office_utility", "2.4", {**kwh, "friendly_name": "Office Utility",
                                                  "source": "sensor.office_integral"}),
                   "sensor.office_integral": State("sensor.office_integral", "30", {**kwh, "source": "sensor.office_watts"}),
                   "sensor.office_watts": State("sensor.office_watts", "350", {"unit_of_measurement": "W",
                                                                              "device_class": "power"}),
                   "sensor.dryer_utility": State("sensor.dryer_utility", "1.0", {**kwh, "friendly_name": "Dryer Utility",
                                                 "source": "sensor.dryer_integral"}),
                   "sensor.dryer_integral": State("sensor.dryer_integral", "9", {**kwh, "source": "sensor.dryer_kw"}),
                   "sensor.dryer_kw": State("sensor.dryer_kw", "1.5", {"unit_of_measurement": "kW", "device_class": "power"})}
        _entities = {k: Entity(k) for k in _states}
        _devices = {}
        _areas = {}
    prefs = {"energy_sources": [{"type": "grid", "flow_from": [{"stat_energy_from": "sensor.grid_import"}]}],
             "device_consumption": [{"stat_consumption": "sensor.office_utility"},
                                    {"stat_consumption": "sensor.dryer_utility"}]}
    ctx = F.energy_context(mantel_house_of(Fake()), prefs, {})
    assert ctx["entities"]["sensor.office_utility"]["source"] == "sensor.office_integral"
    assert "sensor.office_watts" in ctx["entities"] and "sensor.dryer_kw" in ctx["entities"]
    plan = EP.build(ctx, {})
    items = {i["key"]: i for s in plan["sections"] for i in s.get("items", [])}
    assert items["sensor.office_utility"]["power"] == "sensor.office_watts"
    assert items["sensor.dryer_utility"]["power"] == "sensor.dryer_kw"


def test_energy_context_reads_the_house_through_the_port():
    from mantel_house_fakes import mantel_house_of
    from hk_core.house import Device, Entity, State

    class Fake:
        _states = {"sensor.car_battery": State("sensor.car_battery", "80", {"device_class": "battery"}),
                   "sensor.car_range": State("sensor.car_range", "200", {"device_class": "distance"})}
        _entities = {"sensor.car_battery": Entity("sensor.car_battery", device_id="car"),
                     "sensor.car_range": Entity("sensor.car_range", device_id="car")}
        _devices = {"car": Device("car", None, "Car")}
        _areas = {"garage": "Garage"}
    ctx = F.energy_context(mantel_house_of(Fake()), {}, {})
    assert ctx["vehicles"] == ["sensor.car_battery"] and ctx["entities"]["sensor.car_battery"]["range"] == "sensor.car_range"
    assert ctx["areas"] == {"garage": {"name": "Garage", "icon": None}}


async def test_hk_settings_lists_the_kiosk_devices_for_a_tablets_device_picker(make_env):
    # Setup -> Device offered only "None" in Mantel: panel/get's kiosk_devices was always empty (2026-10-20)
    env = await make_env()
    got = env.app["settings"].panel_payload()["kiosk_devices"]
    assert got == [{"id": KIOSK, "name": "Hall Kiosk", "app": "kiosk_satellite"}]


async def test_every_ha_connect_tells_the_features_never_the_pages(make_env, monkeypatch):
    env = await make_env()
    ha = env.app["hub"].ha
    told: list[int] = []
    monkeypatch.setattr(env.host, "on_registry", lambda: told.append(1))
    pages: list[int] = []
    monkeypatch.setattr(env.app["hub"], "on_registry", lambda: pages.append(1))
    ha.on_registries_loaded()
    assert told == [1] and pages == []


async def test_category_notifications_work_after_a_start_whose_states_come_after_the_registries(tmp_path, monkeypatch):
    """HaClient reads the registries (a reload) before subscribe_entities' first states, and a category's members
    depend on states (a door is a door by its device_class). Worked out only then, Doors stayed empty after every
    restart until some settings save or registry change: a door opening at night notified nobody."""
    doors = {"id": "n_doors", "category": "doors", "when": "on", "title": "", "message": ""}
    app, store, now, fake = await GF.make(tmp_path, monkeypatch, commands=False)
    hub = app["hub"]
    app["settings"].store.write(
        [("board", "dashboard-hall", {}), ("tablet", "hall", dict(TABLET)),
         ("house", F.FEATURES_DOC, F.check_settings({"notifications": {"enabled": True, "items": [doors]}}))],
        actor=Actor(label="test"))
    host = F.register(app, hub, {"may_read": app["authz"].may_read, "tick": 3600.0})
    await host.start()
    try:
        hub.registry.load(AREAS, DEVICES, ENTITIES)
        hub.ha.on_registries_loaded()
        await asyncio.sleep(0.05)
        assert host.notifier.watched == {"n_doors": []}           # no states yet: nothing is a door
        hub.ha.on_change(hub.store.replace_all({"a": {k: dict(v) for k, v in STATES.items()}}))
        await asyncio.sleep(0.05)
        assert DOOR in host.notifier.watched["n_doors"]
        assert not host.notifier.sent                              # first states are not changes
        change(app, DOOR, "on")
        await asyncio.sleep(0.05)
        assert [s["entity"] for s in host.notifier.sent] == [DOOR]
    finally:
        await host.stop()
        store.db.close()


async def test_a_refresh_walks_the_house_once_whatever_the_categories(make_env, monkeypatch):
    """Each category asked for every state and every registry entry: ten categories were ten walks of the house at
    every registry change, a second's freeze of Mantel on 6,600 entities, and a HomeView's Live TV stopped in it
    (2026-12-10). A refresh walks the house once (hk_core.house.Walked)."""
    cats = ("doors", "windows", "locks", "leaks", "smoke", "garage")
    items = [{"id": f"n_{c}", "category": c} for c in cats]
    env = await make_env(settings={"notifications": {"enabled": True, "items": items}})
    house, walks = env.host.house, []
    for name in ("states", "entities"):
        real = getattr(house, name)
        monkeypatch.setattr(house, name, lambda domain=None, real=real, name=name: walks.append((name, domain)) or real(domain))
    import hk_core.notifications.accessories as acc
    kinds, real_kind = [], acc.kind
    monkeypatch.setattr(acc, "kind", lambda house, eid, *a, **k: kinds.append(eid) or real_kind(house, eid, *a, **k))
    env.host.notifier.refresh()
    assert sorted(walks) == [("entities", None), ("states", None)], walks
    assert len(kinds) == len(set(kinds)), "each entity's kind is worked out once a refresh, not once a category"
    assert DOOR in env.host.notifier.watched["n_doors"], "the categories are found as before"


async def test_a_registry_change_lets_what_waits_go_before_its_reload(make_env, monkeypatch):
    """Home Assistant's hooks and the reload they start ran as one stall: a HomeView's Live TV playlist waited through
    both (2026-12-10). The reload waits a breath, so what is already waiting goes first."""
    env = await make_env()
    order: list[str] = []
    real = env.host.reload

    async def reload() -> None:
        order.append("reload")
        await real()
    monkeypatch.setattr(env.host, "reload", reload)
    env.host.on_registry()
    asyncio.get_running_loop().call_soon(lambda: order.append("waiting"))
    assert await until(lambda: "reload" in order)
    assert order == ["waiting", "reload"]


async def test_a_notification_its_consumers_cant_use_is_refused_and_a_stored_one_is_left_out(make_env):
    """check_settings took any item with an id. One with exclude=5 was saved, then failed every reload, and Mantel
    would not start; one with stay="long" failed every change of its entity, and the Sleep Screen engines in the
    same callback stopped hearing states. Items are checked with HK Settings' own checks now."""
    from mantel_server.settings_store import Actor
    env = await make_env(settings={"sleep": {"enabled": True}},
                         tablet={**TABLET, "sleep": {**TABLET["sleep"], "decided_by": "shadow"}})
    await env.login("owner1", "owner")
    for bad in ({"id": "x", "category": "doors", "exclude": 5}, {"id": "y", "entity": DOOR, "when": "on", "stay": "long"},
                {"id": "z", "category": "not_a_category"}):
        with pytest.raises(ValueError):
            F.check_settings({"notifications": {"enabled": True, "items": [bad]}})
        r = await env.m.client.put("/api/features/settings", json={"notifications": {"enabled": True, "items": [bad]}},
                                   headers=env.m.headers())
        assert r.status == 400, await r.text()
    assert env.app["settings"].store.body("house", F.FEATURES_DOC).get("notifications", {}).get("items") in (None, [])
    # one saved before the check existed: left out, the rest of the features still on, and Mantel starts
    stored = {"sleep": {"enabled": True}, "notifications": {"enabled": True, "items": [
        {"id": "x", "category": "doors", "exclude": 5}, dict(DOOR_ITEM)]}}
    env.app["settings"].store.write([("house", F.FEATURES_DOC, stored)], actor=Actor(label="test"))
    await env.host.reload()
    assert env.host.settings_error is None and env.host.on("sleep")
    assert [i["id"] for i in env.host.settings["notifications"]["items"]] == ["n_door"]
    change(env.app, DOOR, "on")
    assert await until(lambda: [s["item"] for s in env.host.notifier.sent] == ["n_door"])


async def test_a_screens_own_do_not_disturb_keeps_it_dark(make_env):
    """Mantel checked only All Screens' Do Not Disturb when waking screens; HA's wake_screens takes each screen's
    own first (b.get("notify_dnd") or dnd). A bedroom tablet with its own night DND was woken at 23:00."""
    from mantel_server.settings_store import Actor
    env = await make_env(settings={"notifications": {"enabled": True, "items": [DOOR_ITEM], "options": {"wake": True}},
                                   "sleep": {"enabled": True}},
                         tablet={**TABLET, "sleep": {**TABLET["sleep"], "decided_by": "hk"}})
    env.app["settings"].store.write([("board", "dashboard-hall", {
        "notify_dnd": {"schedule": True, "from": "00:00", "to": "00:00", "while": []}})], actor=Actor(label="test"))
    await env.host.reload()
    change(env.app, DOOR, "on")
    await asyncio.sleep(0.05)
    assert env.host.notifier.sent[-1]["woke"] == []


async def test_a_new_energy_plan_is_sent_without_reloading_every_feature(make_env):
    """_sync_client's own feed publish reached the host's settings-feed subscriber, which took it for a settings
    change and reloaded everything: each Energy plan change read HA's energy settings twice."""
    env = await make_env(settings={"energy": {"enabled": True}})
    host = env.host
    env.app["hub"].readproxy = proxy = FakeProxy(PREFS)
    env.app["hub"].ha.connected.set()
    env.app["hub"].store.apply_event({"a": {
        "sensor.grid_import": {"s": "1200", "a": {"unit_of_measurement": "kWh", "device_class": "energy"}, "lc": 1.0},
        "sensor.coffee_energy": {"s": "3.2", "a": {"unit_of_measurement": "kWh", "friendly_name": "Office Coffee"},
                                 "lc": 1.0}}})
    await host.refresh_energy(force=True)
    await asyncio.sleep(0.2)
    reloads = []
    real = host.reload

    async def counted():
        reloads.append(1)
        await real()
    host.reload = counted
    proxy.prefs = {**PREFS, "device_consumption": PREFS["device_consumption"] + [{"stat_consumption": "sensor.grid_import"}]}
    await host.refresh_energy(force=True)
    await asyncio.sleep(0.3)
    assert reloads == []


async def test_the_owners_rest_save_marks_each_piece_whose_switch_changed(make_env):
    """PUT /api/features/settings: a piece that may turn on by itself and whose `enabled` the Owner changed gets the
    `owner` marker (features/auto.py), in the same version."""
    env = await make_env()
    await env.login("owner1", "owner")
    r = await env.m.client.put("/api/features/settings", json={"clean_areas": {"enabled": True}, "sleep": {"enabled": True}},
                               headers=env.m.headers())
    assert r.status == 200
    assert set(env.host.settings["auto"]["decided"]) == {"clean_areas"}
    assert env.host.settings["auto"]["decided"]["clean_areas"]["by"] == "owner"
    r = await env.m.client.put("/api/features/settings", json={"auto": {"enabled": False}}, headers=env.m.headers())
    assert r.status == 200 and env.host.settings["auto"]["enabled"] is False
    assert env.host.settings["auto"]["decided"]["clean_areas"]["why"] == "Removed by a person"
    r = await env.m.client.put("/api/features/settings", json={"auto": {"decided": {"sleep": {"by": "auto"}}}},
                               headers=env.m.headers())
    assert r.status == 400, "only the four pieces may be decided"


async def test_a_rest_save_without_auto_keeps_the_switch_and_the_markers(make_env):
    env = await make_env()
    await env.login("owner1", "owner")
    r = await env.m.client.put("/api/features/settings", json={"energy": {"enabled": True}, "auto": {"enabled": False}},
                               headers=env.m.headers())
    assert r.status == 200
    r = await env.m.client.put("/api/features/settings", json={"energy": {"enabled": True}}, headers=env.m.headers())
    assert r.status == 200
    auto = env.host.settings["auto"]
    assert auto["enabled"] is False and auto["decided"]["energy"]["by"] == "owner"
    r = await env.m.client.put("/api/features/settings", json={"auto": "on"}, headers=env.m.headers())
    assert r.status == 400


async def test_a_burst_of_first_states_works_the_categories_out_a_few_times_not_once_per_entity(monkeypatch):
    """0.1.123 on the house (2026-11-04): Home Assistant restarting, Mantel reconnected while it had no states yet;
    the ~4500 that followed came one by one, each worked the categories out over every entity, and the event loop spun
    at 100 % for minutes. A burst now reworks them once at its start and once after it."""
    from mantel_server.features import notify as N
    states: dict = {}
    clock = [100.0]
    tasks: list = []

    class Host:
        house = None
        hub = type("Hub", (), {"store": type("Store", (), {"states": states})()})()

        def on(self, feature):
            return True

        def monotonic(self):
            return clock[0]

        def spawn(self, coro):
            task = asyncio.get_running_loop().create_task(coro)
            tasks.append(task)
            return task

    notifier = N.Notifier(Host())
    reworks = []
    monkeypatch.setattr(notifier, "refresh", lambda: reworks.append(clock[0]))
    monkeypatch.setattr(N, "REWORK_EVERY_S", 0.05)
    for i in range(4500):
        eid = f"sensor.s{i}"
        states[eid] = {"s": "on"}
        notifier.on_change({eid})
        clock[0] += 0.001                                       # 4.5 s of house time, all inside the loop's turn
    assert len(reworks) <= 100, f"{len(reworks)} reworks for one burst"
    clock[0] += 1.0
    await asyncio.gather(*tasks)
    assert reworks[-1] == clock[0], "the burst's last first states are worked out after it"
