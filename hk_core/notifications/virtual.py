"""VIRTUAL ACCESSORIES: a thing a notification watches that is no entity of its own (a washer, a dishwasher).

Laundry's machines (phase 37) and the Dishwasher (phase 39) are each the status, the power and the leak sensor of a device, worked out by hk_core
into one state. So a notification watches a virtual accessory, `<prefix>.<id>`, whose state is read from the House's states (hk_core/notifications/
laundry.py and dishwasher.py say how). What is the same for both is here: finding the list the host answers, the ids, the name and the room.

The host asks the House for the list by a method name (`laundry_machines`, `dishwashers`), read with getattr as `camera_links` is: Mantel Server answers
the list it watches; Home Assistant has no server to hold a Done, so its House says nothing and the category is not offered there.
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from ..house import House, State

KINDS: dict[str, "Virtual"] = {}         # prefix -> the kind of virtual accessory that has it ("laundry." -> Laundry's)


class Virtual:
    def __init__(self, kind: str, method: str) -> None:
        self.kind, self.method, self.prefix = kind, method, kind + "."
        KINDS[self.prefix] = self

    def is_machine(self, eid: str | None) -> bool:
        return isinstance(eid, str) and eid.startswith(self.prefix)

    def machines(self, house: House) -> list[dict[str, Any]]:
        """The house's list, as hk_core saves it ([] where the host has none)."""
        got = getattr(house, self.method, None)
        out = got() if callable(got) else []
        return [dict(m) for m in out if isinstance(m, Mapping) and m.get("id")] if isinstance(out, (list, tuple)) else []

    def vid(self, m: Mapping[str, Any]) -> str:
        return self.prefix + str(m["id"])

    def machine(self, house: House, eid: str) -> dict[str, Any] | None:
        return next((m for m in self.machines(house) if self.vid(m) == eid), None)

    def candidates(self, house: House) -> list[str]:
        return sorted(self.vid(m) for m in self.machines(house))

    def signature(self, house: House) -> tuple[str, ...]:
        """Which there are, so a host can tell when one came or went."""
        return tuple(self.candidates(house))

    def name(self, house: House, eid: str) -> str | None:
        m = self.machine(house, eid)
        return str(m.get("name") or m["id"]) if m else None

    def area_id(self, house: House, eid: str) -> str | None:
        m = self.machine(house, eid)
        return (m.get("area") or None) if m else None


def of(eid: str | None) -> Virtual | None:
    """The kind of virtual accessory an entity id is, or None (a real entity)."""
    return next((v for p, v in KINDS.items() if isinstance(eid, str) and eid.startswith(p)), None)


def raw(st: State | None) -> dict[str, Any] | None:
    return {"s": st.state, "a": dict(st.attributes)} if st is not None else None


def raw_states(house: House, eids: Any) -> dict[str, dict[str, Any]]:
    """The states of `eids` in Mantel's store shape ({entity: {s, a}}), the shape hk_core's rules read; the ones the house lacks are left out."""
    out: dict[str, dict[str, Any]] = {}
    for e in eids:
        got = raw(house.state(e))
        if got is not None:
            out[e] = got
    return out
