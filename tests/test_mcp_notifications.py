"""An assistant's notification tools (mcp/tools/notifications.py), through /mcp as a client calls them: every change is the
Settings page's own save, planned first and undone by the call it answers; a test's plan sends nothing. A FICTIONAL house."""
import pytest

from airplay_fakes import FakeScreen
from mantel_server.mcp.tools import all_tools
from test_airplay_out_routes import _paired
from test_cameras_direct import rig  # noqa: F401 -- the fixture
from test_features import DOOR, MOTION, PREFS, change, make_env  # noqa: F401 -- the fixture
from test_mcp import Rpc, make_key, turn_on

ITEM = {"id": "n_door", "entity": DOOR, "when": "on", "title": "", "message": "", "important": True}
SETTINGS = {"notifications": {"enabled": True, "items": [ITEM]}}


async def assistant(m, scopes=None):
    await turn_on(m)
    token, _ = await make_key(m, scopes=scopes)
    return Rpc(m, token)


async def apply(rpc, tool, **args):
    plan, err = await rpc.tool(tool, **args)
    assert not err and plan["planned"] and plan["changes"], plan
    got, err = await rpc.tool(tool, **args, dry_run=False, plan=plan["plan"])
    assert not err and got["applied"], got
    return got


async def undo(rpc, got):
    call = {k: v for k, v in got["changes"][0]["undo"].items() if k not in ("tool", "note")}
    return await apply(rpc, got["changes"][0]["undo"]["tool"], **call)


async def test_a_notification_is_added_changed_and_removed_and_each_is_undone_as_it_says(make_env):  # noqa: F811
    env = await make_env(settings=SETTINGS)
    await env.login("owner1", "owner")
    rpc = await assistant(env.m)

    async def whole(item="n_door"):
        got, err = await rpc.tool("notifications_list", item=item)
        assert not err, got
        return got

    async def ids():
        return [i["id"] for i in (await rpc.tool("notifications_list"))[0]["items"]]
    was = await whole()
    assert was["important"] and was["goes_off_when"] == was["when_choices"]["on"] and was["airplay"] == []
    # a plan writes nothing
    plan, err = await rpc.tool("notification_save", item="n_door", changes={"title": "Somebody's here"})
    assert not err and plan["planned"] and (await whole())["settings"] == was["settings"]
    got = await apply(rpc, "notification_save", item="n_door", changes={"title": "Somebody's here", "tv": True, "cooldown": 60})
    assert got["changes"][0]["undo"] == {"tool": "notification_save", "item": "n_door",
                                         "changes": {"title": "", "tv": False, "cooldown": 0}}
    await undo(rpc, got)
    assert (await whole())["settings"] == was["settings"]
    # added, and its undo takes it away
    got = await apply(rpc, "notification_save", entity=MOTION, changes={"title": "Moving"})
    assert got["result"]["item"]["entity"] == MOTION and len(await ids()) == 2
    await undo(rpc, got)
    assert await ids() == ["n_door"]
    # removed, and its undo adds the same again, under a new id
    got = await apply(rpc, "notification_remove", item="n_door")
    assert got["result"]["removed"] and await ids() == []
    await undo(rpc, got)
    [new] = await ids()
    assert (await whole(new))["settings"] == was["settings"]
    # every screen's choices
    before = (await rpc.tool("notifications_list"))[0]["all_screens"]
    got = await apply(rpc, "notifications_set", changes={"stay": 60})
    assert got["result"]["all_screens"]["stay"] == 60
    await undo(rpc, got)
    assert (await rpc.tool("notifications_list"))[0]["all_screens"] == before


async def test_a_kind_is_added_once_with_its_own_start(make_env):  # noqa: F811
    env = await make_env(settings=SETTINGS)
    await env.login("owner1", "owner")
    rpc = await assistant(env.m)
    off = {c["category"] for c in (await rpc.tool("notifications_list"))[0]["categories_off"]}
    assert "vacuums" in off
    got = await apply(rpc, "notification_save", category="vacuums")
    assert got["result"]["item"]["category"] == "vacuums"
    listed = (await rpc.tool("notifications_list"))[0]
    assert "vacuums" not in {c["category"] for c in listed["categories_off"]} and len(listed["items"]) == 2
    got, err = await rpc.tool("notification_save", category="vacuums")
    assert err and got["fields"] == {"category": "choice"}


