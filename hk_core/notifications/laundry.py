"""LAUNDRY'S NOTIFICATIONS (phase 37, docs/phase37/PLAN.md; the "When It's Done" row of the Laundry page links here).

A machine is no entity of its own: a washer or a dryer is the status, the cycle step, the power and the door of one device (hk_core/laundry.py
finds them, or Accessories -> Laundry lists them). So the notification's accessory is a VIRTUAL one, `laundry.<machine id>`, and its state is
what the machine is doing, worked out here from the House's states:

    done      the machine's Done is held (Mantel Server's sensor.laundry_done lists its id), or it says done itself
    error     it needs help
    <step>    washing, drying, ... (hk_core.laundry.STATES), off, offline

The rest is the rules' own (rules.fires / rules.words call `fires` and `words` below): Is Done, Needs Help and Starts are changes of that
state, and Goes Off When, Only When, Mute 1 Hour and Not Again For work as they do for any accessory.

The host asks the House for the machines (`laundry_machines()`, read with getattr as `camera_links` is): Mantel Server answers the machines
it watches; Home Assistant has no server to hold a Done, so its House says nothing and Laundry is not offered there.
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from .. import laundry as R
from ..house import Entity, House, State

PREFIX = "laundry."
KIND = "laundry"

# Goes Off When: (key, label)
CHOICES = [("done", "Is Done"), ("error", "Needs Help"), ("start", "Starts")]
# the state a machine was in before it started: ready, or waiting to be unloaded (a pause, offline or unknown are not a start)
_READY = ("off", "done", "wrinkle")
_NO_CYCLE = ("", "unknown", "unavailable", "none")


def is_machine(eid: str | None) -> bool:
    return isinstance(eid, str) and eid.startswith(PREFIX)


def machines(house: House) -> list[dict[str, Any]]:
    """The house's machines, as hk_core.laundry saves them ([] where the host has none)."""
    got = getattr(house, "laundry_machines", None)
    out = got() if callable(got) else []
    return [dict(m) for m in out if isinstance(m, Mapping) and m.get("id")] if isinstance(out, (list, tuple)) else []


def vid(m: Mapping[str, Any]) -> str:
    return PREFIX + str(m["id"])


def machine(house: House, eid: str) -> dict[str, Any] | None:
    return next((m for m in machines(house) if vid(m) == eid), None)


def candidates(house: House) -> list[str]:
    return sorted(vid(m) for m in machines(house))


def signature(house: House) -> tuple[str, ...]:
    """Which machines there are, so a host can tell when one came or went."""
    return tuple(candidates(house))


def name(house: House, eid: str) -> str | None:
    m = machine(house, eid)
    return str(m.get("name") or m["id"]) if m else None


def note(house: House, eid: str) -> str:
    """What a machine is, for the page's list: Washer, Dryer or Washer & Dryer."""
    m = machine(house, eid) or {}
    return {"washer": "Washer", "dryer": "Dryer", "combo": "Washer & Dryer"}.get(str(m.get("kind")), "")


def area_id(house: House, eid: str) -> str | None:
    m = machine(house, eid)
    return (m.get("area") or None) if m else None


def watches(m: Mapping[str, Any]) -> set[str]:
    """The entities of the house whose change can change what a machine is doing: the ones that say whether it runs, its cycle step, and the
    sensor that holds its Done."""
    return {e for e in (m.get(r) for r in ("status", "phase", "running", "power")) if isinstance(e, str) and e} | {R.SENSOR}


def roles(ms: list[dict[str, Any]]) -> set[str]:
    out: set[str] = set()
    for m in ms:
        out |= watches(m)
    return out


def _raw(st: State | None) -> dict[str, Any] | None:
    return {"s": st.state, "a": dict(st.attributes)} if st is not None else None


def _states(house: House, eids: Any) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for e in eids:
        raw = _raw(house.state(e))
        if raw is not None:
            out[e] = raw
    return out


def _cycle(house: House, m: Mapping[str, Any]) -> str:
    """The cycle's words ("Towels") when the machine says them: its cycle control (picked, or found on its device), a select with real names;
    "" when it says codes, or nothing."""
    anchor = next((m[r] for r in ("status", "phase", "time") if m.get(r) and house.entity(m[r]) is not None), None)
    ent = house.entity(anchor) if anchor else None
    mine: list[Entity] = house.device_entities(ent.device_id) if ent is not None and ent.device_id else []
    entries = {e.entity_id: {"device_id": e.device_id, "disabled_by": "user" if e.disabled else None} for e in mine}
    if ent is not None:
        entries[ent.entity_id] = {"device_id": ent.device_id, "disabled_by": None}
    picked = m.get("cycle")
    states = _states(house, [e.entity_id for e in mine if e.domain == "select"] + ([picked] if isinstance(picked, str) else []))
    eid = R.controls_found(m, entries, states).get("cycle")
    st = states.get(eid or "")
    word = R.choice_word(st.get("s")) if st else None
    return word if word and word.lower() not in _NO_CYCLE else ""


def read(house: House, m: Mapping[str, Any], prev: State | None = None) -> State:
    """The machine's virtual state: what it is doing now (Done held beats off), and its cycle's words, found when it changes and kept from
    the load that ran until the next one."""
    eid = vid(m)
    held = house.state(R.SENSOR)
    done = held.attributes.get("machines") if held is not None else None
    latched = isinstance(done, Mapping) and str(m["id"]) in done
    state = R.state_of(m, _states(house, [m.get(r) for r in R.ROLES if m.get(r)]))
    if latched and not R.runs(state) and state not in ("error", "offline"):
        state = "done"
    if prev is not None and prev.state == state:
        return prev
    cycle = _cycle(house, m)
    if not cycle and prev is not None:
        cycle = str(prev.attributes.get("cycle") or "")
    return State(eid, state, {"cycle": cycle, "kind": m.get("kind")} if cycle else {"kind": m.get("kind")})


def fires(when: str, o: str, n: str) -> bool:
    """Whether the machine going from state `o` to `n` sets off a notification that goes off `when` (rules.fires has ruled out an unknown
    old state and no change)."""
    if when == "done":
        return n == "done" and o != "offline"          # (a machine that came back to a Done held for a while is no news)
    if when == "error":
        return n == "error"
    return R.runs(n) and n != "paused" and o in _READY


def words(name: str, new: Any, fired_on: str | None = None) -> tuple[str, str]:
    """(title, message): "Washer & Dryer is done" and the cycle ("Towels") when it is known; Needs Help and Starts the same way."""
    n = fired_on if fired_on is not None else (new[0] if new else "")
    attrs = new[1] if new else {}
    cycle = str(attrs.get("cycle") or "").strip()
    what = "is done" if n == "done" else "needs help" if n == "error" else "started"
    return "%s %s" % (name, what), cycle
