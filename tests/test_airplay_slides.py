"""WALK-IN SLIDES on paired AirPlay screens (features/airplay_slides.py), on the direct cameras' rig with fake screens: somebody
walks into an empty room and one shows, an alert takes the screen from it, closed there it stays away. A FICTIONAL house."""
from __future__ import annotations

import asyncio
import io
from contextlib import asynccontextmanager

import pytest

from airplay_fakes import FakeScreen
from hk_core import walk_in as W
from mantel_server.cameras import alert_video, slide_card, tv_card
from mantel_server.pages.feature_pages import PageError
from test_airplay_out_camera import _address, _until
from test_airplay_out_routes import _paired
from test_cameras_direct import rig  # noqa: F401 -- the fixture
from test_mcp_notifications import apply, assistant, undo

SENSOR = "binary_sensor.den_occupancy"
CARD = {"slide": "weather", "title": "Weather", "time": "7:42 AM", "temp": "46°", "sky": "part", "words": "Partly Cloudy",
        "span": "High 58°, low 39°", "note": "Rain from 3 PM", "hours": [{"at": "9 AM", "sky": "sun", "temp": "49°"}] * 4}
DAYS = {"slide": "days", "title": "Days Until", "time": "7:42 AM", "count": "12 days", "name": "Beach Trip",
        "date": "Wednesday, January 13", "then": {"name": "Emma’s Birthday", "count": "31 days"}}
ENERGY = {"slide": "energy", "title": "Energy Today", "time": "8:30 PM", "note": "18% less than usual", "tone": "less",
          "line": "House battery 86%", "rings": [
              {"key": "energy", "name": "Energy", "amount": "41", "unit": "kWh", "share": 0.82, "by_now": 0.9},
              {"key": "cost", "name": "Cost", "amount": "$5.74", "unit": "", "share": 1.2, "by_now": None}]}


@asynccontextmanager
async def _den(rig, monkeypatch):  # noqa: F811
    """(the rig, the slides, the screen, its id, see(state): its room's sensor says so, clock: seconds)."""
    r = await rig()
    den, host, slides = await FakeScreen().start(), r.app["features"], r.app["airplay_slides"]
    sender = r.app["airplay_sender"]
    monkeypatch.setattr(sender, "_base", lambda: "https://house.example")
    ws = await r.socket("owner1", "owner")
    sid = await _paired(r, ws, den)
    clock = [10_000.0]
    monkeypatch.setattr(host.hooks, "monotonic", lambda: clock[0])
    monkeypatch.setattr(slides, "_read_all", lambda: asyncio.sleep(0))
    for kind, card in (("weather", CARD), ("days", DAYS), ("energy", None)):
        monkeypatch.setattr(slides, "_" + kind, lambda card=card: card)
    host.settings["live_tv"]["slides"] = W.setting({sid: {"on": True, "sensor": SENSOR, "from": "00:00", "to": "00:00"}})

    def see(state, after=0.0):
        clock[0] += after
        r.app["hub"].store.apply_event({"a": {SENSOR: {"s": state, "a": {"device_class": "occupancy"}}}})
        host.on_change({SENSOR})
    try:
        yield r, slides, den, sid, see, clock
    finally:
        await ws.close()
        await sender.close()
        await den.close()


async def test_a_slide_as_somebody_walks_in_and_then_none_for_a_while(rig, monkeypatch):  # noqa: F811
    async with _den(rig, monkeypatch) as (r, slides, den, sid, see, clock):
        sender = r.app["airplay_sender"]
        see("on")
        see("off", 5)
        see("on", 60)                                          # back within two minutes: they never left
        await asyncio.sleep(0)
        assert not slides.shown and not slides.coming
        see("off", 5)
        see("on", 300)
        await _until(lambda: slides.shown)
        assert slides.shown[0]["slide"] == "weather" and "took" in slides.shown[0], slides.shown
        assert sender.shows[sid][1]["slide"] == "weather" and sender.playing(sid) is None
        assert 0 < sender._limits[sid].when() - asyncio.get_running_loop().time() <= 15
        r.env.m.forget_cookies()
        got = await r.env.m.client.get(_address(den).removeprefix("https://house.example"))
        assert got.status == 200 and "0.ts" in await got.text()
        [row] = [x for x in r.app["audit"].rows() if x["action"] == "airplay.slide.play"]
        assert "weather" in str(dict(row))
        # its time is up: that is nobody closing it
        sender._too_long(sid, sender.shows[sid][0])
        await _until(lambda: not sender.shows)
        await asyncio.sleep(0)
        assert not slides.closed
        # in and out again: one every 15 minutes, and then the next one's turn
        see("off", 5)
        see("on", 200)
        await _until(lambda: len(slides.shown) == 2)
        assert slides.shown[1]["left"] == "one was shown in the last 15 minutes" and not sender.shows
        see("off", 5)
        see("on", 1000)
        await _until(lambda: len(slides.shown) == 3)
        assert slides.shown[2]["slide"] == "days"
        # one with nothing to say is passed over
        assert slides.card(["energy", "weather"])["slide"] == "weather" and slides.turns == ["weather", "days"]


