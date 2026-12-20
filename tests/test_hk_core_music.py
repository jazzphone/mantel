"""hk_core.music against a fake House: the music engine's decisions run once here, for every host.

The HA build runs the same code through hosts/ha's HaHouse (tests/py/test_feature_music_*.py),
with HA's state machine, registries and its media players behind it. Nothing here sends
anything: the fake House refuses every service call, and Keep Playlists Ready talks to a fake
Music Assistant client that only answers.
"""
import asyncio

import pytest

from hk_core.house import Device, Entity, Floor, State
from hk_core.music import announcements as A, checks, engine as E, groups as G, queue, settings as S
from hk_core.music.config import Item, MusicConfig
from hk_core.music.const import (
    CONF_ANNOUNCE_ROOMS, CONF_HOMES, CONF_KEEP_READY, CONF_LEADERS, CONF_ORDER, CONF_SPEAKERS, CONF_VOLUME,
    SUB_PLAYLIST, SUB_PRESET,
    WARM_EVERY, WARM_GAP, WARM_QUIET, WARM_RETRY, WARM_SLOW_PAGE,
)
from hk_core.music.warm import Warmer

K, LR, OFF, LOFT, EXTRA = (f"media_player.{r}" for r in ("kitchen", "living_room", "office", "loft", "extra"))
ROOMS = [K, LR, OFF, LOFT, EXTRA]
DOWNG, EVERY = "media_player.downstairs_group", "media_player.everywhere_group"
DOWN = [K, LR]


class FakeHouse:
    """States, registries, areas and floors -- and no way to change anything."""

    def __init__(self):
        self._states = {}
        self._entities = {}
        self._devices = {}
        self._areas = {}            # area id -> (name, floor id)
        self._floors = {}           # floor id -> Floor
        self.calls = []

    def set(self, entity_id, state="idle", **attrs):
        old = self._states.get(entity_id)
        base = dict(old.attributes) if old else {}
        base.update(attrs)
        self._states[entity_id] = State(entity_id, state, base)

    def group(self, leader, others):
        gm = [leader] + [m for m in others if m != leader]
        for m in gm:
            self.set(m, self.state(m).state if self.state(m) else "idle", group_members=gm)

    def state(self, entity_id):
        return self._states.get(entity_id)

    def states(self, domain=None):
        return [s for s in self._states.values() if domain is None or s.domain == domain]

    def entity(self, entity_id):
        return self._entities.get(entity_id)

    def entities(self, domain=None):
        return [e for e in self._entities.values() if domain is None or e.domain == domain]

    def device(self, device_id):
        return self._devices.get(device_id)

    def device_entities(self, device_id):
        return [e for e in self._entities.values() if e.device_id == device_id]

    def area_ids(self):
        return set(self._areas)

    def area_name(self, area_id):
        a = self._areas.get(area_id)
        return a[0] if a else None

    def area_floor(self, area_id):
        a = self._areas.get(area_id)
        return self._floors.get(a[1]) if a and a[1] else None

    def local_time(self, when=None):
        raise AssertionError("the music rules never ask the time of the house")

    async def call_service(self, *a, **kw):
        self.calls.append((a, kw))
        raise AssertionError("the music rules never call a service")


def preset(key, name, group, members):
    return Item(SUB_PRESET, key, name, {"name": name, "group": group, "members": list(members)})


def playlist(key, name, items, order=0, chooser=None, icon=None):
    data = {"name": name, "items": list(items), "order": order}
    if chooser:
        data["chooser"] = chooser
    if icon:
        data["icon"] = icon
    return Item(SUB_PLAYLIST, key, f"{chooser} · {name}" if chooser else name, data)


ITEMS = [
    preset("p_down", "Downstairs", DOWNG, DOWN),
    preset("p_every", "Everywhere", EVERY, ROOMS),
    playlist("pl_country", "Country", ["library://playlist/124", "library://playlist/150"], order=20),
    playlist("pl_fav", "Favorites", ["library://playlist/147"], order=10),
    playlist("pl_80s", "1980s", ["library://playlist/148"], order=30, chooser="Decades"),
    playlist("pl_90s", "1990s", ["library://playlist/155"], order=40, chooser="Decades"),
    playlist("pl_empty", "Empty", [], order=50),
]


@pytest.fixture
def house():
    h = FakeHouse()
    for r in ROOMS:
        h.set(r, "idle", group_members=[], volume_level=0.2, friendly_name=r.split(".")[1].title())
    for g in (DOWNG, EVERY):
        h.set(g, "idle", group_members=None)
    # the Kitchen is in an area on the main floor (through its device); the Office in an area
    # upstairs; the Loft in an area on no floor; the others in none
    h._floors = {"main": Floor("main", "Main Floor", 1), "up": Floor("up", "Upstairs", 2)}
    h._areas = {"kitchen": ("Kitchen", "main"), "office": ("Study", "up"), "loft": ("Loft Room", None)}
    h._devices = {"dev_k": Device("dev_k", "kitchen")}
    h._entities = {K: Entity(K, device_id="dev_k"), OFF: Entity(OFF, area_id="office"),
                   LOFT: Entity(LOFT, area_id="loft")}
    return h


@pytest.fixture
def cfg(house):
    opts = {CONF_SPEAKERS: list(ROOMS), CONF_VOLUME: 0.35, CONF_HOMES: {"u1": OFF, "u2": "media_player.gone"}}
    return MusicConfig.build(house, opts, ITEMS, library_entry="ma1")


# ------------------------------------------------------------- the configuration
def test_rooms_are_named_and_floored_from_the_house(cfg):
    names = {r.entity: (r.name, r.floor) for r in cfg.rooms}
    assert names[K] == ("Kitchen", "Main Floor"), "through its device's area"
    assert names[OFF] == ("Study", "Upstairs"), "its area's name, not its own"
    assert names[LOFT] == ("Loft Room", None)
    assert names[LR] == ("Living_Room", None), "no area: its friendly name"
    # floors in level order, then the order they were picked; no floor last
    assert cfg.room_ids == [K, OFF, LR, LOFT, EXTRA]


def test_two_speakers_in_one_room_are_each_named_by_their_own_name(house):
    # (the owner, 2026-12-20: a HomePod and a HomeView in the Loft read as one speaker listed twice) -- a name more than one
    # speaker has is each one's own; a room's only speaker keeps its room's name
    house.set(EXTRA, "idle", friendly_name="Loft Room HomeView")
    house._entities[EXTRA] = Entity(EXTRA, area_id="loft")
    house.set(LOFT, "idle", friendly_name="Loft Room HomePod")
    cfg = MusicConfig.build(house, {CONF_SPEAKERS: list(ROOMS)}, ITEMS)
    names = {r.entity: r.name for r in cfg.rooms}
    assert names[LOFT] == "Loft Room HomePod" and names[EXTRA] == "Loft Room HomeView"
    assert names[K] == "Kitchen" and names[OFF] == "Study"
    assert {s["entity"]: s["name"] for s in cfg.as_client(None)["speakers"] if "members" not in s}[EXTRA] == "Loft Room HomeView"


def test_presets_widest_first_playlists_in_order(cfg):
    assert [p.name for p in cfg.presets] == ["Everywhere", "Downstairs"]
    assert [p.name for p in cfg.playlists] == ["Favorites", "Country", "1980s", "1990s", "Empty"]
    # A PRESET IS ITS ROOMS: the group saved with it (before presets were Mantel's own) is no player of its
    down = cfg.presets[1]
    assert down.members == DOWN and down.group is None and down.id == "preset:p_down"
    assert cfg.players() == cfg.room_ids
    assert cfg.name_of(down.id) == "Downstairs" and cfg.name_of(DOWNG) == DOWNG
    assert cfg.name_of("media_player.tv") == "media_player.tv"
    speakers = cfg.as_client(None)["speakers"]
    assert speakers[1] == {"name": "Downstairs", "entity": "preset:p_down", "members": DOWN}


def test_a_screen_gets_floors_choosers_and_only_its_own_real_home(cfg):
    c = cfg.as_client("u1")
    assert c["configured"] and c["library_entry"] == "ma1" and c["volume"] == 0.35
    assert [f["name"] for f in c["floors"]] == ["Main Floor", "Upstairs", "Other"]
    assert c["playlists"][2] == {"name": "Decades", "icon": "mdi:playlist-music", "options": [
        {"name": "1980s", "key": "pl_80s", "uris": ["library://playlist/148"]},
        {"name": "1990s", "key": "pl_90s", "uris": ["library://playlist/155"]}]}
    assert c["home"] == OFF
    assert cfg.as_client("u2")["home"] is None, "a home room that is no longer a speaker"
    assert cfg.as_client(None)["home"] is None


