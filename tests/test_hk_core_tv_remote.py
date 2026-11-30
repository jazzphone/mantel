"""hk_core.tv_remote: the TV sets and what their remote sends, the screens' hk-tv.js rules for the app. Fictional house."""
from __future__ import annotations

from hk_core import tv_remote as R

TV, ATV, LG = "media_player.living_room_tv", "media_player.living_room_apple_tv", "media_player.den_tv"
STATES = {
    TV: {"s": "on", "a": {"friendly_name": "Living Room TV", "device_class": "tv", "source": "HDMI 1",
                          "source_list": ["HDMI 1", "HDMI 2", "Antenna"], "supported_features": 4 | 8 | 128 | 256 | 2048,
                          "volume_level": 0.2}},
    ATV: {"s": "playing", "a": {"friendly_name": "Living Room Apple TV", "app_name": "Nature", "media_title": "Coast",
                                "source_list": ["Nature", "Movies", "Settings"], "app_id": "com.example.nature"}},
    "remote.living_room_apple_tv": {"s": "on", "a": {}},
    LG: {"s": "off", "a": {"friendly_name": "Den TV", "device_class": "tv", "source_list": ["Live TV", "HDMI 1"],
                           "supported_features": 1024 | 128}},
    "media_player.kitchen_speaker": {"s": "idle", "a": {"device_class": "speaker", "app_id": "x", "source_list": ["a"]}},
    "sensor.hk_tv": {"s": "2", "a": {"inputs": {TV: "HDMI 1"}, "apps": [{"id": "com.example.movies", "name": "Movies"}]}},
}
ENTRIES = {TV: {"platform": "samsungtv", "device_id": "d1"}, ATV: {"platform": "apple_tv", "device_id": "d2"},
           "remote.living_room_apple_tv": {"platform": "apple_tv", "device_id": "d2"}, LG: {"platform": "webostv"},
           "media_player.kitchen_speaker": {"platform": "music_assistant"}}
AREAS = {TV: "living", ATV: "living", "remote.living_room_apple_tv": "living", LG: "den"}


def the_sets():
    return R.sets(STATES, ENTRIES, AREAS, [], {"living": "Living Room", "den": "Den"})


def test_a_tv_pairs_with_the_player_in_its_room_and_speakers_are_not_players():
    sets = the_sets()
    assert [(s["tv"], s["player"]) for s in sets] == [(LG, None), (TV, ATV)]
    living = sets[1]
    assert living["room"] == "Living Room" and living["input"] == "HDMI 1"          # learned (sensor.hk_tv)
    assert living["remotes"] == {"player": "remote.living_room_apple_tv", "tv": None, "player_kind": "apple_tv",
                                 "tv_kind": "samsungtv"}


def test_the_saved_wiring_wins_and_none_keeps_a_tv_alone():
    sets = R.sets(STATES, ENTRIES, AREAS, [{"tv": TV, "player": "none", "hidden": ["Antenna"]}])
    assert [(s["tv"], s["player"]) for s in sets] == [(LG, None), (TV, None), (None, ATV)]
    assert [i["name"] for i in R.look(sets[1], STATES)["inputs"]] == ["HDMI 1", "HDMI 2"]


def test_the_arrows_go_to_what_is_on_screen_and_each_brand_has_its_words():
    living = the_sets()[1]
    cmds = R.commands(living, STATES)
    assert R.look(living, STATES)["arrows"] == "player"
    assert cmds["keys"]["back"] == {"domain": "remote", "service": "send_command",
                                    "entity_id": "remote.living_room_apple_tv", "data": {"command": "menu"}}
    den = the_sets()[0]
    assert R.key(den, "tv", "select") == {"domain": "webostv", "service": "button", "entity_id": LG,
                                          "data": {"button": "ENTER"}}
    assert R.key(den, "tv", "play_pause") == {"domain": "media_player", "service": "media_play_pause", "entity_id": LG,
                                              "data": {}}
    assert R.key(den, "tv", "jump") is None


def test_volume_power_inputs_and_opening_an_app():
    living, den = the_sets()[1], the_sets()[0]
    assert R.volume(living, STATES)["mode"] == "set" and R.volume(living, STATES)["entity"] == TV
    assert R.volume(den, STATES)["mode"] is None                          # off: nothing to turn up
    assert [(c["service"], c["entity_id"]) for c in R.power(living, STATES)] == [("turn_off", ATV), ("turn_off", TV)]
    assert [(c["service"], c["entity_id"]) for c in R.power(den, STATES)] == [("turn_on", LG)]
    cmds = R.commands(living, STATES)
    assert cmds["inputs"]["HDMI 2"]["data"] == {"source": "HDMI 2"} and set(cmds["volume"]) == {"up", "down", "mute"}
    assert cmds["volume"]["mute"]["data"] == {"is_volume_muted": True}
    assert R.open_app(living, STATES, "Movies")[-1] == {"domain": "media_player", "service": "select_source",
                                                         "entity_id": ATV, "data": {"source": "Movies"}}
    apps = R.apps(living, STATES, STATES["sensor.hk_tv"]["a"]["apps"])
    assert apps[0] == {"name": "Movies", "id": "com.example.movies"} and [a["name"] for a in apps[1:]] == ["Nature", "Settings"]
