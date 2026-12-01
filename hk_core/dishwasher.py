"""The Dishwasher: a dishwasher read from its circuit's watts, the rules with no host in them (phase 39, 2026-11-30, the owner;
docs/phase39/DISHWASHER.md).

THE ASK: a Dishwasher accessory that works like Laundry (a Home Grid block, a sheet, a room tile, a chip, Done held until
someone clears it), set up under Accessories -> Dishwasher, with a drawing of its own. A house's dishwasher often has no
integration, only a power monitor on its circuit, so what it is doing comes from the power pattern (hk_core/power_runs.py):
Off, then Running -- Washing, Heating, Drying by the watts -- or Paused, then Done, held by Mantel Server until Clear, the
next run or Clear After hours (Laundry's latch, shared: mantel_server/features/held_done.py). Time left is learned from
the runs Mantel has seen. A leak sensor's wet is ahead of everything; its "unknown" is dry (a leak sensor reports only when
it gets wet: the owner, 2026-11-30).

THE DISHWASHERS (settings.features.dishwasher): a list the Accessories page writes, each {id, name, area, power, energy,
leak, on, heat}. Empty, ``found`` finds one: a power sensor named for a dishwasher, or the watts a dishwasher-named energy
sensor is summed from (a circuit monitor's channel, named for nothing, is the usual case).

SHARED as Mantel's own sensor.hk_dishwasher, its attribute `dishwashers` {id: {state, phase, start, ends, left, usual,
kwh, done, last, trace}} (features/dishwasher.py): every screen reads that one state, the leak sensor, and the watts on the
sheet. HK Frontend inside Home Assistant has no server: there it reads Running or Off from the watts alone (``state_of``).

An integration can take over later: STATUS_ROLES are kept for it (not built: the owner's dishwasher has none).
"""
from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

from . import laundry as L
from . import power_runs as P

SENSOR = "sensor.hk_dishwasher"         # Mantel's own: attribute `dishwashers` is {id: what it is doing}, for every screen
CLEAR = "dishwasher_done_clear"         # script.dishwasher_done_clear {dishwasher}: the Clear key, through the gateway
ICON = "mdi:dishwasher"
GLYPH = "hk:dishwasher"
STATES = ("off", "washing", "heating", "drying", "paused", "done", "leak", "offline")
RUNNING = ("washing", "heating", "drying", "paused")
NAMES = {"off": "Off", "washing": "Washing", "heating": "Heating", "drying": "Drying", "paused": "Paused", "done": "Done",
         "leak": "Water Leak", "offline": "Unavailable"}
CLEAR_AFTER = L.CLEAR_AFTER             # hours; 0 is until cleared (the owner, 2026-11-30: 4 by default, as Laundry's)
DEFAULT_CLEAR = L.DEFAULT_CLEAR
MAX = 4
ROLES: dict[str, tuple[str, ...]] = {
    "power": ("sensor",),               # watts: what it is doing
    "energy": ("sensor",),              # kWh: a run's energy where picked (else the watts, summed)
    "leak": ("binary_sensor",),
}
STATUS_ROLES = ("status", "phase", "time")   # (kept for an integration; none read yet)
DISH = re.compile(r"dish_?washer|dishwash")


class Invalid(ValueError):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def _watts(v: Any, default: int, lo: int, hi: int) -> int:
    if v is None:
        return default
    if not isinstance(v, int) or isinstance(v, bool) or not lo <= v <= hi:
        raise Invalid("choice")
    return v


def dishwasher(v: Any) -> dict[str, Any]:
    """One dishwasher as the Accessories page saves it, checked; Invalid names why not."""
    if not isinstance(v, dict) or set(v) - {"id", "name", "area", "on", "heat", *ROLES}:
        raise Invalid("choice")
    did, name, area = v.get("id"), v.get("name"), v.get("area")
    if not isinstance(did, str) or not L.SLUG.match(did):
        raise Invalid("choice")
    if not isinstance(name, str) or not 0 < len(name.strip()) <= 40:
        raise Invalid("text")
    if area not in (None, "") and not (isinstance(area, str) and L.AREA.match(area)):
        raise Invalid("choice")
    on, heat = _watts(v.get("on"), P.ON, 1, 500), _watts(v.get("heat"), P.HEAT, 50, 5000)
    if heat <= on:
        raise Invalid("choice")
    out: dict[str, Any] = {"id": did, "name": name.strip(), "area": area or None, "on": on, "heat": heat}
    for role, domains in ROLES.items():
        e = v.get(role)
        if e in (None, ""):
            out[role] = None
            continue
        m = L.ENTITY.match(e) if isinstance(e, str) else None
        if not m or m.group(1) not in domains:
            raise Invalid("entity")
        out[role] = e
    if not out["power"]:
        raise Invalid("required")          # nothing would say whether it runs
    return out