@pytest.mark.parametrize("args,code", [
    ({}, "invalid_arguments"), ({"item": "n_door", "entity": MOTION, "changes": {"title": "x"}}, "invalid_arguments"),
    ({"item": "n_door"}, "invalid_arguments"), ({"item": "nope", "changes": {"title": "x"}}, "not_found"),
    ({"item": "n_door", "changes": {"when": "never"}}, "invalid_format"),
    ({"item": "n_door", "changes": {"category": "doors"}}, "invalid_arguments"),
    ({"item": "n_door", "changes": {"airplay": ["s" + "0" * 12]}}, "invalid_arguments")])
async def test_what_a_save_refuses(make_env, args, code):  # noqa: F811
    env = await make_env(settings=SETTINGS)
    await env.login("owner1", "owner")
    got, err = await (await assistant(env.m)).tool("notification_save", **args)
    assert err and got["error"] == code, got


async def test_who_may(make_env):  # noqa: F811
    tools = {t.name: t for t in all_tools()}
    writes = ("notification_save", "notification_remove", "notifications_set", "notification_test")
    assert all(tools[n].write and tools[n].takes_plan and tools[n].needs == "settings" for n in writes)
    env = await make_env(settings=SETTINGS)
    await env.login("owner1", "owner")
    rpc = await assistant(env.m, scopes=["read"])
    names = {t["name"] for t in (await rpc.call("tools/list"))[1]["result"]["tools"]}
    assert {"notifications_list", "airplay_screens"} <= names and not names & set(writes)


async def test_notifications_off_says_so(make_env):  # noqa: F811
    env = await make_env(settings={"notifications": {"enabled": False}})
    await env.login("owner1", "owner")
    got, err = await (await assistant(env.m)).tool("notifications_list")
    assert err and got["error"] in ("not_set_up", "unavailable"), got


async def test_a_tests_plan_sends_nothing_and_says_where_it_would_show(rig, monkeypatch):  # noqa: F811
    from hk_core.notifications import airplay as NA
    r = await rig()
    den = await FakeScreen().start()
    try:
        sender, alerts, host = r.app["airplay_sender"], r.app["airplay_alerts"], r.app["features"]
        monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
        ws = await r.socket("owner1", "owner")
        sid = await _paired(r, ws, den)
        item = {"id": "a1", "entity": "binary_sensor.sink_leak", "when": "on", "only": "always", "cooldown": 0,
                "title": "Mail", "message": "Delivered", "airplay": [sid]}
        host.settings["notifications"]["enabled"] = True
        host.notifier.configure({"options": {}, "items": [item]})
        everywhere = []
        send = host.notifier.send
        monkeypatch.setattr(host.notifier, "send", lambda *a, **k: everywhere.append(a) or send(*a, **k))
        rpc = await assistant(r.env.m)
        for bad in ({}, {"screens": [sid], "everywhere": True}, {"screens": ["s" + "0" * 12]}):
            got, err = await rpc.tool("notification_test", item="a1", **bad)
            assert err and got["error"] == "invalid_arguments", got
        plan, err = await rpc.tool("notification_test", item="a1", everywhere=True)
        assert not err and "every Mantel screen" in plan["result"]["would"]
        plan, err = await rpc.tool("notification_test", item="a1", screens=[sid])
        name = sender.screens.get(sid)["name"]
        assert not err and plan["result"]["would_show_on"] == [name] and plan["result"]["look"] == "black", plan
        assert not everywhere and not alerts.shown and not sender.shows, "a plan shows nothing"
        got, err = await rpc.tool("notification_test", item="a1", screens=[sid], dry_run=False, plan=plan["plan"])
        assert not err and "took" in got["result"]["screens"][0] and not everywhere, got
        # what each screen shows, and why it would be left alone
        got, err = await rpc.tool("airplay_screens")
        assert not err and got["screens"][0]["showing"] == "Mail" and "host" not in got["screens"][0]
        assert got["screens"][0]["left_alone_now"] == "already showing something"
        assert got["recent"][0]["shown_on"] == [name] and not got["recent"][0]["left_alone"]
        # one held by Do Not Disturb is in the list too, with why
        monkeypatch.setattr(NA, "dnd_on", lambda *a: True)
        alerts.on_event({"type": "notification", "title": "Mail", "airplay": [sid]})
        alerts.on_event({"type": "notification", "title": "For no screen", "airplay": []})
        got, _ = await rpc.tool("airplay_screens")
        assert len(got["recent"]) == 2 and got["recent"][0]["left_alone"] == {name: "Do Not Disturb is on"}
        plan, _ = await rpc.tool("notification_test", item="a1", screens=[sid])
        assert plan["result"]["left"] == {name: "Do Not Disturb is on"}
        await ws.close()
    finally:
        await sender.close()
        await den.close()
