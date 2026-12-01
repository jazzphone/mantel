"""THE DISHWASHER'S NOTIFICATIONS (phase 39, docs/phase39/DISHWASHER.md; Settings -> Notifications -> Dishwasher, as Laundry's).

A dishwasher is no entity of its own: it is its circuit's watts, its leak sensor and Mantel Server's held Done (hk_core/dishwasher.py reads them
into one state). So the notification's accessory is a VIRTUAL one, `dishwasher.<id>` (hk_core/notifications/virtual.py), and its state is
hk_core.dishwasher.state_of's:

    done      a run that ended, held by Mantel Server until Clear, the next run or Clear After
    leak      its leak sensor says wet (ahead of everything else)
    <step>    washing, heating, drying, paused, off, offline

The rest is the rules' own (rules.fires / rules.words call `fires` and `words` below): Is Done, Water Leak and Starts are changes of that state,
and Goes Off When, Only When, Mute 1 Hour and Not Again For work as they do for any accessory.

The host asks the House for the dishwashers (`dishwashers()`): Mantel Server answers the ones it watches; Home Assistant has no server to hold a
Done, so its House says nothing and the Dishwasher is not offered there. There is no Dishwasher page: a tap opens its sheet (hk-notify.js).
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from .. import dishwasher as R
from ..house import House, State
from .virtual import Virtual, raw_states

V = Virtual("dishwasher", "dishwashers")
PREFIX, KIND = V.prefix, V.kind
SENSOR = R.SENSOR          # Mantel Server's own sensor: a run ending or a Done cleared changes it with no entity of the house changing

# Goes Off When: (key, label)
CHOICES = [("done", "Is Done"), ("leak", "Water Leak"), ("start", "Starts")]
# the state a dishwasher was in before it started: ready, or waiting to be unloaded (a pause, a leak, offline or unknown are not a start)
_READY = ("off", "done")

is_machine, machines, vid, machine = V.is_machine, V.machines, V.vid, V.machine
candidates, signature, name, area_id = V.candidates, V.signature, V.name, V.area_id


def note(house: House, eid: str) -> str:
    """What the page's list says under the name: nothing (the name says it)."""
    return ""


def watches(d: Mapping[str, Any]) -> set[str]:
    """The entities of the house whose change can change what a dishwasher is doing: its watts, its leak sensor, and the sensor that holds its Done."""
    return {e for e in (d.get("power"), d.get("leak")) if isinstance(e, str) and e} | {R.SENSOR}


def roles(ds: list[dict[str, Any]]) -> set[str]:
    out: set[str] = set()
    for d in ds:
        out |= watches(d)
    return out


def read(house: House, d: Mapping[str, Any], prev: State | None = None) -> State:
    """The dishwasher's virtual state: what it is doing now (hk_core.dishwasher.state_of folds in the held Done and the leak)."""
    state = R.state_of(d, raw_states(house, [e for e in (d.get("power"), d.get("leak"), R.SENSOR) if e]))
    if prev is not None and prev.state == state:
        return prev
    return State(vid(d), state, {})


def fires(when: str, o: str, n: str) -> bool:
    """Whether the dishwasher going from state `o` to `n` sets off a notification that goes off `when` (rules.fires has ruled out an unknown
    old state and no change)."""
    if when == "done":
        return n == "done" and o not in ("offline", "leak")      # (a Done back from offline, or from a leak that hid it, is no news)
    if when == "leak":
        return n == "leak"
    return R.runs(n) and n != "paused" and o in _READY


def words(name: str, new: Any, fired_on: str | None = None) -> tuple[str, str]:
    """(title, message): "Dishwasher is done" and "Ready to unload."; a leak and a start the same way."""
    n = fired_on if fired_on is not None else (new[0] if new else "")
    if n == "done":
        return "%s is done" % name, "Ready to unload."
    if n == "leak":
        return "%s has a water leak" % name, "Check the floor around it."
    return "%s started" % name, ""