async def test_one_turn_for_the_house(rig, monkeypatch):  # noqa: F811
    """2027-01-01: each screen had a turn of its own, so they ran in step and every room showed the same slide."""
    async with _den(rig, monkeypatch) as (r, slides, den, sid, see, clock):
        monkeypatch.setattr(slides, "_energy", lambda: ENERGY)
        gate, sent = asyncio.Event(), []

        async def play(sid, card, seconds):
            sent.append((sid, card["slide"]))
            await gate.wait()
            slides.last[sid] = card["slide"]
            return {"took": 0.1} if sid != "broken" else {"error": "ConnectionError"}
        monkeypatch.setattr(slides, "_play", play)
        every = list(W.SLIDES)
        # two rooms walked into at once, the first still being drawn: two slides
        both = asyncio.gather(slides.show("hall", every, 15), slides.show("den", every, 15))
        await _until(lambda: len(sent) == 2)
        gate.set()
        await both
        assert sorted(k for _, k in sent) == ["days", "weather"] and {s for s, _ in sent} == {"hall", "den"}
        # the next room has the third; one that never reached its screen gives its turn to the next
        assert "error" in await slides.show("broken", every, 15) and "took" in await slides.show("loft", every, 15)
        assert sent[2:] == [("broken", "energy"), ("loft", "energy")] and slides.turns[-1] == "energy"
        # round again: the house's oldest, but never the one this screen showed last
        await slides.show("hall", every, 15)
        assert sent[-1] == ("hall", dict(sent[:2])["den"])


async def test_closed_there_none_shows_for_an_hour(rig, monkeypatch):  # noqa: F811
    async with _den(rig, monkeypatch) as (r, slides, den, sid, see, clock):
        see("off")
        see("on", 300)
        await _until(lambda: slides.shown)
        den.stop()                                             # the screen's own X
        await _until(lambda: slides.closed)
        see("off", 5)
        see("on", 3000)
        await _until(lambda: len(slides.shown) == 2)
        assert slides.shown[1]["left"] == "a slide was closed there in the last hour"
        # someone asks for it: shown all the same, and paused on the screen's remote is closed too
        got = await slides.show_now(sid, "days")
        assert got["slide"] == "days" and "took" in got
        slides.closed.clear()
        show = r.app["airplay_sender"].shows[sid][0]
        show.paused = True
        await show.stop()
        await _until(lambda: slides.closed)


