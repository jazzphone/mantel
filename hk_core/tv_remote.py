"""THE TV REMOTE, as data (the iPhone app's CarPlay Watch tab, 2026-11-29): which TVs the house has, the streaming
player beside each, and what each key, the power and the volume send -- the screens' own rules (web/hk/modules/hk-tv.js:
``sets``, ``remoteOf``, ``press``, ``volumeOf``, ``power``) for a client that cannot work them out itself.

A SET is a TV and the player in its room (an Apple TV, a Roku), or a player with no TV in its room, or a TV alone;
Accessories -> TVs (``features.tv_sets``, hk_core.tv.tv_set) may name the player, the input it shows on, where the volume
goes and the inputs to hide. A key goes to whatever is on screen: the player's remote when the TV shows the player (or there
is no TV), the TV's own otherwise. Each command is one service call the app sends through ``/api/app/command`` as the person,
so the gateway decides and audits it as it does the screens'.

Pure: states are ``{entity_id: {"s": state, "a": attributes}}``, registry entries ``{entity_id: {platform, device_id,
hidden_by, ...}}`` and each entity's area ``{entity_id: area_id}``.
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

SENSOR = "sensor.hk_tv"
KEYS = ("up", "down", "left", "right", "select", "back", "home", "play_pause")
OFF = frozenset({"off", "standby", "unavailable", "unknown", ""})
F_VOLUME_SET, F_VOLUME_MUTE, F_TURN_ON, F_TURN_OFF, F_VOLUME_STEP = 4, 8, 128, 256, 1024
# A REMOTE KEY, BY BRAND (hk-tv.js REMOTES): (how it is sent, {key: its word}). "remote" is remote.send_command to the
# device's remote entity; webOS has no remote entity, its buttons are a service on the TV.
REMOTES: dict[str, tuple[str, dict[str, str | None]]] = {
    "apple_tv": ("remote", {"up": "up", "down": "down", "left": "left", "right": "right", "select": "select",
                            "back": "menu", "home": "home", "play_pause": "play_pause"}),
    "roku": ("remote", {"up": "up", "down": "down", "left": "left", "right": "right", "select": "select", "back": "back",
                        "home": "home", "play_pause": "play"}),
    "webostv": ("webostv", {"up": "UP", "down": "DOWN", "left": "LEFT", "right": "RIGHT", "select": "ENTER", "back": "BACK",
                            "home": "HOME", "play_pause": None}),
    "samsungtv": ("remote", {"up": "KEY_UP", "down": "KEY_DOWN", "left": "KEY_LEFT", "right": "KEY_RIGHT",
                             "select": "KEY_ENTER", "back": "KEY_RETURN", "home": "KEY_HOME", "play_pause": "KEY_PLAY"}),
    "androidtv_remote": ("remote", {"up": "DPAD_UP", "down": "DPAD_DOWN", "left": "DPAD_LEFT", "right": "DPAD_RIGHT",
                                    "select": "DPAD_CENTER", "back": "BACK", "home": "HOME",
                                    "play_pause": "MEDIA_PLAY_PAUSE"}),
    "vizio": ("remote", {"up": "UP", "down": "DOWN", "left": "LEFT", "right": "RIGHT", "select": "OK", "back": "BACK",
                         "home": "HOME", "play_pause": "PLAY"}),
    "": ("remote", {"up": "up", "down": "down", "left": "left", "right": "right", "select": "select", "back": "back",
                    "home": "home", "play_pause": "play_pause"}),
}
PLAYERS = ("apple_tv",)


def _attrs(st: Mapping[str, Any] | None) -> Mapping[str, Any]:
    a = (st or {}).get("a")
    return a if isinstance(a, Mapping) else {}


def is_on(st: Mapping[str, Any] | None) -> bool:
    return st is not None and str(st.get("s") or "") not in OFF


def _features(st: Mapping[str, Any] | None) -> int:
    try:
        return int(_attrs(st).get("supported_features") or 0)
    except (TypeError, ValueError):
        return 0


def is_player(st: Mapping[str, Any] | None, entry: Mapping[str, Any] | None) -> bool:
    """A streaming player: an Apple TV by its integration; another by reporting the app it has open, if it isn't a TV
    (an LG that's on reports an app_id of its own) or a speaker (Music Assistant's HomePods report one too)."""
    a = _attrs(st)
    if a.get("device_class") == "tv":
        return False
    if entry and entry.get("platform") in PLAYERS:
        return True
    sources = a.get("source_list")
    return "app_id" in a and not a.get("mass_player_type") and a.get("device_class") != "speaker" \
        and isinstance(sources, list) and len(sources) > 0


def is_tv(st: Mapping[str, Any] | None, entry: Mapping[str, Any] | None) -> bool:
    return _attrs(st).get("device_class") == "tv" and not is_player(st, entry)


def remote_of(eid: str | None, states: Mapping[str, Any], entries: Mapping[str, Mapping[str, Any]]) -> str | None:
    """The remote entity on the same device as a media player, else the one named as it is (remote.x beside
    media_player.x), else None."""
    if not eid:
        return None
    dev = (entries.get(eid) or {}).get("device_id")
    if dev:
        same = sorted(k for k, e in entries.items() if k.startswith("remote.") and (e or {}).get("device_id") == dev)
        if same:
            return same[0]
    named = "remote." + eid.split(".", 1)[1]
    return named if named in states else None


def _name(eid: str | None, states: Mapping[str, Any]) -> str:
    return str(_attrs(states.get(eid or "")).get("friendly_name") or eid or "TV")


def sets(states: Mapping[str, Any], entries: Mapping[str, Mapping[str, Any]], areas: Mapping[str, str | None],
         saved: list[Mapping[str, Any]] | None = None, area_names: Mapping[str, str] | None = None) -> list[dict[str, Any]]:
    """Every set, TVs first (A to Z), each with a saved player or the one in its room, then the players left alone."""
    by_tv = {s["tv"]: s for s in (saved or []) if isinstance(s, Mapping) and isinstance(s.get("tv"), str)}
    tvs, players = [], []
    for eid in sorted(states):
        if not eid.startswith("media_player."):
            continue
        st, e = states[eid], entries.get(eid) or {}
        if e.get("hidden_by") or e.get("hidden"):
            continue
        if is_player(st, e):
            players.append(eid)
        elif is_tv(st, e):
            tvs.append(eid)
    learned = _attrs(states.get(SENSOR)).get("inputs") or {}
    used: set[str] = set()
    out = []
    for tv in tvs:
        w, area = by_tv.get(tv) or {}, areas.get(tv)
        player = None
        if w.get("player") and w["player"] != "none":
            player = w["player"]
        elif w.get("player") != "none":
            player = next((p for p in players if p not in used and area and areas.get(p) == area), None)
        if player:
            used.add(player)
        out.append(_make(tv, player, area, w, states, entries, learned, area_names or {}))
    for p in players:
        if p not in used:
            out.append(_make(None, p, areas.get(p), {}, states, entries, learned, area_names or {}))
    return out


def _make(tv, player, area, w, states, entries, learned, area_names) -> dict[str, Any]:
    pkind = ((entries.get(player) or {}).get("platform") or "apple_tv") if player else ""
    tkind = (entries.get(tv) or {}).get("platform") or "" if tv else ""
    return {"id": tv or player, "tv": tv, "player": player, "area": area, "name": _name(tv or player, states),
            "room": area_names.get(area, area or "") if area else "",
            "input": w.get("input") or (learned.get(tv) if tv and isinstance(learned, Mapping) else None),
            "volume": w.get("volume") or "auto", "hidden": list(w.get("hidden") or []),
            "remotes": {"player": remote_of(player, states, entries), "tv": remote_of(tv, states, entries),
                        "player_kind": pkind, "tv_kind": tkind}}


def _call(domain: str, service: str, entity_id: str, **data: Any) -> dict[str, Any]:
    return {"domain": domain, "service": service, "entity_id": entity_id, "data": data}


def key(s: Mapping[str, Any], to: str, k: str) -> dict[str, Any] | None:
    """What one key sends to the player (``to`` "player") or the TV ("tv"): one service call, or None where it can't."""
    if k not in KEYS or to not in ("player", "tv"):
        return None
    who = s.get("tv") if to == "tv" else s.get("player")
    rem = s.get("remotes") or {}
    kind = rem.get("tv_kind") if to == "tv" else rem.get("player_kind")
    how, words = REMOTES.get(kind or "", REMOTES[""])
    word = words.get(k)
    if k == "play_pause" and not word:
        return _call("media_player", "media_play_pause", who) if who else None
    if how == "webostv":
        return _call("webostv", "button", who, button=word) if who and word else None
    remote = rem.get("tv") if to == "tv" else rem.get("player")
    return _call("remote", "send_command", remote, command=word) if remote and word else None