# ------------------------------------------------------------- refusals
def test_refusals_answer_before_anything_is_sent(house, cfg):
    def msg(rooms, key="pl_fav"):
        return E.check_play(house, cfg, rooms, key)[0]["message"]
    assert "at least one" in msg([])
    assert "twice" in msg([OFF, OFF])
    assert "knows" in msg(["media_player.tv"])
    house.set(LOFT, "unavailable")
    assert msg([LOFT]) == "Loft Room is unavailable right now."
    assert "no playlist" in msg([OFF], "nope") and "no playlist" in msg([OFF], "pl_empty")
    fail, pl = E.check_play(house, cfg, [OFF], "pl_country")
    assert fail is None and pl.name == "Country"
    assert house.calls == []


def test_a_preset_plays_as_its_rooms(house, cfg):
    """No Music Assistant group plays a preset: a sync group cannot pause, so a pause stopped the music and broke
    the group up (2026-11-01). Its rooms are joined under the first of them, as any pick is."""
    assert E.play_rooms(house, cfg, [LR, K]) == (None, None, [LR, K])
    house.set(DOWNG, "unavailable")
    assert E.play_rooms(house, cfg, DOWN) == (None, None, DOWN), "its old group's state is nothing to it"
    target, found, way = E.play_target(house, cfg, DOWN, None, DOWN)
    assert target == K and found is None and way == [] and E.needs_join(DOWN, None, None)


def test_a_link_gone_from_the_library_is_found(cfg):
    pl = cfg.playlist("pl_country")
    wanted = E.library_links(pl.items + ["apple_music://playlist/x"])
    assert wanted == pl.items
    assert E.missing(wanted, [{"uri": "library://playlist/124"}]) == ["library://playlist/150"]
    assert "no longer in the music library" in E.gone_from_library(pl)["message"]


# ------------------------------------------------------------- grouping
def test_what_is_in_the_way_and_nothing_wider(house, cfg):
    house.group(K, [LR])                    # somebody's music elsewhere
    assert E.in_the_way(house, cfg, [OFF, LOFT]) == []
    house.group(OFF, [EXTRA])
    assert sorted(E.in_the_way(house, cfg, [OFF, LOFT])) == sorted([OFF, EXTRA])
    # a group that is to be left standing (a virtual pair's own) is not in the way
    house.group(K, [LR])
    assert E.in_the_way(house, cfg, DOWN, keep=set(DOWN)) == []
    assert E.entangled(house, cfg, [OFF]) == {OFF, EXTRA}


def test_a_group_playing_on_in_rooms_not_picked_keeps_its_music(house, cfg):
    house.group(LR, [K])
    house.set(LR, "playing")
    way = E.in_the_way(house, cfg, [K, OFF])
    assert E.split(house, cfg, way, {K, OFF}) == [(LR, [LR], [LR, K])]
    house.set(LR, "idle")
    assert E.split(house, cfg, way, {K, OFF}) == [], "not playing: simply released"


def test_who_leads_is_the_live_group_whatever_the_tap_order(house, cfg):
    house.group(OFF, [LOFT])
    target, found, way = E.play_target(house, cfg, [LOFT, OFF], None, [LOFT, OFF])
    assert (target, found, way) == (OFF, [OFF, LOFT], [])
    assert not E.needs_join([LOFT, OFF], None, found)
    target, found, way = E.play_target(house, cfg, [EXTRA, K], None, [EXTRA, K])
    assert target == EXTRA and found is None and E.needs_join([EXTRA, K], None, found)


def _leading(house, leaders=(), announce=()):
    opts = {CONF_SPEAKERS: list(ROOMS), CONF_VOLUME: 0.35, CONF_LEADERS: list(leaders),
            CONF_ANNOUNCE_ROOMS: list(announce)}
    return MusicConfig.build(house, opts, ITEMS)


def test_who_leads_a_new_pick_is_the_houses_choice_not_the_first_room_sent(house):
    """2026-11-02: eleven HomePods were joined under a bedroom's HomePod, first alphabetically, and Home Assistant's
    announcements to it (a bedtime reminder, a door reminder) played in every room: Music Assistant plays an
    announcement to a sync leader on its whole group."""
    # nothing set: the first room sent, as before
    assert E.play_target(house, _leading(house), [LOFT, K, OFF], None, [LOFT, K, OFF])[0] == LOFT
    # an announcement room leads only when no other room picked can
    cfg = _leading(house, announce=[LOFT])
    assert cfg.leader_of([LOFT, K, OFF]) == K
    assert E.play_target(house, cfg, [LOFT, K, OFF], None, [LOFT, K, OFF])[0] == K
    assert E.play_target(house, cfg, [LOFT], None, [LOFT])[0] == LOFT, "alone it plays where it is"
    cfg = _leading(house, announce=[LOFT, K])
    assert cfg.leader_of([LOFT, K]) == LOFT, "every room picked an announcement room: the first"
    # the house's leaders, best first, whatever the order the rooms came in (a preset's, tap order, A to Z)
    cfg = _leading(house, leaders=[LR, K], announce=[LOFT])
    assert E.play_target(house, cfg, [LOFT, OFF, K, LR], None, [LOFT, OFF, K, LR])[0] == LR
    assert E.play_target(house, cfg, [LOFT, OFF, K], None, [LOFT, OFF, K])[0] == K
    assert E.play_target(house, cfg, [LOFT, OFF], None, [LOFT, OFF])[0] == OFF
    # the screens' rule is the same one (hkMusic.leader)
    assert cfg.as_client(None)["leaders"] == [LR, K] and cfg.as_client(None)["announce_rooms"] == [LOFT]
    # a speaker that is no room leads nothing
    assert _leading(house, leaders=["media_player.gone", K]).leaders == [K]


def test_a_room_already_playing_keeps_leading_unless_it_is_announced_to(house):
    cfg = _leading(house, leaders=[LR], announce=[LOFT])
    house.set(OFF, "playing")
    assert E.play_target(house, cfg, [K, LR, OFF], None, [K, LR, OFF])[0] == OFF, "playing: the others join it"
    house.set(OFF, "paused")
    assert E.lead(house, cfg, [K, LR, OFF]) == OFF, "paused is still its music"
    house.set(OFF, "idle")
    # leading a group that also holds a room not picked: that group keeps its music there (split); no reason to lead
    house.group(OFF, [EXTRA])
    house.set(OFF, "playing")
    assert E.lead(house, cfg, [K, LR, OFF]) == LR
    # leading only rooms of the pick: it leads them all
    assert E.lead(house, cfg, [K, LR, OFF, EXTRA]) == OFF
    house.group(OFF, [OFF])
    house.set(EXTRA, "idle", group_members=[])
    house.set(OFF, "idle")
    # an announcement room playing does not lead others
    house.set(LOFT, "playing")
    assert E.lead(house, cfg, [LOFT, K, LR]) == LR


def test_a_live_group_an_announcement_room_leads_is_joined_again_under_another(house):
    cfg = _leading(house, leaders=[K], announce=[LOFT])
    house.group(LOFT, [K, LR])                          # what was left standing on 2026-11-02
    target, found, way = E.play_target(house, cfg, [K, LR, LOFT], None, [K, LR, LOFT])
    assert target == K and found is None and sorted(way) == sorted([K, LR, LOFT])
    assert E.needs_join([K, LR, LOFT], None, found)
    # a live group led by any other room is kept as it is
    house.group(LR, [K, LOFT])
    target, found, way = E.play_target(house, cfg, [K, LR, LOFT], None, [K, LR, LOFT])
    assert (target, found, way) == (LR, [LR, K, LOFT], [])


def test_a_move_leads_from_the_houses_choice_and_an_announcement_room_hands_its_music_on(house):
    cfg = _leading(house, leaders=[LR], announce=[LOFT])
    house.set(OFF, "playing", media_content_id="q1")
    assert E.move_plan(house, [K, LOFT, LR], OFF, None, cfg) == (LR, [K, LOFT], False), "the queue moves to a leader"
    assert E.move_plan(house, [K, LOFT, OFF], OFF, None, cfg) == (OFF, [K, LOFT], True), "playing: the others join it"
    house.set(OFF, "idle")
    # music on an announcement room alone, rooms added: its queue moves to the room that leads, and it joins there
    house.set(LOFT, "playing", media_content_id="q2")
    assert E.move_plan(house, [LOFT, K, LR], LOFT, None, cfg) == (LR, [LOFT, K], False)
    assert E.move_plan(house, [LOFT, K], LOFT, None, cfg) == (K, [LOFT], False)
    assert E.stale(house, cfg, [LOFT, K], K, LOFT) == []
    assert E.move_plan(house, [LOFT], LOFT, None, cfg)[0] == LOFT
    # ...but a group it already leads (formed before) is not pulled apart by adding a room
    house.group(LOFT, [K])
    assert E.move_plan(house, [LOFT, K, LR], LOFT, None, cfg) == (LOFT, [K, LR], True)