async def test_everything_else_comes_first(rig, monkeypatch):  # noqa: F811
    from hk_core.house import State
    from mantel_server.features import airplay_slides as S
    async with _den(rig, monkeypatch) as (r, slides, den, sid, see, clock):
        sender, alerts, n = r.app["airplay_sender"], r.app["airplay_alerts"], r.app["features"].notifier
        one = slides.settings[sid]
        # an alert takes the screen from a slide at once, and that is nobody closing it
        assert "took" in await slides.show_now(sid, None)
        show = sender.shows[sid][0]
        # (its speaker says it plays: that is the slide itself, 2027-01-01: a lock's alert was left out for it)
        monkeypatch.setattr(alerts, "speaker", lambda name: "media_player.den")
        r.app["hub"].store.apply_event({"a": {"media_player.den": {"s": "playing", "a": {}}}})
        assert r.app["features"].house.state("media_player.den").state == "playing"
        assert alerts.why_not(sid) is None is alerts.why_not(sid, "camera") and slides.why_not(sid) == "already showing something"
        mail = {"id": "a1", "entity": "binary_sensor.mailbox", "when": "on", "only": "always", "cooldown": 0, "title": "Mail",
                "message": "Delivered", "airplay": [sid]}
        n.configure({"options": {}, "items": [mail]})
        n.deliver(mail, State("binary_sensor.mailbox", "on", {}), "binary_sensor.mailbox")
        await _until(lambda: alerts.shown)
        assert show.ended.is_set() and sender.shows[sid][1]["alert"] == "Mail" and not slides.closed
        r.app["hub"].store.apply_event({"c": {"media_player.den": {"+": {"s": "idle"}}}})
        # the alert shows: no slide over it, asked for or not
        assert slides.why_not(sid, {**one, "every": 0}) == "already showing something" == (await slides.show_now(sid, None))["left"]
        await sender.shows[sid][0].stop()
        # an alert that comes as a slide is being drawn has the screen: the slide gives up
        svg = alerts.svg

        async def slow(*a):
            alerts.busy.add(sid)
            return await svg(*a)
        monkeypatch.setattr(alerts, "svg", slow)
        assert (await slides.show_now(sid, None))["left"] == "already showing something" and not sender.shows
        alerts.busy.clear()
        # music, Do Not Disturb (whoever asks), its hours
        monkeypatch.setattr(alerts, "why_not", lambda sid, look="black": "music is playing")
        assert slides.why_not(sid) == "music is playing"
        monkeypatch.setattr(S, "dnd_on", lambda *a: True)
        assert (await slides.show_now(sid, None))["left"] == "Do Not Disturb is on" == slides.why_not(sid, one)
        monkeypatch.setattr(S, "dnd_on", lambda *a: False)
        monkeypatch.setattr(W, "open_now", lambda *a: False)
        assert slides.why_not(sid, one) == "outside its hours"


async def test_what_they_say_is_the_houses_own(rig, monkeypatch):  # noqa: F811
    from mantel_server.apps import app_api
    r = await rig()
    slides, host, store = r.app["airplay_slides"], r.app["features"], r.app["hub"].store
    store.apply_event({"a": {"weather.home": {"s": "sunny", "a": {"temperature": 50}}, "sensor.pack": {"s": "71", "a": {}}}})
    asked = []

    class Proxy:
        async def subscribe(self, msg, on_event):
            asked.append(msg["forecast_type"])
            on_event({"forecast": [{"datetime": slides._local().isoformat(), "condition": "sunny", "temperature": 58, "templow": 39}]})
            return 7

        async def unsubscribe(self, handle):
            asked.append(handle)

        async def close(self):
            pass

        async def request(self, msg):
            return {"energy_sources": [{"type": "battery", "stat_soc": "sensor.pack"}]}

        async def get_calendar_events(self, cal, start, end):
            return [{"summary": "Beach Trip", "start": {"date": W.window(slides._local(), {})[1].date().replace(day=1).isoformat()}}]

    async def rings(app, plan, proxy, prefs):
        return [{"key": "energy", "name": "Energy", "value": 41.0, "usual": 50.0, "by_now": 1.0, "unit": "kWh"}]
    monkeypatch.setattr(r.app["hub"], "readproxy", Proxy())
    monkeypatch.setattr(app_api, "energy_rings", rings)
    monkeypatch.setattr("mantel_server.apps.app_today.calendar_ids", lambda app: ["calendar.family"])
    monkeypatch.setattr(host, "on", lambda piece: True)
    host.energy_cache = {"total": {}}
    await slides._ready()
    got = slides.card(["weather"])
    assert got["temp"] == "50°" and got["span"] == "High 58°, low 39°" and sorted(map(str, asked)) == ["7", "7", "daily", "hourly"]
    assert slides.card(["energy"])["line"] == "House battery 71%"
    assert "Beach Trip" in str(slides.kept["events"]) and slides.card(["days"])["slide"] == "days"
    # read once for all of them; one that fails leaves the others, and what was read before
    assert len(asked) == 4
    async def refused(*a):
        raise ConnectionError
    before = dict(slides.kept)
    monkeypatch.setattr(app_api, "energy_rings", refused)
    monkeypatch.setattr(Proxy, "subscribe", refused)
    await slides._read_all()
    assert slides.kept["energy"] == before["energy"] and slides.kept["forecast"] == before["forecast"]
    assert slides.kept["events"][0] > before["events"][0]
    # and is no use once it is too old: the weather says what it is now, the energy nothing
    clock = host.monotonic() + 4 * 3600
    monkeypatch.setattr(host.hooks, "monotonic", lambda: clock)
    assert slides._weather()["span"] == "" and slides._energy() is None


