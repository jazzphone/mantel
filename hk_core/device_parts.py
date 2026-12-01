"""A DEVICE'S OTHER PARTS (the iPhone app's CarPlay pages on a HomeView, 2026-11-30, the owner: "Can you add these?"): a
camera's own light and lock, and the battery of a sensor Security watches -- what the website finds in the registries
(hk-strategy-rooms.js ``cameraParts``; hk-headers-security-vacuum.js Device Care), worked out here for a client that
does not hold the house's registries.

Pure: ``entries`` is the entity registry by entity id (Home Assistant's entries: ``device_id``, ``hidden_by``,
``entity_category``), ``states`` the house's states in the store's shape (``{"s": state, "a": attributes}``), and
``by_device`` what ``by_device(entries)`` answers (built once per registry load by the host).
"""
from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from typing import Any

LIGHT_SWITCH = re.compile(r"light|flood|spot|lamp")
LOW_BATTERY = 20                # Settings -> Pages -> Security's Low Battery as it ships (security.low_battery)


def by_device(entries: Mapping[str, Mapping[str, Any]]) -> dict[str, list[str]]:
    """Each device's entities, A to Z."""
    out: dict[str, list[str]] = {}
    for eid, e in entries.items():
        dev = e.get("device_id") if isinstance(e, Mapping) else None
        if isinstance(dev, str) and dev:
            out.setdefault(dev, []).append(eid)
    for v in out.values():
        v.sort()
    return out


def _usable(e: Mapping[str, Any] | None) -> bool:
    return e is not None and bool(e) and not e.get("hidden_by") and not e.get("disabled_by") and not e.get("entity_category")


def camera_keys(camera: str, entries: Mapping[str, Mapping[str, Any]], by_dev: Mapping[str, list[str]]) -> list[dict[str, str]]:
    """The camera's own light and lock, as its sheet's keys: [{entity_id, kind}], the light first. A light is a light of
    its device, or a switch named for one (a floodlight, a spotlight); the lock is its device's lock."""
    dev = (entries.get(camera) or {}).get("device_id")
    if not dev:
        return []
    mine = [k for k in by_dev.get(dev, []) if k != camera and _usable(entries.get(k))]
    light = next((k for k in mine if k.startswith("light.") or (k.startswith("switch.") and LIGHT_SWITCH.search(k))), None)
    lock = next((k for k in mine if k.startswith("lock.")), None)
    out = []
    if light:
        out.append({"entity_id": light, "kind": "light"})
    if lock:
        out.append({"entity_id": lock, "kind": "lock"})
    return out


def _level(st: Mapping[str, Any] | None) -> float | None:
    if not st:
        return None
    s = st.get("s")
    if s is None:
        return None
    try:
        v = float(s)
    except (TypeError, ValueError):
        return None
    return v if v == v else None


def low_level(headers: Mapping[str, Any] | None) -> int:
    """Device Care's low battery in percent (settings.headers.security.low_battery as saved)."""
    sec = (headers or {}).get("security")
    v = sec.get("low_battery") if isinstance(sec, Mapping) else None
    return v if isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= 100 else LOW_BATTERY


def batteries(ids: Iterable[str], entries: Mapping[str, Mapping[str, Any]], by_dev: Mapping[str, list[str]],
              states: Mapping[str, Mapping[str, Any]]) -> dict[str, str]:
    """{battery sensor: the watched entity it powers}: the battery sensors on the watched entities' own devices."""
    out: dict[str, str] = {}
    for eid in ids:
        dev = (entries.get(eid) or {}).get("device_id")
        if not dev:
            continue
        for k in by_dev.get(dev, []):
            if k in out or not k.startswith("sensor."):
                continue
            a = (states.get(k) or {}).get("a") or {}
            if a.get("device_class") == "battery":
                out[k] = eid
    return out


def low_batteries(found: Mapping[str, str], states: Mapping[str, Mapping[str, Any]], limit: int) -> list[dict[str, Any]]:
    """[{entity_id, of, level}] for each battery at or under `limit` percent, the lowest first (Device Care's order)."""
    low = []
    for bat, of in found.items():
        n = _level(states.get(bat))
        if n is not None and n <= limit:
            low.append({"entity_id": bat, "of": of, "level": round(n)})
    low.sort(key=lambda x: (x["level"], x["entity_id"]))
    return low