def test_the_leader_settings_are_speakers_in_order(house):
    players = set(ROOMS)
    opts = {CONF_SPEAKERS: [K, LR, OFF], CONF_VOLUME: 0.35, CONF_HOMES: {}}
    new, errors = S.apply(opts, {CONF_LEADERS: [LR, K, LR], CONF_ANNOUNCE_ROOMS: [OFF]}, players)
    assert errors == {} and new[CONF_LEADERS] == [LR, K] and new[CONF_ANNOUNCE_ROOMS] == [OFF]
    _, errors = S.apply(opts, {CONF_LEADERS: [LOFT], CONF_ANNOUNCE_ROOMS: "x"}, players)
    assert errors == {CONF_LEADERS: S.MSG["rooms"], CONF_ANNOUNCE_ROOMS: S.MSG["list"]}
    # a room that is no longer a speaker leads nothing and is no announcement room
    gone, errors = S.apply(new, {CONF_SPEAKERS: [K, LR]}, players)
    assert errors == {} and gone[CONF_LEADERS] == [LR, K] and gone[CONF_ANNOUNCE_ROOMS] == []


# ------------------------------------------------------------- moving music
def test_transfer_refusals(house, cfg):
    assert "not playing" in E.check_transfer(house, cfg, [LOFT], OFF)[0]["message"]
    house.set(OFF, "playing")
    assert E.check_transfer(house, cfg, [OFF], OFF)[0]["message"] == "The music is already there."
    assert "knows" in E.check_transfer(house, cfg, [LOFT], "media_player.tv")[0]["message"]
    house.set(DOWNG, "playing")
    assert "knows" in E.check_transfer(house, cfg, DOWN, DOWNG)[0]["message"], "a Music Assistant group is no room"
    # the leader alone, while it leads a group: let the others go
    house.group(OFF, [LOFT])
    assert E.check_transfer(house, cfg, [OFF], OFF) == (None, None)



def test_no_room_is_added_to_or_moved_from_music_that_isnt_music_assistants(house, cfg):
    # 2026-11-25: Update on the Play Music page joined every room under a HomeView playing its own Music app; Music
    # Assistant can't send that music anywhere, so the rooms showed playing and were silent.
    house.set(OFF, "playing", app_id="com.apple.sonic.music", source="Music",
              media_content_id="apple-device://ap0001/snHome::STREAM")
    fail, _ = E.check_transfer(house, cfg, [OFF, LOFT], OFF)
    assert fail is not None and "isn't Music Assistant's" in fail["message"], fail
    assert "own AirPlay menu" in fail["message"], fail
    assert E.check_transfer(house, cfg, [LOFT], OFF)[0] is not None, "nor moved"
    # letting rooms go still works: the rooms it was joined to are freed, it keeps playing
    house.group(OFF, [LOFT, EXTRA])
    assert E.check_transfer(house, cfg, [OFF, LOFT], OFF) == (None, None)
    assert E.check_transfer(house, cfg, [OFF], OFF) == (None, None)
    # AirPlay from an iPhone: changed on that device
    house.set(K, "playing", app_id="com.apple.TVAirPlay", media_content_id="apple-device://ap0009/snPhone::STREAM")
    fail, _ = E.check_transfer(house, cfg, [K, LR], K)
    assert fail["message"] == "AirPlay isn't Music Assistant's: change its speakers on the device that sends it.", fail
    # Music Assistant's own music moves as before
    house.set(LR, "playing", app_id="music_assistant", media_content_id="apple_music://track/1")
    assert E.check_transfer(house, cfg, [LR, EXTRA], LR) == (None, None)


def test_a_move_plans_its_leader_and_what_it_leaves_behind(house, cfg):
    house.set(OFF, "playing", media_content_id="q1")
    assert E.move_plan(house, [LOFT, OFF], OFF, None) == (OFF, [LOFT], True), "add: no queue moves"
    assert E.move_plan(house, [LOFT, EXTRA], OFF, None) == (LOFT, [EXTRA], False)
    assert E.move_plan(house, DOWN, OFF, None, cfg) == (K, [LR], False), "a preset's rooms: the first leads"
    assert E.transfer_rooms(house, cfg, [LOFT], OFF) == {LOFT, OFF}
    assert not E.arrived(house, LOFT, "q1")
    house.set(LOFT, "playing", media_content_id="other")
    assert not E.arrived(house, LOFT, "q1"), "playing something else is not the queue we moved"
    house.set(LOFT, "playing", media_content_id="q1")
    assert E.arrived(house, LOFT, "q1")
    house.group(OFF, [EXTRA])
    assert E.stale(house, cfg, [LOFT], LOFT, OFF) == [OFF, EXTRA]
    assert E.stale(house, cfg, DOWN, DOWNG, OFF) == [], "a group that is no room keeps its players"
    house.group(LOFT, [EXTRA])
    assert E.already_moved(house, LOFT, [EXTRA])
    # NEW SPEAKERS FOR MUSIC THAT PLAYS: a preset's rooms picked while a room among them plays -- the others
    # join that room and its queue stays; unticked rooms leave it (stale)
    house.group(OFF, [OFF])
    assert E.check_transfer(house, cfg, ROOMS, OFF) == (None, None)
    assert E.move_plan(house, ROOMS, OFF, None, cfg) == (OFF, [K, LR, LOFT, EXTRA], True)
    assert E.stale(house, cfg, ROOMS, OFF, OFF) == []
    house.group(OFF, [K, LR, LOFT])
    assert E.move_plan(house, [OFF, K], OFF, None, cfg) == (OFF, [K], True)
    assert E.stale(house, cfg, [OFF, K], OFF, OFF) == [LR, LOFT]


# ------------------------------------------------------------- the rest
def test_newest_request_wins():
    claims = E.Claims()
    first = claims.claim([K, LR])
    other = claims.claim([OFF])
    assert not claims.superseded(first) and not claims.superseded(other)
    claims.claim([LR])
    assert claims.superseded(first) and not claims.superseded(other)


def test_a_pick_claims_every_room_when_it_starts_and_a_newer_request_takes_one_room_not_all():
    # 2026-11-26 (Codex's review): a library pick on the Kitchen and the Office plays on one room first; its other room
    # is still its own until a newer request for that room says otherwise, room by room
    claims = E.Claims()
    pick = claims.claim([K, OFF])
    assert claims.held(pick) == {K, OFF}
    claims.claim([OFF])                       # a Stop, a play or a move for the Office, from any screen
    assert claims.held(pick) == {K} and claims.superseded(pick), "held says which rooms are still the pick's"
    claims.claim([K])
    assert claims.held(pick) == set()


def test_a_library_pick_names_its_rooms_claims_them_all_and_answers_what_it_left(house, cfg):
    house.set(LOFT, "unavailable")
    assert E.pick_rooms(house, cfg, K, None) == (None, [], [])
    assert E.pick_rooms(house, cfg, K, [K]) == (None, [], [])
    assert E.pick_rooms(house, cfg, K, [K, OFF, LOFT, OFF]) == (None, [OFF], [LOFT]), "the player is not an other; a gone room is left out"
    fail, others, gone = E.pick_rooms(house, cfg, K, [K, "media_player.tv"])
    assert fail["ok"] is False and "media_player.tv" in fail["message"] and others == [] and gone == []
    house.group(OFF, [OFF, LR])
    assert E.pick_claims(house, cfg, K, [OFF]) == {K, OFF, LR}, "each room, and whatever is grouped with it"
    assert E.changed_since(cfg, [OFF]) == "Study was changed since."
    assert E.changed_since(cfg, [OFF, LR, OFF]) == "Study, Living_Room were changed since."
    # the answer: the pick played, so ok; what did not follow is `left`, and said
    assert E.pick_answer(cfg, K, [], None) == {"ok": True, "leader": K}
    assert E.pick_answer(cfg, K, [OFF], None) == {"ok": True, "leader": K, "message": "Study was changed since.", "left": [OFF]}
    moved = {"ok": True, "leader": K, "message": "Living_Room did not join.", "left": [LR]}
    assert E.pick_answer(cfg, K, [OFF], moved, [LR]) == {
        "ok": True, "leader": K, "message": "Study was changed since. Living_Room did not join.", "left": [OFF, LR]}
    assert E.pick_answer(cfg, K, [], {"ok": True, "leader": LR}, [LR]) == {"ok": True, "leader": LR}, "the leader the move chose"
    refused = {"ok": False, "message": "The music did not move."}
    assert E.pick_answer(cfg, K, [], refused, [OFF, LR]) == {
        "ok": True, "leader": K, "message": "The music did not move.", "left": [OFF, LR]}, "playing on the first room only"
    house.group(K, [K, OFF])
    assert E.not_joined(house, cfg, K, [OFF, LR]) == [LR]