def dishwashers(v: Any) -> list[dict[str, Any]]:
    """settings.features.dishwasher: up to MAX, each id once."""
    if v in (None, ""):
        return []
    if not isinstance(v, list) or len(v) > MAX:
        raise Invalid("list")
    out = [dishwasher(x) for x in v]
    if len({d["id"] for d in out}) != len(out):
        raise Invalid("choice")
    return out


def clear_after(v: Any) -> int:
    if not isinstance(v, int) or isinstance(v, bool) or v not in CLEAR_AFTER:
        raise Invalid("choice")
    return v


# ------------------------------------------------------------ finding it (hk-dishwasher.js `found`, the same)
def _text(eid: str, entries: Mapping[str, Mapping[str, Any]], states: Mapping[str, Mapping[str, Any]]) -> str:
    e, st = entries.get(eid) or {}, states.get(eid) or {}
    return L.tidy(eid.split(".", 1)[-1] + " " + str(e.get("name") or (st.get("a") or {}).get("friendly_name") or ""))


def _area(eid: str | None, entries: Mapping[str, Mapping[str, Any]], devices: Mapping[str, Mapping[str, Any]]) -> str | None:
    e = entries.get(eid or "") or {}
    return e.get("area_id") or (devices.get(e.get("device_id") or "") or {}).get("area_id")


def may_find(eids: Any) -> bool:
    """Whether entities that came or went could change what ``found`` finds: one named for a dishwasher (Mantel Server asks
    this per batch, never the whole house again: Slow-tablets.md, "The server's side")."""
    return any(DISH.search(L.tidy(str(e))) for e in eids)


def found(entries: Mapping[str, Mapping[str, Any]], devices: Mapping[str, Mapping[str, Any]],
          states: Mapping[str, Mapping[str, Any]]) -> list[dict[str, Any]]:
    """The dishwasher a house has with nothing saved: its watts (a power sensor named for it, else the power sensor a
    dishwasher-named energy sensor is summed from), that energy sensor, and a leak sensor named for it. [] with no watts."""
    def a(eid: str) -> Mapping[str, Any]:
        return (states.get(eid) or {}).get("a") or {}

    named = sorted(e for e in states if e.startswith(("sensor.", "binary_sensor.")) and DISH.search(_text(e, entries, states))
                   and not (entries.get(e) or {}).get("disabled_by"))
    power = next((e for e in named if e.startswith("sensor.") and a(e).get("device_class") == "power"), None)
    energy = None
    for e in named:
        src = a(e).get("source")
        if e.startswith("sensor.") and a(e).get("device_class") == "energy" and isinstance(src, str) and src.startswith("sensor."):
            if power is None and a(src).get("device_class") in (None, "power"):
                power = src                                  # (its source may come in a later batch than it)
            if src == power:
                energy = e
                break
    if power is None:
        return []
    if energy is None:
        dev = (entries.get(power) or {}).get("device_id")
        energy = next((e for e in named if e.startswith("sensor.") and a(e).get("device_class") == "energy"
                       and dev and (entries.get(e) or {}).get("device_id") == dev), None)
    leak = next((e for e in named if e.startswith("binary_sensor.") and (a(e).get("device_class") in ("moisture", "water")
                                                                        or re.search(r"leak|water", e))), None)
    area = _area(leak, entries, devices) or _area(energy, entries, devices) or _area(power, entries, devices)
    return [{"id": "dishwasher", "name": "Dishwasher", "area": area, "power": power, "energy": energy, "leak": leak,
             "on": P.ON, "heat": P.HEAT}]


# ------------------------------------------------------------ what it is doing
def wet(st: Mapping[str, Any] | None) -> bool:
    """A leak sensor that says wet. "unknown" is dry: it reports only when it gets wet; "unavailable" says nothing."""
    return st is not None and L.tidy(st.get("s")) in ("on", "wet", "true", "detected", "leak")


def state_of(d: Mapping[str, Any], states: Mapping[str, Any]) -> str:
    """One of STATES ({entity: {s, a}}, Mantel's store shape): a leak first, then what Mantel Server says (its sensor), else
    the watts alone (Running reads as Washing; HK Frontend inside Home Assistant, with no server)."""
    if wet(states.get(d.get("leak") or "")):
        return "leak"
    ours = (((states.get(SENSOR) or {}).get("a") or {}).get("dishwashers") or {}).get(d.get("id"))
    if isinstance(ours, Mapping):
        if ours.get("done"):
            return "done"
        st = ours.get("state")
        if st == "running":
            return ours.get("phase") if ours.get("phase") in P.PHASES else "washing"
        if st in ("paused", "offline", "off"):
            return st
    pw = states.get(d.get("power") or "")
    if pw is None:
        return "offline"
    w = P.number(pw.get("s"))
    if w is None:
        return "offline" if L.tidy(pw.get("s")) == "unavailable" else "off"
    return "washing" if w >= float(d.get("on") or P.ON) else "off"


def runs(state: str) -> bool:
    return state in RUNNING