def look(s: Mapping[str, Any], states: Mapping[str, Any]) -> dict[str, Any]:
    """What the set is doing now, and where its arrows and volume go (hk-tv.js look, arrowsFor, volumeOf)."""
    t, p = states.get(s.get("tv") or ""), states.get(s.get("player") or "")
    ta, pa = _attrs(t), _attrs(p)
    tv_on = is_on(t)
    # a player asleep behind a TV that is off (Home Assistant's Apple TV can hold "paused" for hours) counts asleep
    player_on = is_on(p) and (not s.get("tv") or t is None or tv_on or str(t.get("s")) in ("unavailable", "unknown"))
    source = ta.get("source") if tv_on else None
    on_player = bool(s.get("player")) and (not s.get("tv") or not tv_on or not s.get("input") or source == s.get("input"))
    showing = on_player and player_on
    title = (pa.get("media_title") or pa.get("app_name") or "Apple TV") if showing else (source or "On") if tv_on else "Off"
    rem = s.get("remotes") or {}
    player_keys = bool(rem.get("player"))
    tv_keys = bool(s.get("tv")) and (rem.get("tv_kind") == "webostv" or bool(rem.get("tv")))
    arrows = "player" if showing and player_keys else "tv" if tv_on and tv_keys else \
        "player" if player_keys else "tv" if tv_keys else None
    hidden = set(s.get("hidden") or [])
    inputs = [{"name": x, "on": x == source, "player": x == s.get("input")}
              for x in (ta.get("source_list") or []) if isinstance(x, str) and x not in hidden]
    return {"on": tv_on or player_on, "tv_on": tv_on, "player_on": player_on, "showing_player": showing, "title": title,
            "app": pa.get("app_name") if showing else None, "source": source, "inputs": inputs, "arrows": arrows,
            "volume": volume(s, states),
            "unavailable": (t is None or t.get("s") == "unavailable") and (p is None or p.get("s") == "unavailable")}