def test_stop_and_the_buttons(house, cfg):
    assert E.stop_plan(cfg, None) == (True, cfg.room_ids)
    assert E.stop_plan(cfg, [OFF, "media_player.tv"]) == (False, [OFF])
    assert E.stop_plan(cfg, ["media_player.tv"])[1] == []
    assert E.stop_groups(cfg, True) == [] and E.stop_groups(cfg, False) == [], "no Music Assistant groups read"
    assert E.new_volume("volume_up", 0.98, None, 0.35) == 1.0
    assert E.new_volume("volume_down", 0.02, None, 0.35) == 0.0
    assert E.new_volume("volume_up", None, None, 0.35) == 0.05
    assert E.new_volume("volume_set", 0.9, None, 0.35) == 0.35
    assert E.new_volume("volume_set", 0.9, 0.555, 0.35) == 0.56
    assert E.check_player(cfg, K) is None and E.check_player(cfg, DOWNG)["ok"] is False
    assert E.check_player(cfg, "preset:p_down")["ok"] is False, "a preset's id is no player"
    house.set(OFF, "unavailable")
    assert "unavailable" in E.check_browse(house, cfg, OFF)["message"]
    assert E.browse_rooms(house, cfg, K) == {K}
    assert house.calls == []


# ------------------------------------------------------------- the forms and the settings page
def test_the_shared_checks():
    assert checks.speakers_errors([]) == {"speakers": "no_speakers"}
    assert checks.speakers_errors([K, DOWNG]) == {}, "a Music Assistant group may be a speaker (it plays alone)"
    assert checks.preset_errors("", DOWN, ROOMS) == {"name": "no_name"}
    assert checks.preset_errors("D", [], ROOMS) == {"members": "no_members"}
    assert checks.preset_errors("D", ["media_player.tv"], ROOMS) == {"members": "not_a_speaker"}
    assert checks.preset_errors("D", [K, OFF], ROOMS, pairs=[OFF]) == {"members": "pair_alone"}
    assert checks.preset_errors("D", [OFF], ROOMS, pairs=[OFF]) == {}
    assert checks.playlist_errors("P", ["library://playlist/9"], {"library://playlist/1"}) == {"items": "not_in_library"}
    assert checks.playlist_errors("P", ["library://playlist/9"], None) == {}, "an unreadable library refuses nothing"


def test_settings_changes_are_checked_by_field(house):
    opts = {CONF_SPEAKERS: [K, OFF], CONF_VOLUME: 0.35, CONF_HOMES: {"u1": OFF, "u2": K}}
    players = {K, OFF, LOFT, DOWNG}
    new, errors = S.apply(opts, {CONF_SPEAKERS: [K, LOFT, K], CONF_VOLUME: 0.456}, players)
    assert errors == {} and new[CONF_SPEAKERS] == [K, LOFT] and new[CONF_VOLUME] == 0.46
    assert new[CONF_HOMES] == {"u2": K}, "a home that is no longer a speaker is no home"
    assert opts[CONF_SPEAKERS] == [K, OFF], "the stored options are not changed in place"
    _, errors = S.apply(opts, {"nope": 1, CONF_VOLUME: True, CONF_KEEP_READY: "yes",
                               CONF_SPEAKERS: ["media_player.tv"], CONF_HOMES: {"u1": LOFT}}, players)
    assert errors == {"nope": S.MSG["unknown"], CONF_VOLUME: S.MSG["volume"], CONF_KEEP_READY: S.MSG["on_off"],
                      CONF_SPEAKERS: S.MSG["not_a_player"], CONF_HOMES: S.MSG["homes"]}
    new, _ = S.apply(opts, {CONF_HOMES: {"u1": None, "u3": K}}, players)
    assert new[CONF_HOMES] == {"u2": K, "u3": K}


def test_a_preset_save_is_a_name_and_its_rooms():
    assert S.check_preset("", DOWN, ROOMS) == {"name": S.MSG["no_name"]}
    assert S.check_preset("x" * 61, DOWN, ROOMS) == {"name": S.MSG["text"]}
    assert S.check_preset("D", [K, OFF], ROOMS, [OFF]) == {"members": S.MSG["pair_alone"]}
    assert S.check_preset("D", DOWN, ROOMS) == {}
    assert S.preset_data("D", DOWN) == {"name": "D", "members": DOWN}, "no group: none plays it"


def test_a_playlist_save_goes_last_or_keeps_its_place():
    title, data = S.playlist_save("Jazz", "", ["library://playlist/1"], None, None, None, [10.0, 30.0])
    assert title == "Jazz" and data == {"name": "Jazz", "icon": "mdi:playlist-music",
                                        "items": ["library://playlist/1"], "order": 40.0}
    old = {"name": "Old", "icon": "hk:star", "items": [], CONF_ORDER: 20}
    title, data = S.playlist_save("1980s", "Decades", ["library://playlist/2"], " ", None, old, [99.0])
    assert title == "Decades · 1980s" and data["order"] == 20.0 and data["icon"] == "hk:star"
    assert data["chooser"] == "Decades"
    assert S.playlist_save("A", "", [], None, 5, old, [])[1]["order"] == 5.0
    assert S.check_playlist("A", "c" * 61, ["library://playlist/1"], None) == {"chooser": S.MSG["text"]}
    assert S.reorder([10, 0, 30, None]) == [(1, 20.0), (3, 40.0)]


# ------------------------------------------------------------- Keep Playlists Ready
class LoginFailed(Exception):
    """music_assistant_models.errors.LoginFailed, as both hosts' clients raise it: its error_code."""
    error_code = 6


class Mass:
    def __init__(self, clock, songs=None, took=None, recent=(), builtin=(), signed_out=()):
        self.clock, self.sent = clock, []
        self.songs, self.took, self.recent, self.builtin = songs or {}, took or {}, list(recent), set(builtin)
        self.signed_out = set(signed_out)

    async def send_command(self, command, **kw):
        self.sent.append((command, kw))
        if command == "music/recently_played_items":
            return [{"item_id": i, "provider": "library"} for i in self.recent]
        if command == "music/playlists/library_items":
            ids = set(self.songs) | set(self.recent) | self.builtin
            return [{"item_id": i, "provider_mappings": [
                {"provider_domain": "builtin" if i in self.builtin else "apple_music"}]} for i in ids]
        if command == "music/playlists/playlist_tracks":
            if kw["item_id"] in self.signed_out:
                raise LoginFailed("Login failed. Please check your credentials and try again.")
            self.clock.t += self.took.get(kw["item_id"], 1.5)
            return [{}] * self.songs.get(kw["item_id"], 25)
        raise AssertionError(command)


class Clock:
    def __init__(self):
        self.t, self.slept = 1000.0, []

    def __call__(self):
        return self.t

    async def sleep(self, s):
        self.slept.append(round(s, 1))
        self.t += s


def _warmer(mass, clock, pills):
    w = Warmer(lambda: list(pills))
    w.server = lambda: mass
    w.clock, w.sleep = clock, clock.sleep
    return w


def _refreshed(mass):
    return [kw["item_id"] for c, kw in mass.sent if c == "music/playlists/playlist_tracks"]


def test_a_round_refreshes_the_pills_then_the_recent_gently():
    clock = Clock()
    mass = Mass(clock, songs={"147": 25, "124": 25}, recent=["124", "137", "4"], builtin={"4"})
    w = _warmer(mass, clock, ["library://playlist/147", "library://playlist/124", "apple_music://playlist/x"])
    w.used()
    clock.t += 30
    assert asyncio.run(w.round()) == WARM_EVERY
    assert _refreshed(mass) == ["147", "124", "137"], "pills first, no repeats, MA's own left alone"
    assert clock.slept == [WARM_QUIET - 30, WARM_GAP, WARM_GAP], "waits out the Music page, then one at a time"
    assert w.status()["ready"] == 3 and w.status()["note"] is None


