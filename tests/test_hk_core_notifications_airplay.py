"""hk_core.notifications.airplay: which AirPlay screens show a notification's camera."""
from datetime import datetime
from zoneinfo import ZoneInfo

from hk_core.house import State
from hk_core.notifications import airplay as A, settings as P
from hk_core.notifications.const import DEFAULTS

A1, B2 = "s0123456789ab", "sba9876543210"
NIGHT = {"dnd": {"schedule": False, "from": "22:00", "to": "07:00", "while": ["timer.night"]}}


class House:
    def __init__(self, **states):
        self.states = {k.replace("__", "."): State(k.replace("__", "."), v, {}) for k, v in states.items()}

    def state(self, eid):
        return self.states.get(eid)

    def local_time(self, when=None):
        return when or datetime(2026, 12, 31, 14, 0, tzinfo=ZoneInfo("America/New_York"))


def payload(**kw):
    return {"type": "notification", "camera": "camera.porch", "important": False, "airplay": [A1, B2], **kw}


def test_it_goes_to_the_screens_it_names_while_it_has_a_camera():
    h = House()
    assert A.goes(h, DEFAULTS, payload()) == [A1, B2]
    assert A.goes(h, DEFAULTS, payload(camera=None)) == [] == A.goes(h, DEFAULTS, payload(airplay=[]))
    assert A.goes(h, DEFAULTS, payload(type="popup")) == []


def test_do_not_disturb_holds_back_all_but_important():
    h = House(timer__night="active")
    assert A.goes(h, {**DEFAULTS, **NIGHT}, payload()) == []
    assert A.goes(h, {**DEFAULTS, **NIGHT}, payload(important=True)) == [A1, B2]
    assert A.goes(House(timer__night="idle"), {**DEFAULTS, **NIGHT}, payload()) == [A1, B2]


def test_music_is_never_interrupted():
    assert [A.free(s) for s in ("idle", "off", "unavailable", "playing", "paused", "buffering")] == \
        [True, True, True, False, False, False]


def test_what_is_saved_is_a_short_list_of_screens():
    check = P.FIELDS["airplay"]
    assert check([A1, B2, A1]) == [A1, B2] and check([]) == []
    for bad in (None, A1, ["den"], [1], ["s%012x" % i for i in range(9)]):
        try:
            check(bad)
        except P.Bad:
            continue
        raise AssertionError(bad)


def test_the_cameras_it_may_show():
    one = {"entity": "binary_sensor.porch_person", "snap": True, "camera": "camera.porch", "airplay": [A1]}
    assert A.cameras(House(), [one]) == ("camera.porch",)
    assert A.cameras(House(), [{**one, "airplay": []}, {**one, "snap": False}]) == ()