def volume(s: Mapping[str, Any], states: Mapping[str, Any]) -> dict[str, Any]:
    """Where the volume goes (Accessories -> TVs, else the TV when it takes a level or steps, else the player) and how:
    "set" where it takes a level, "step" where it only steps, None where neither works."""
    w = s.get("volume") or "auto"
    if w == "none":
        return {"mode": None, "entity": None, "level": None, "muted": False, "mute": False}
    target = s.get("tv") if w == "tv" else s.get("player") if w == "player" else w if w != "auto" else None
    if not target:
        t = states.get(s.get("tv") or "")
        target = s.get("tv") if s.get("tv") and (_features(t) & (F_VOLUME_SET | F_VOLUME_STEP)) else s.get("player")
    st = states.get(target or "")
    f, a = _features(st), _attrs(st)
    mode = "set" if f & F_VOLUME_SET else "step" if f & F_VOLUME_STEP else None
    level = a.get("volume_level")
    return {"mode": mode if is_on(st) else None, "entity": target,
            "level": level if isinstance(level, (int, float)) and not isinstance(level, bool) else None,
            "muted": bool(a.get("is_volume_muted")), "mute": bool(f & F_VOLUME_MUTE)}


def power(s: Mapping[str, Any], states: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The power key: everything off when anything is on, else the player and the TV on (where the TV turns on)."""
    lk = look(s, states)
    out = []
    if lk["on"]:
        if s.get("player") and lk["player_on"]:
            out.append(_call("media_player", "turn_off", s["player"]))
        if s.get("tv") and lk["tv_on"]:
            out.append(_call("media_player", "turn_off", s["tv"]))
    else:
        if s.get("player"):
            out.append(_call("media_player", "turn_on", s["player"]))
        if s.get("tv") and _features(states.get(s["tv"])) & F_TURN_ON:
            out.append(_call("media_player", "turn_on", s["tv"]))
    return out


def commands(s: Mapping[str, Any], states: Mapping[str, Any]) -> dict[str, Any]:
    """Everything a remote sends for this set now: each key to whatever the arrows reach, the power, the inputs (a TV's
    select_source) and the volume's steps and mute."""
    lk = look(s, states)
    to = lk["arrows"]
    keys = {k: key(s, to, k) if to else None for k in KEYS}
    vol = lk["volume"]
    v = vol.get("entity")
    volume_calls = {}
    if v and vol.get("mode"):
        volume_calls = {"up": _call("media_player", "volume_up", v), "down": _call("media_player", "volume_down", v)}
        if vol.get("mute"):
            volume_calls["mute"] = _call("media_player", "volume_mute", v, is_volume_muted=not vol.get("muted"))
    inputs = {i["name"]: _call("media_player", "select_source", s["tv"], source=i["name"])
              for i in lk["inputs"]} if s.get("tv") else {}
    return {"keys": keys, "power": power(s, states), "volume": volume_calls, "inputs": inputs}


def open_app(s: Mapping[str, Any], states: Mapping[str, Any], name: str) -> list[dict[str, Any]]:
    """Opening an app on the player (hk-tv.js open): the player and the TV on where they're off, the TV on the player's
    input where that is known, then the app (the player's select_source)."""
    if not s.get("player"):
        return []
    lk, out = look(s, states), []
    if not lk["player_on"]:
        out.append(_call("media_player", "turn_on", s["player"]))
    if s.get("tv"):
        if not lk["tv_on"] and _features(states.get(s["tv"])) & F_TURN_ON:
            out.append(_call("media_player", "turn_on", s["tv"]))
        if s.get("input") and lk["source"] != s.get("input"):
            out.append(_call("media_player", "select_source", s["tv"], source=s["input"]))
    out.append(_call("media_player", "select_source", s["player"], source=name))
    return out


def apps(s: Mapping[str, Any], states: Mapping[str, Any], known: list[Mapping[str, Any]] | None = None,
         limit: int = 24) -> list[dict[str, Any]]:
    """The player's apps, the ones the house opens most first (sensor.hk_tv's ``apps``, hk_core.tv.ranked), then the
    rest of its list A to Z: [{name, id}] (``id`` the app's bundle where the house has seen it, for its icon)."""
    listed = [x for x in (_attrs(states.get(s.get("player") or "")).get("source_list") or []) if isinstance(x, str)]
    if not listed:
        return []
    by_name = {str(k.get("name")): k for k in (known or []) if isinstance(k, Mapping) and k.get("name")}
    used = [n for n in by_name if n in listed]
    rest = sorted((n for n in listed if n not in by_name), key=str.lower)
    return [{"name": n, "id": (by_name.get(n) or {}).get("id")} for n in used + rest][:limit]