def test_apple_refusing_cuts_a_round_short_and_the_next_picks_up():
    clock = Clock()
    mass = Mass(clock, songs={"1": 25, "2": 100, "3": 25}, took={"2": WARM_SLOW_PAGE + 1})
    w = _warmer(mass, clock, [f"library://playlist/{i}" for i in "123"])
    assert asyncio.run(w.round()) == WARM_RETRY and "busy" in w.status()["note"]
    clock.t += WARM_RETRY
    mass.took = {}
    assert asyncio.run(w.round()) == WARM_EVERY
    assert _refreshed(mass) == ["1", "2", "3"]


def test_a_refused_sign_in_is_named_and_the_round_goes_on():
    # Apple Music's user token expired: the account's own playlists are refused (MA's LoginFailed), a catalog
    # playlist saved to the library still refreshes; the settings page says to sign in again
    clock = Clock()
    mass = Mass(clock, songs={"1": 25, "2": 25, "3": 25}, signed_out={"1", "3"})
    w = _warmer(mass, clock, [f"library://playlist/{i}" for i in "123"])
    assert asyncio.run(w.round()) == WARM_EVERY
    assert _refreshed(mass) == ["1", "2", "3"]
    assert w.status()["ready"] == 1 and "sign in to it again" in w.status()["note"].lower()
    mass.signed_out = set()                                   # signed in again: the next round is clean
    clock.t += WARM_EVERY
    asyncio.run(w.round())
    assert w.status()["ready"] == 3 and w.status()["note"] is None


def test_without_music_assistant_a_round_says_so():
    w = Warmer(lambda: ["library://playlist/1"])
    assert asyncio.run(w.round()) == WARM_RETRY
    assert w.status()["ready"] == 0 and "Music Assistant" in w.status()["note"]


# ------------------------------------------------------------- the queue and announcements
def test_a_queue_item_as_the_page_reads_it():
    assert queue.item({"queue_item_id": "a1", "duration": 115, "media_item": {
        "name": "Toucanet", "artists": [{"name": "Noflik"}], "image": {"path": "https://img/x.jpg"}}}) == {
        "id": "a1", "title": "Toucanet", "artist": "Noflik", "duration": 115, "image": "https://img/x.jpg"}
    assert queue.item({"name": "Motmot", "image": "/local/x.jpg"})["image"] is None
    assert queue.item(object()) == {"id": None, "title": "", "artist": "", "duration": None, "image": None}


def test_which_calls_are_announcements_and_what_they_hide(cfg):
    assert A.announced("tts", "speak", {"media_player_entity_id": f"{K}, {OFF}"}) == [K, OFF]
    assert A.announced("tts", "google_say", {"entity_id": [K, 3]}) == [K]
    assert A.announced("media_player", "play_media", {"entity_id": K, "announce": True}) == [K]
    assert A.announced("music_assistant", "play_announcement", {"entity_id": K}) == [K]
    assert A.announced("media_player", "play_media", {"entity_id": K}) == []
    assert A.released("media_player", "media_play", {"entity_id": K}) == [K]
    assert A.released("media_player", "play_media", {"entity_id": K, "announce": True}) == []
    assert A.hidden(cfg, DOWNG, {DOWNG}) is None, "a group no list of Music Assistant's names"
    assert A.hidden(cfg, "media_player.porch", {"media_player.porch"}) is None
    assert A.hidden(cfg, "tts.piper", {K}) is None
    assert A.content(State(K, "playing", {"media_title": "Song"})) == (None, "Song", None)
    assert A.content(State(K, "idle", {"media_title": "Song"})) is None


# ------------------------------------------------------------- Music Assistant's groups: pairs
# The Office is a STEREO PAIR (2026-10-30): a Music Assistant group of two HomePods hidden from the
# house, picked as one speaker. Music Assistant's other groups hold its two players themselves.
from hk_core.music import groups as G  # noqa: E402

PIDS = {K: "ap_k", LR: "ap_lr", OFF: "sg_office", LOFT: "ap_loft", EXTRA: "ap_x",
        DOWNG: "sg_down", EVERY: "sg_every", "media_player.half": "sg_half"}


def ma(*players):
    return [{"player_id": pid, "display_name": name, "type": kind, "group_members": list(members)}
            for pid, name, kind, members in players]


MA_PLAYERS = ma(
    ("ap_k", "Kitchen HomePod", "player", []), ("ap_lr", "Living Room HomePod", "player", []),
    ("ap_loft", "Loft HomePod", "player", []), ("ap_x", "Extra HomePod", "player", []),
    ("ap_l", "Office Left HomePod", "player", []), ("ap_r", "Office Right HomePod", "player", []),
    ("ap_deck", "Deck Speaker", "player", []),
    ("sg_office", "Office HomePods", "group", ["ap_l", "ap_r"]),
    ("sg_down", "Downstairs", "group", ["ap_k", "ap_lr"]),
    # Everywhere holds the Office's two players, not its group (a group can't hold a group)
    ("sg_every", "HomePods", "group", ["ap_k", "ap_lr", "ap_r", "ap_l", "ap_loft", "ap_x"]),
    ("sg_half", "Half", "group", ["ap_l", "ap_loft", "ap_deck"]))


@pytest.fixture
def pcfg(house):
    """The house with Music Assistant's groups read: the presets' rooms differ from their old groups' on purpose."""
    opts = {CONF_SPEAKERS: list(ROOMS), CONF_VOLUME: 0.35, CONF_HOMES: {}}
    items = [preset("p_down", "Downstairs", DOWNG, [K]), preset("p_every", "Everywhere", EVERY, [K, LR]),
             preset("p_half", "Half", "media_player.half", [LOFT])]
    return MusicConfig.build(house, opts, items, library_entry="ma1", groups=G.Groups.read(MA_PLAYERS, PIDS))


def test_music_assistants_players_are_read_whatever_comes():
    got = G.read_players(MA_PLAYERS + [None, {"player_id": 5}, {"player_id": "x", "group_childs": ["a"], "type": "group"}])
    assert got["sg_office"].group and got["sg_office"].members == ("ap_l", "ap_r")
    assert got["x"].members == ("a",) and got["x"].name == "x"           # an older server's key, no name
    assert G.Groups.read(None, PIDS) is None and G.Groups.read({"no": 1}, PIDS) is None
    assert G.signature(MA_PLAYERS) == G.signature(list(reversed(MA_PLAYERS)))
    assert G.signature(MA_PLAYERS) != G.signature(MA_PLAYERS[:-1]) and G.signature(None) == ()


def test_a_speaker_that_is_a_group_is_a_pair(pcfg):
    assert pcfg.pairs == {OFF: ["Office Left HomePod", "Office Right HomePod"]}
    office = [s for s in pcfg.as_client(None)["speakers"] if s["entity"] == OFF][0]
    assert office["pair"] == ["Office Left HomePod", "Office Right HomePod"] and "members" not in office
    assert all("pair" not in s for s in pcfg.as_client(None)["speakers"] if s["entity"] != OFF)
    assert G.kind(["a", "b"]) == "stereo pair" and G.kind(["a", "b", "c"]) == "speaker group"


def test_a_presets_rooms_are_its_own_whatever_music_assistant_has(house, pcfg):
    """A PRESET IS MANTEL'S (2026-11-01): the rooms saved with it, never its old group's."""
    by = {p.key: p for p in pcfg.presets}
    assert by["p_every"].members == [K, LR] and by["p_down"].members == [K] and by["p_half"].members == [LOFT]
    assert all(p.group is None for p in pcfg.presets)
    # Music Assistant's groups that are no room: Stop All stops them, and an announcement on one hides its rooms
    assert pcfg.ma_groups == [DOWNG, EVERY, "media_player.half"]
    assert E.stop_groups(pcfg, True) == [DOWNG, EVERY, "media_player.half"] and E.stop_groups(pcfg, False) == []
    assert A.hidden(pcfg, DOWNG, {DOWNG}) == {DOWNG, K, LR}
    assert DOWNG in pcfg.ma_players() and DOWNG not in pcfg.players()


def test_without_music_assistants_groups_the_presets_rooms_stand(house, cfg):
    assert cfg.pairs == {} and cfg.groups is None and cfg.ma_groups == []
    assert [p.members for p in cfg.presets] == [ROOMS, DOWN]
    # a room no longer a speaker leaves its presets
    built = MusicConfig.build(house, {CONF_SPEAKERS: [K, OFF]}, ITEMS)
    assert {p.name: p.members for p in built.presets} == {"Everywhere": [K, OFF], "Downstairs": [K]}


