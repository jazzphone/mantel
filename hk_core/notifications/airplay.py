"""A NOTIFICATION FULL SCREEN ON AIRPLAY SCREENS (2026-12-31, the owner: "is it possible for mantel to airplay items to my
HomeViews when a sensor is triggered?"), the decision in plain data.

A notification may name the paired screens that show it when it goes off (``airplay``: their ids; none until someone
turns one on). What sets it off, how often, only when home, and Mute 1 Hour are the notification's own. This module says

    goes(house, opts, payload)      the screens it goes to: none during Do Not Disturb, unless it is Important
    card(house, payload)            what it says, its look (red, camera, black), how long it stays and its sound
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
from . import rules
from .accessories import camera_for, camera_pairs, members
from .const import CONF_DND
from .dnd import dnd_on
from .tv import LINE_MAX, TITLE_MAX, _short, clean, clock, color_of, room

SCREEN = re.compile(r"^s[0-9a-f]{12}$")        # cameras/airplay_out/screens.py's ids
SCREENS_MAX = 8                                # cameras/airplay_out/camera.py's MAX_AT_ONCE
SECONDS = 30                                   # a camera's
LOOKS = {"red": (60, "alarm"), "camera": (SECONDS, None), "black": (10, "chime")}       # how long, and its sound
# how loud a camera's own sound is in its notification, of what the camera sends (``live_tv.camera_sound``; 2027-01-01, the
# owner, of a garage door on every screen at once: "It was pretty loud"). The screens' own volume is never touched.
CAMERA_SOUND = {"off": 0.0, "low": 0.12, "medium": 0.35, "full": 1.0}
CAMERA_SOUND_DEFAULT = "low"
TEST_S = 10                                    # Send Test: an emergency's is short, and says it is one
# a stock message -> the headline it makes, with the accessory's name as its line ("Smoke Detected", "Hall Smoke Alarm")
HEADLINES = {"Smoke detected.": "Smoke Detected", "Carbon monoxide detected.": "Carbon Monoxide",
             "Water detected.": "Water Leak", "The alarm is going off.": "Alarm Going Off"}
BUSY = ("playing", "paused", "buffering")


def screens(v: Any) -> list[str] | None:
    """The screens as saved, each once and in their order, or None: not a list of screens."""
    if not isinstance(v, list) or len(v) > SCREENS_MAX or not all(isinstance(s, str) and SCREEN.match(s) for s in v):
        return None
    return list(dict.fromkeys(v))


def goes(house: House, opts: Mapping[str, Any], payload: Mapping[str, Any], now: datetime | None = None) -> list[str]:
    if payload.get("type") != "notification":
        return []
    if not payload.get("important") and dnd_on(house, opts.get(CONF_DND), now):
        return []
    return screens(payload.get("airplay")) or []


def emergency(house: House, payload: Mapping[str, Any]) -> bool:
    """Smoke, carbon monoxide, a leak or the alarm, marked Important and going off now (not its all-clear)."""
    if not payload.get("important") or payload.get("kind") not in rules.IMPORTANT:
        return False
    st = house.state(str(payload.get("entity") or ""))
    return bool(payload.get("test")) or (st is not None and st.state in ("on", "triggered"))


def card(house: House, payload: Mapping[str, Any], now: datetime | None = None, camera: bool = True) -> dict[str, Any]:
    """``camera`` False: its camera can't be shown live, so it is a black one."""
    look = "red" if emergency(house, payload) else "camera" if camera and payload.get("camera") else "black"
    seconds, sound = LOOKS[look]
    kind, when = str(payload.get("kind") or "state"), house.local_time(now)
    title, line = clean(payload.get("title")) or "Notification", clean(payload.get("message"))
    foot, test = room(house, payload.get("entity")), bool(payload.get("test"))
    if line in HEADLINES:
        title, line = HEADLINES[line], title
    elif kind == "people" and line.endswith((" is home.", " left home.")):
        home = line.endswith(" is home.")
        title, line, foot = line.removesuffix(" is home.").removesuffix(" left home.") + (" Is Home" if home else " Left"), \
            "Arrived just now" if home else "Just now", ""
    if look == "camera":
        title = title.removesuffix(" Camera") or title
    icon = payload.get("icon")
    glyph = icon if isinstance(icon, str) and icon.startswith(("hk:", "mdi:")) else rules.look(kind)[0]
    return {
        "look": look, "title": _short(title, TITLE_MAX), "line": _short(line.removesuffix("."), LINE_MAX),
        "foot": "Test" if test and look == "red" else "" if foot.lower() in title.lower() else foot, "time": clock(when),
        # (smoke's own glyph is a cloud: across a room, a flame says it)
        "glyph": "hk:fire" if kind == "smoke" and look == "red" else glyph, "color": color_of(payload.get("tint")), "kind": kind,
        "day": [when.strftime("%a").upper(), when.day] if kind == "calendar" else None,
        "seconds": TEST_S if test and look == "red" else seconds,
        "sound": None if sound == "chime" and not payload.get("chime") else sound,
    }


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
