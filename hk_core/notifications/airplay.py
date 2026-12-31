"""A NOTIFICATION'S CAMERA ON AIRPLAY SCREENS (2026-12-31, the owner: "is it possible for mantel to airplay items to my
HomeViews when a sensor is triggered?"), the decision in plain data.

A notification that has a camera may name the paired screens that show it, live, when it goes off (``airplay``: their
ids). What sets it off, how often, only when home, and Mute 1 Hour are the notification's own. This module says

    goes(house, opts, payload)      the screens it goes to: none during Do Not Disturb, unless it is Important
    free(state)                     whether a screen's speaker is doing nothing a camera would interrupt
    cameras(house, items)           every camera the notifications as saved may show (what the host may view for them)

and the host plays it (Mantel: features/airplay_alerts.py).
"""
from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from datetime import datetime
from typing import Any

from ..house import House
from .accessories import camera_for, camera_pairs, members
from .const import CONF_DND
from .dnd import dnd_on

SCREEN = re.compile(r"^s[0-9a-f]{12}$")        # cameras/airplay_out/screens.py's ids
SCREENS_MAX = 8                                # cameras/airplay_out/camera.py's MAX_AT_ONCE
SECONDS = 30
BUSY = ("playing", "paused", "buffering")


def screens(v: Any) -> list[str] | None:
    """The screens as saved, each once and in their order, or None: not a list of screens."""
    if not isinstance(v, list) or len(v) > SCREENS_MAX or not all(isinstance(s, str) and SCREEN.match(s) for s in v):
        return None
    return list(dict.fromkeys(v))


def goes(house: House, opts: Mapping[str, Any], payload: Mapping[str, Any], now: datetime | None = None) -> list[str]:
    if payload.get("type") != "notification" or not payload.get("camera"):
        return []
    if not payload.get("important") and dnd_on(house, opts.get(CONF_DND), now):
        return []
    return screens(payload.get("airplay")) or []


def free(state: Any) -> bool:
    return state not in BUSY


def cameras(house: House, items: Iterable[Mapping[str, Any]]) -> tuple[str, ...]:
    """As banner.build chooses each one's: a camera's own live view, the notification's camera, else its accessory's."""
    out: set[str | None] = set()
    for item in items:
        it = dict(item)
        if not it.get("airplay") or not it.get("snap"):
            continue
        if it.get("category") == "cameras":
            out |= {p["view"] for p in camera_pairs(house, it) if p["on"]}
        elif it.get("camera"):
            out.add(it["camera"])
        elif it.get("category"):
            out |= {camera_for(house, e) for e in members(house, it)}
    return tuple(sorted(c for c in out if c))