def test_a_stereo_pair_plays_alone(house, pcfg):
    fail, preset_, rooms = E.play_rooms(house, pcfg, [K, OFF])
    assert preset_ is None and fail == {"ok": False, "message":
        "Study is a stereo pair, so it plays on its own."}
    assert E.play_rooms(house, pcfg, [OFF]) == (None, None, [OFF])
    assert E.play_rooms(house, pcfg, [K, LR]) == (None, None, [K, LR])
    # moving music onto the pair and another room: the same refusal, before anything is sent
    house.set(K, "playing")
    fail, _ = E.check_transfer(house, pcfg, [OFF, LOFT], K)
    assert "Study is a stereo pair" in fail["message"]
    assert E.check_transfer(house, pcfg, [OFF], K) == (None, None)


def test_the_settings_page_says_what_music_assistant_has(pcfg):
    page = S.groups_page(pcfg, [DOWNG, EVERY, "media_player.half", OFF, K])
    assert page["ma_groups"] is True
    assert page["pairs"] == {OFF: {"parts": ["Office Left HomePod", "Office Right HomePod"], "kind": "stereo pair"}}
    # every group, never the pair itself, never a single player
    assert set(page["groups"]) == {DOWNG, EVERY, "media_player.half"}
    assert page["groups"][EVERY] == {"rooms": [K, LR, OFF, LOFT, EXTRA], "problems": []}
    assert len(page["groups"]["media_player.half"]["problems"]) == 2
    assert S.groups_page(MusicConfig(), [EVERY]) == {"ma_groups": False, "pairs": {}, "groups": {}}


# ------------------------------------------------------------- VIRTUAL PAIRS (docs/phase4/VIRTUAL-PAIRS.md)
# The Study's two HomePods made ONE room in Mantel, with no group in Music Assistant: the left is the room, the
# right plays with it. Music Assistant also has a group of exactly those two (the "Actual Group Pair"), and
# Everywhere's group holds both players.
from hk_core.music.const import CONF_PAIRS  # noqa: E402

SL, SR, DECK = "media_player.study_left", "media_player.study_right", "media_player.deck"
SG = "media_player.study_group"
VPIDS = {K: "ap_k", LR: "ap_lr", SL: "ap_sl", SR: "ap_sr", DECK: "ap_deck", SG: "sg_study", DOWNG: "sg_down",
         EVERY: "sg_every", "media_player.half": "sg_half"}
V_PLAYERS = ma(
    ("ap_k", "Kitchen HomePod", "player", []), ("ap_lr", "Living Room HomePod", "player", []),
    ("ap_sl", "Study Left HomePod", "player", []), ("ap_sr", "Study Right HomePod", "player", []),
    ("ap_deck", "Deck Speaker", "player", []),
    ("sg_study", "Study HomePods", "group", ["ap_sr", "ap_sl"]),
    ("sg_down", "Downstairs", "group", ["ap_k", "ap_lr"]),
    ("sg_every", "Everywhere", "group", ["ap_k", "ap_sr", "ap_lr", "ap_sl"]),
    ("sg_half", "Half", "group", ["ap_sl", "ap_k"]))
PAIR = {"players": [SL, SR], "name": ""}


def vbuild(house, players=V_PLAYERS, name="", items=None, speakers=(K, SL, LR)):
    for e in (SL, SR, DECK, SG):
        if house.state(e) is None:
            house.set(e, "idle", group_members=[], volume_level=0.3, friendly_name=e.split(".")[1].title())
    house._entities.update({SL: Entity(SL, area_id="office"), SR: Entity(SR, area_id="office")})
    opts = {CONF_SPEAKERS: list(speakers), CONF_VOLUME: 0.35, CONF_HOMES: {}, CONF_PAIRS: [dict(PAIR, name=name)]}
    items = items if items is not None else [preset("p_every", "Everywhere", EVERY, [K]),
                                             preset("p_down", "Downstairs", DOWNG, DOWN)]
    groups = G.Groups.read(players, VPIDS) if players is not None else None
    return MusicConfig.build(house, opts, items, library_entry="ma1", groups=groups)


def test_a_virtual_pair_is_one_room_its_second_player_folded_in(house):
    v = vbuild(house)
    assert v.room_ids == [K, SL, LR] and v.partners == {SL: SR}
    assert v.name_of(SL) == "Study" and v.name_of(SR) == "Study", "named by its first player's area"
    assert vbuild(house, name="Reading Nook").name_of(SL) == "Reading Nook", "or the name it was given"
    assert v.room_of(SR) == SL and v.room_of(SL) == SL and v.room_of(DECK) is None
    assert v.fold([K, SL, SR, DECK]) == [K, SL, DECK], "a group's members as rooms; other players stay"
    assert v.players_of([K, SL]) == [K, SL, SR]
    # one speaker on every screen, its two players said so the screens fold the second into it
    speakers = [s for s in v.as_client(None)["speakers"] if "members" not in s]
    assert [s["entity"] for s in speakers] == [K, SL, LR]
    assert speakers[1] == {"name": "Study", "entity": SL, "parts": [SL, SR]}
    # a request's steps may name the second player and the pair's own group; a command may not
    assert SR in v.ma_players() and SG in v.ma_players() and SR not in v.players()
    assert E.check_player(v, SR)["message"] == f"{SR} is not a speaker this house knows."
    assert "knows" in E.validate(house, v, [SR])["message"]


def test_the_settings_page_folds_a_virtual_pair_into_its_room(house):
    # 2026-11-26: Music Assistant's groups holding both halves of a virtual pair said of the second "isn't one of
    # Music's speakers, so no screen shows it" -- it is the pair's room's (Office Right, Master Bedroom Right)
    v = vbuild(house)
    page = S.groups_page(v, [EVERY, "media_player.half"])
    assert page["groups"][EVERY] == {"rooms": [K, SL, LR], "problems": []}, page["groups"][EVERY]
    # half of the pair in a group still says so
    assert page["groups"]["media_player.half"]["rooms"] == [K]
    assert any("without" in p for p in page["groups"]["media_player.half"]["problems"]), page["groups"]["media_player.half"]
    # an announcement on a group holding the pair hides the pair's room
    assert SL in A.hidden(v, EVERY, {EVERY})


def test_music_assistants_own_group_of_the_two_is_found_and_presets_fold_the_pair(house):
    v = vbuild(house)
    g = G.Groups.read(V_PLAYERS, VPIDS)
    assert g.group_of([SL, SR]) == SG and g.group_of([SR, SL]) == SG and g.group_of([K]) is None
    assert g.group_of([SL, "media_player.unknown"]) is None
    assert v.pair_groups == {SL: SG} and v.name_of(SG) == "Study"
    by = {p.key: p for p in v.presets}
    assert by["p_every"].members == [K], "a preset's rooms are its own, not its old group's"
    assert SG not in v.ma_groups and DOWNG in v.ma_groups, "the pair's own group is the pair's, not Stop All's"
    # without Music Assistant's players: still one room, joined at play time, no group of its own
    assert vbuild(house, players=None).pair_groups == {} and vbuild(house, players=None).partners == {SL: SR}


def test_the_pair_alone_plays_through_its_own_group_else_both_players_join(house):
    v = vbuild(house)
    fail, p, members = E.play_rooms(house, v, [SL])
    assert fail is None and p.group == SG and p.key == f"pair:{SL}" and members == [SL]
    assert E.play_target(house, v, [SL], p, members)[0] == SG
    assert not E.needs_join([SL], p, None, v)
    assert p not in v.presets and all("pair:" not in s["entity"] for s in v.as_client(None)["speakers"])
    # its group gone, or none in Music Assistant: the two players are joined, the first leading
    house.set(SG, "unavailable")
    for vv in (v, vbuild(house, players=V_PLAYERS[:5])):
        fail, p, members = E.play_rooms(house, vv, [SL])
        assert fail is None and p is None and members == [SL]
        target, found, way = E.play_target(house, vv, [SL], None, [SL])
        assert target == SL and found is None and way == []
        assert E.needs_join([SL], None, None, vv)
    # already joined: nothing to do
    house.group(SL, [SR])
    v2 = vbuild(house, players=V_PLAYERS[:5])
    assert E.existing(house, [SL], v2) == [SL, SR] and not E.needs_join([SL], None, [SL, SR], v2)
    assert E.in_the_way(house, v2, [SL]) == [], "the pair's own two players are not a group in its way"