async def test_each_screens_own_setting_from_the_page_and_an_assistant(rig, monkeypatch):  # noqa: F811
    async with _den(rig, monkeypatch) as (r, slides, den, sid, see, clock):
        host = r.app["features"]
        host.settings["live_tv"].update(slides={}, tuner="192.0.2.9")
        see("off")
        pages = host.pages
        page = pages.tv_page()["slides"]
        assert page["screens"][sid]["on"] is False and page["screens"][sid]["suggested"] == SENSOR
        assert SENSOR in [s["entity"] for s in page["sensors"]]
        # turned on, Mantel finds the room's sensor by the screen's name; one key at a time, the rest as they were
        piece = {**host.settings["live_tv"]}
        pages._tv(piece, {"slides": {sid: {"on": True}}})
        assert piece["slides"][sid] == {**W.DEFAULTS, "on": True, "sensor": SENSOR}
        for bad, words in (({sid: {"every": 1}}, "minutes"), ({"s" + "0" * 12: {"on": True}}, "paired"), ({}, "slide"), ("x", "slide")):
            with pytest.raises(PageError) as exc:
                pages._tv({**piece}, {"slides": bad})
            assert words in exc.value.fields["slides"], bad
        rpc = await assistant(r.env.m)
        got = await apply(rpc, "walk_in_slides_set", screen=sid, changes={"on": True, "every": 30, "slides": ["weather", "energy"]})
        assert got["result"]["settings"]["sensor"] == SENSOR and host.settings["live_tv"]["slides"][sid]["every"] == 30
        listed, err = await rpc.tool("walk_in_slides")
        assert not err and listed["screens"][0]["settings"]["slides"] == ["weather", "energy"], listed
        plan, err = await rpc.tool("walk_in_slide_show", screen=sid, slide="weather")
        assert not err and plan["result"] == {"would_show": True, "left": None} and not slides.shown, plan
        got_, err = await rpc.tool("walk_in_slide_show", screen=sid, slide="weather", dry_run=False, plan=plan["plan"])
        assert not err and "took" in got_["result"] and slides.shown[0]["slide"] == "weather", got_
        await undo(rpc, got)
        assert host.settings["live_tv"]["slides"][sid] == W.DEFAULTS
        # Camera Sound: every screen's, low until it is changed, from the page or an assistant
        alerts = r.app["airplay_alerts"]
        assert pages.tv_page()["camera_sound"] == "low" and 0 < alerts.camera_loud() < 0.2
        with pytest.raises(PageError) as exc:
            pages._tv({**piece}, {"camera_sound": "loud"})
        assert "Medium" in exc.value.fields["camera_sound"]
        got = await apply(rpc, "camera_sound_set", level="off")
        assert got["result"] == {"camera_sound": "off"} and alerts.camera_loud() == 0
        listed, err = await rpc.tool("airplay_screens")
        assert not err and listed["camera_sound"] == "off"
        await undo(rpc, got)
        assert alerts.camera_sound == "low"
        for tool, args in (("walk_in_slides_set", {"changes": {"on": True}}), ("walk_in_slide_show", {})):
            bad, err = await rpc.tool(tool, screen="s" + "0" * 12, **args)
            assert err and bad["error"] == "not_found"


@pytest.mark.parametrize("card", [CARD, DAYS, ENERGY, {**CARD, "hours": [], "note": "", "span": "", "temp": "-14°"},
                                  {**DAYS, "count": "Tomorrow", "then": None, "name": "Grandma <&> Grandpa’s Fiftieth Anniversary Party"},
                                  {**DAYS, "count": "120 days"}, {**ENERGY, "note": "", "line": "", "rings": ENERGY["rings"][:1]}])
def test_each_slide_draws_and_nothing_runs_off_its_edges(card):
    from PIL import Image
    fonts = tv_card.Fonts(None, None)
    fonts.refresh()
    im = Image.open(io.BytesIO(alert_video._png(slide_card.svg(card, fonts), fonts.files, fonts.family))).convert("L")
    assert im.size == (1080, 1080)
    # words are near white: none of them in the outer 16 points (the gradient under Days Until is darker)
    edge = 32
    for box in ((0, 0, edge, 1080), (1080 - edge, 0, 1080, 1080), (0, 0, 1080, edge), (0, 1080 - edge, 1080, 1080)):
        assert im.crop(box).getextrema()[1] < 150, (card["slide"], box)