def test_the_pair_with_another_room_joins_both_its_players_and_stops_its_own_group(house):
    v = vbuild(house)
    fail, p, members = E.play_rooms(house, v, [K, SL])
    assert fail is None and p is None, "a virtual pair is never refused with other rooms"
    target, found, way = E.play_target(house, v, [K, SL], None, members)
    assert target == K and found is None and E.needs_join([K, SL], None, None, v)
    assert v.players_of([K, SL]) == [K, SL, SR]
    # its own group playing holds its two players: stopped first, never when it is the target
    house.set(SG, "playing")
    assert E.groups_in_the_way(house, v, [K, SL], K) == [SG]
    assert E.groups_in_the_way(house, v, [SL], SG) == [] and E.groups_in_the_way(house, v, [K], K) == []
    # joined already, in either order: that group
    house.group(K, [SR, SL])
    assert E.existing(house, [SL, K], v) == [K, SR, SL]
    # the second player joined to somebody else's music: that group is in the way, and claimed
    house.group(K, [K]); house.group(SL, [SL]); house.group(SR, [SR])
    house.group(LR, [SR])
    assert E.in_the_way(house, v, [SL]) == [LR]
    assert LR in E.entangled(house, v, [SL])
    # the house volume, the slider and the steps: both players, together
    assert E.volume_players(v, [SL]) == [SL, SR] and E.volume_players(v, [K, SL]) == [K, SL, SR]


def test_a_move_off_the_pairs_own_group_hands_its_queue_to_another_room(house):
    v = vbuild(house)
    house.set(SG, "playing")
    assert E.source_of(house, v, SL) == SG and E.source_of(house, v, K) == K
    assert E.check_transfer(house, v, [K, SL], SG) == (None, None)
    assert E.transfer_rooms(house, v, [K], SG) >= {K, SL}
    # moving it to the Kitchen and the Study: the Kitchen leads, both of the Study's players join it
    assert E.move_plan(house, [SL, K], SG, None, v) == (K, [SL, SR], False)
    # moving it to the Kitchen alone: the pair's players are left behind and freed
    house.group(SL, [SR])
    assert E.stale(house, v, [K], K, SG) == [SL, SR]
    # the pair alone again, already on its group: there already
    assert E.check_transfer(house, v, [SL], SG)[0] == {"ok": False, "message": "The music is already on Study."}
    # its group quiet: the pair itself is the source, and adding a room adds both its players' room
    house.set(SG, "idle"); house.set(SL, "playing")
    assert E.source_of(house, v, SL) == SL
    assert E.move_plan(house, [SL, K], SL, None, v) == (SL, [SR, K], True)
    # Stop on the pair stops its own group too; Stop All every Music Assistant group
    assert E.stop_groups(v, False, [SL]) == [SG] and E.stop_groups(v, False, [K]) == []
    assert E.stop_groups(v, True) == [DOWNG, EVERY, "media_player.half", SG]


def test_browse_on_the_pair_plays_as_one(house):
    v = vbuild(house)
    assert E.browse_target(house, v, SL) == (SG, []), "through its own group"
    assert E.browse_target(house, v, K) == (K, [])
    nog = vbuild(house, players=V_PLAYERS[:5])
    assert E.browse_target(house, nog, SL) == (SL, [SR]), "else its second player joined first"
    house.group(SL, [SR])
    assert E.browse_target(house, nog, SL) == (SL, [])
    house.group(SL, [SR, K])
    assert E.browse_target(house, v, SL) == (SL, []), "with other rooms: where it plays"
    assert E.browse_rooms(house, v, SL) >= {SL, K}


def test_the_settings_make_and_take_apart_a_pair(house):
    players = {K, LR, SL, SR, DECK, SG, DOWNG}
    opts = {CONF_SPEAKERS: [K, SR, LR], CONF_HOMES: {"u1": SR, "u2": K}}
    got, err = S.apply(opts, {CONF_PAIRS: [{"players": [SL, SR], "name": " Study Pair "}]}, players, pairs=True, ma_groups=[DOWNG])
    assert err == {}
    # one speaker, in the place of the first of the two that was one; a home on the second moves to the room
    assert got[CONF_SPEAKERS] == [K, SL, LR] and got[CONF_HOMES] == {"u1": SL, "u2": K}
    assert got[CONF_PAIRS] == [{"players": [SL, SR], "name": "Study Pair"}]
    # the second player can't come back as a speaker of its own while it is paired
    assert S.apply(got, {CONF_SPEAKERS: [K, SL, SR]}, players, pairs=True, ma_groups=[DOWNG])[1] == {
        CONF_SPEAKERS: S.MSG["pair_part"]}
    # taken apart: the second player is a speaker again, just after the first
    back, err = S.apply(got, {CONF_PAIRS: []}, players, pairs=True, ma_groups=[DOWNG])
    assert err == {} and back[CONF_SPEAKERS] == [K, SL, SR, LR] and back[CONF_PAIRS] == []
    # the room taken off the speakers takes its pair with it
    gone, err = S.apply(got, {CONF_SPEAKERS: [K, LR]}, players, pairs=True, ma_groups=[DOWNG])
    assert err == {} and gone[CONF_PAIRS] == [] and gone[CONF_SPEAKERS] == [K, LR]
    # the refusals, by field
    def refused(pairs, **kw):
        return S.apply(opts, {CONF_PAIRS: pairs}, players, **{"pairs": True, "ma_groups": [DOWNG], **kw})[1][CONF_PAIRS]
    assert refused([{"players": [SL, SL]}]) == S.MSG["pair_two"]
    assert refused([{"players": [SL]}]) == S.MSG["pair_two"]
    assert refused([{"players": [SL, "media_player.nope"]}]) == S.MSG["not_a_player"]
    assert refused([{"players": [SL, DOWNG]}]) == S.MSG["pair_group"]
    assert refused([{"players": [SL, SG]}], ma_groups=[SG, DOWNG]) == S.MSG["pair_group"]
    assert refused([{"players": [SL, SR]}, {"players": [K, SR]}]) == S.MSG["pair_twice"]
    assert refused([{"players": [SL, SR], "name": "x" * 61}]) == S.MSG["text"]
    assert refused("no") == S.MSG["list"] and refused([{"players": [SL, 5]}]) == S.MSG["list"]
    # a host whose engine doesn't play pairs (HK Frontend in Home Assistant) refuses them
    assert S.apply(opts, {CONF_PAIRS: []}, players)[1] == {CONF_PAIRS: S.MSG["no_pairs"]}


def test_the_settings_page_lists_the_pairs_and_their_own_group(house):
    v = vbuild(house, name="Reading Nook")
    opts = {CONF_SPEAKERS: [K, SL, LR], CONF_PAIRS: [{"players": [SL, SR], "name": "Reading Nook"}]}
    names = {SL: "Study Left HomePod", SR: "Study Right HomePod", SG: "Study HomePods"}
    assert S.pairs_page(v, opts, lambda e: names.get(e, e)) == [{
        "room": SL, "name": "Reading Nook", "shown": "Reading Nook",
        "players": [{"entity": SL, "name": "Study Left HomePod"}, {"entity": SR, "name": "Study Right HomePod"}],
        "ma_group": "Study HomePods"}]
    # unreadable or overlapping pairs are left out, never a failure
    from hk_core.music.config import virtual_pairs
    assert virtual_pairs({CONF_PAIRS: [{"players": [SL, SR]}, {"players": [SR, K]}, {"players": [K]}, "x"]}) == [
        {"players": [SL, SR], "name": ""}]


# ------------------------------------------------------------- music stopped after a pause (resume.py)
def test_music_assistants_stop_after_a_pause_is_kept_for_the_screens():
    """Music Assistant stops a queue paused for 30 s; the song was gone from the Music page (2026-11-01)."""
    from hk_core.music.resume import HOLD, STOP_AFTER, Resumes
    r = Resumes()
    assert r.state(K, "playing", 0) is False and r.state(K, "paused", 10) is False
    assert r.state(K, "paused", 20) is False, "a paused player's other changes keep when it paused"
    assert r.state(K, "idle", 40) is True and r.players(40) == [K]
    assert r.state(K, "idle", 50) is False and r.players(50) == [K], "still idle: still resumable"
    assert r.state(K, "playing", 60) is True and r.players(60) == [], "playing again: done"
    # a stop long after the pause is a person's (or the end of the queue): nothing kept
    r.state(LR, "paused", 0)
    assert r.state(LR, "idle", STOP_AFTER + 1) is False and r.players(STOP_AFTER + 1) == []
    # idle without a pause: nothing; off or away: gone
    assert r.state(OFF, "idle", 0) is False
    r.state(OFF, "paused", 0); r.state(OFF, "idle", 30)
    assert r.state(OFF, "unavailable", 31) is True and r.players(31) == []
    # paused again, and the hold runs out
    r.state(EXTRA, "paused", 0); r.state(EXTRA, "idle", 30)
    assert r.state(EXTRA, "paused", 40) is True and r.players(40) == []
    r.state(EXTRA, "idle", 50)
    assert r.players(50 + HOLD) == [EXTRA] and r.players(51 + HOLD) == []
    r.state(LOFT, "paused", 0); r.state(LOFT, "idle", 1)
    assert r.clear() is True and r.players(2) == [] and r.clear() is False


def test_a_stop_the_host_sends_is_not_music_assistants_stop_after_a_pause():
    """Stop All within 45 s of a pause left the room paused (resumable) for four hours (MED-11, 2026-11-01)."""
    from hk_core.music.resume import HOLD, OURS_WINDOW, Resumes
    r = Resumes()
    r.state(K, "paused", 100)
    assert r.ours([K], 119) is False, "paused, not yet resumable: nothing dropped"
    assert r.state(K, "paused", 119.5) is False, "(the pause echoed once more after the stop was sent)"
    assert r.state(K, "idle", 120) is False and r.players(120) == [], "the host's own stop is no one's to resume"
    # Music Assistant's own stop, with no stop of ours: still resumable
    r.state(LR, "paused", 100)
    assert r.state(LR, "idle", 130) is True and r.players(130) == [LR]
    # a person's Stop on a resumable room forgets it
    assert r.ours([LR], 200) is True and r.players(200) == []
    assert r.state(LR, "idle", 201) is False and r.players(201) == []
    # our stop is old news after the window: a later pause and idle count again
    r.ours([OFF], 0)
    r.state(OFF, "paused", 100)
    assert r.state(OFF, "idle", 100 + OURS_WINDOW + 1) is True and r.players(101 + OURS_WINDOW) == [OFF]
    assert r.players(HOLD + 200) == []
    assert r.ours([EXTRA], 5) is False and r.clear() is False


# ------------------------------------------------------------- playlist covers (covers.py)
async def test_a_playlists_cover_is_its_first_item_with_a_picture_asked_once_and_kept():
    from hk_core.music.config import Playlist
    from hk_core.music.covers import COVER_RETRY, COVER_TTL, Covers
    asked, now = [], [0.0]
    items = {"a://playlist/1": {"item_id": "1", "provider": "a", "media_type": "playlist"},        # no picture of its own
             "a://album/2": {"item_id": "2", "provider": "a", "media_type": "album", "image": "/img/album2"},
             "a://album/3": {"item_id": "3", "provider": "a", "media_type": "album", "image": "/img/album3"},
             "a://playlist/4": {"item_id": "4", "provider": "a", "media_type": "playlist"},
             "a://playlist/5": {"item_id": "5", "provider": "a", "media_type": "playlist"}}
    songs = {"1": [{"image": None}, {"image": None, "album": {"image": "/img/song-album"}}], "4": [{"image": None}],
             "5": [{"image": "/img/song-own"}]}
    broken = set()

    async def read(command, **args):
        asked.append((command, args.get("uri") or args.get("item_id")))
        if command == "music/item_by_uri":
            if args["uri"] in broken or args["uri"] not in items:
                raise ConnectionError("no")
            return items[args["uri"]]
        return songs[args["item_id"]]

    covers = Covers(read, lambda item: item.get("image") if isinstance(item, dict) else None, lambda: now[0])
    pls = [Playlist("p1", "One", "mdi:a", ["a://playlist/1", "a://album/2"]),      # its songs' album first
           Playlist("p2", "Two", "mdi:b", ["a://playlist/4", "a://album/3", "a://album/2"]),   # empty, then the album
           Playlist("p3", "Three", "mdi:c", ["a://playlist/5"]),                  # a song's own picture
           Playlist("p4", "Four", "mdi:d", ["a://playlist/gone", "a://playlist/4"])]   # nothing, nothing, nothing
    assert covers.images(pls) == {}, "nothing is asked until a refresh"
    assert await covers.refresh(pls) is True
    assert covers.images(pls) == {"p1": "/img/song-album", "p2": "/img/album3", "p3": "/img/song-own"}
    # the items after the first with a picture are never asked for
    assert ("music/item_by_uri", "a://album/2") not in asked
    n = len(asked)
    assert await covers.refresh(pls) is False and len(asked) == n, "kept: a second refresh asks for nothing new"
    # an item that could not be read is asked again after COVER_RETRY, not before
    broken.add("a://playlist/1")
    now[0] = COVER_RETRY - 1
    assert await covers.refresh(pls) is False and len(asked) == n
    # past COVER_TTL everything is asked again; one Music Assistant cannot answer for keeps the picture it had
    now[0] = COVER_TTL + 1
    assert await covers.refresh(pls) is False
    assert covers.images(pls)["p1"] == "/img/song-album" and len(asked) > n
    # a playlist that no longer holds an item forgets it
    await covers.refresh([pls[2]])
    assert covers.images(pls) == {"p3": "/img/song-own"}


def test_the_clients_playlists_carry_a_cover_where_there_is_one(cfg):
    plain = cfg.as_client(None)["playlists"]
    assert all("image" not in p for p in plain) and all("image" not in o for p in plain for o in p.get("options", []))
    got = cfg.as_client(None, {"pl_fav": "/ma/imageproxy/aa", "pl_90s": "/ma/imageproxy/dd"})["playlists"]
    assert got[0] == {"name": "Favorites", "icon": plain[0]["icon"], "key": "pl_fav", "uris": ["library://playlist/147"],
                      "image": "/ma/imageproxy/aa"}
    assert "image" not in got[1], "no cover: the screen draws its gradient"
    decades = got[2]
    assert decades["image"] == "/ma/imageproxy/dd", "the choices' pill: its first choice that has a picture"
    assert decades["options"] == [{"name": "1980s", "key": "pl_80s", "uris": ["library://playlist/148"]},
                                  {"name": "1990s", "key": "pl_90s", "uris": ["library://playlist/155"], "image": "/ma/imageproxy/dd"}]


def test_a_join_leaves_out_the_players_that_are_gone():
    """2026-11-14: a HomePod Music Assistant had taken out (locked out of pairing) was still asked to join, and Mantel
    waited for it, then broke the group up. A gone player is left out; the leader never is (one that is gone still fails)."""
    from hk_core.music import engine as E

    class St:
        def __init__(self, state):
            self.state, self.attributes = state, {}

    class House:
        def __init__(self, states):
            self.states = states

        def state(self, entity):
            s = self.states.get(entity)
            return St(s) if s else None

    house = House({"media_player.a": "idle", "media_player.b": "unavailable", "media_player.c": "playing",
                   "media_player.d": "unknown", "media_player.lead": "unavailable"})
    players = ["media_player.lead", "media_player.a", "media_player.b", "media_player.c", "media_player.d", "media_player.e"]
    assert E.left_out(house, players, "media_player.lead") == ["media_player.b", "media_player.d", "media_player.e"]
    assert E.left_out(house, ["media_player.a", "media_player.c"], "media_player.a") == []


def test_a_pick_of_several_rooms_plays_in_the_rooms_that_are_there():
    """2026-11-14 (the owner): one speaker should not stop the others. A gone room is left out of a pick of several and
    named; one room alone, every room gone, or a name that isn't a room is left to validate's refusal."""
    from hk_core.music import engine as E

    class St:
        def __init__(self, state):
            self.state, self.attributes = state, {}

    class House:
        def __init__(self, states):
            self.states = states

        def state(self, entity):
            s = self.states.get(entity)
            return St(s) if s else None

    class Cfg:
        room_ids = {"media_player.a", "media_player.b", "media_player.c"}

    house = House({"media_player.a": "idle", "media_player.b": "unavailable", "media_player.c": "playing"})
    a, b, c = "media_player.a", "media_player.b", "media_player.c"
    assert E.drop_gone(house, Cfg, [a, b, c]) == ([a, c], [b])
    assert E.drop_gone(house, Cfg, [b]) == ([b], [])                           # alone: validate says why
    assert E.drop_gone(house, Cfg, [b, b]) == ([b, b], [])                      # every room gone
    assert E.drop_gone(house, Cfg, [a, "media_player.nope"]) == ([a, "media_player.nope"], [])  # not a room: refused later
