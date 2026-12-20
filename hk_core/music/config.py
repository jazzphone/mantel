"""Whole-home music's configuration: rooms, presets, playlists, and what a screen is handed.

Built from the feature's options (speakers, volume, each user's home room) and its items
(presets, playlists). Room names and floors come from the house (each speaker's area and that
area's floor), so there is nothing to type for them and renaming an area renames its pill.
With Music Assistant's player list (groups.py), a speaker that is a group is a pair. A PRESET is the
host's own: a name and its rooms, played as any pick of rooms is, joined under one of them -- no Music Assistant group
(2026-11-01: a sync group cannot pause, so a pause stopped the music and broke the group up). A VIRTUAL PAIR
(docs/phase4/VIRTUAL-PAIRS.md) is two players made one room here: its first player is the room, its second
plays with it (``partners``). WHO LEADS A PICK (``leader_of``) is a house setting: the preferred leaders, best first,
then the first room that is not an announcement room (2026-11-02: eleven HomePods joined under a bedroom's HomePod, the
first alphabetically, and an announcement to it, which Music Assistant plays on its whole group, went to every room).
"""
from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any, NamedTuple

from ..house import House, area_of
from .groups import Groups
from .const import (
    CONF_ANNOUNCE_ROOMS, CONF_CHOOSER, CONF_HOMES, CONF_ICON, CONF_IGNORE_ANNOUNCEMENTS, CONF_ITEMS, CONF_LEADERS,
    CONF_MEMBERS, CONF_NAME, CONF_ORDER, CONF_PAIRS, CONF_PLAYERS, CONF_SPEAKERS, CONF_VOLUME, DEFAULT_VOLUME,
    SUB_PLAYLIST, SUB_PRESET,
)

NO_FLOOR_LEVEL = 999        # a room with no floor (or a floor with no level) sorts last


@dataclass
class Room:
    entity: str
    name: str
    floor: str | None = None
    level: float = 0
    index: int = 0          # the order the options listed it


PRESET_ID = "preset:"          # a preset's id on the screens: no player, its rooms are


@dataclass
class Preset:
    key: str
    name: str
    members: list[str]
    group: str | None = None    # a virtual pair's own Music Assistant group (``pair_preset``); a preset has none

    @property
    def id(self) -> str:
        return self.group or f"{PRESET_ID}{self.key}"


@dataclass
class Playlist:
    key: str
    name: str
    icon: str
    items: list[str]
    chooser: str | None = None
    order: float = 0


class Item(NamedTuple):
    """One of the feature's items, as the host stores it (HA: a subentry)."""
    kind: str                   # SUB_PRESET or SUB_PLAYLIST
    key: str                    # its id
    title: str
    data: Mapping[str, Any]


@dataclass
class MusicConfig:
    rooms: list[Room] = field(default_factory=list)
    presets: list[Preset] = field(default_factory=list)
    playlists: list[Playlist] = field(default_factory=list)
    volume: float = DEFAULT_VOLUME
    homes: dict[str, str] = field(default_factory=dict)
    library_entry: str | None = None
    ignore_announcements: bool = True
    pairs: dict[str, list[str]] = field(default_factory=dict)     # a pair room -> its players' names
    groups: Groups | None = None
    partners: dict[str, str] = field(default_factory=dict)        # a virtual pair's room -> its second player
    pair_groups: dict[str, str] = field(default_factory=dict)     # a virtual pair's room -> MA's group of the two
    ma_groups: list[str] = field(default_factory=list)             # Music Assistant's other groups (Stop All's)
    leaders: list[str] = field(default_factory=list)               # the rooms that lead a pick, best first
    announce_rooms: list[str] = field(default_factory=list)        # rooms Home Assistant announces to

    # ---- VIRTUAL PAIRS: the second player folded into its room, and back out for Music Assistant
    def room_of(self, entity: str) -> str | None:
        """The room a player is (a room's own, a virtual pair's second player's pair), else None."""
        if entity in self.room_ids:
            return entity
        return next((r for r, p in self.partners.items() if p == entity), None)

    def fold(self, entities: Iterable[str]) -> list[str]:
        """Players as rooms, in their order: a pair's second player is its room, once; any other player stays."""
        return list(dict.fromkeys(self.room_of(e) or e for e in entities))

    def players_of(self, rooms: Iterable[str]) -> list[str]:
        """Rooms as Music Assistant's players, in their order: a virtual pair is both of its players."""
        out: list[str] = []
        for r in rooms:
            out += [r] + ([self.partners[r]] if r in self.partners else [])
        return list(dict.fromkeys(out))

    def pair_preset(self, rooms: Iterable[str]) -> Preset | None:
        """A virtual pair played ALONE goes through Music Assistant's own group of its two players, when there
        is one (the owner's "Actual Group Pair"): played as a preset of one room, never listed as one."""
        rooms = list(rooms)
        if len(rooms) != 1 or rooms[0] not in self.pair_groups:
            return None
        r = rooms[0]
        return Preset(f"pair:{r}", self.name_of(r), [r], self.pair_groups[r])

    def leader_of(self, rooms: Iterable[str]) -> str | None:
        """WHO LEADS A NEW GROUP of ``rooms`` (none of them playing): the first of the house's preferred leaders among
        them, else the first that is not an announcement room, else the first. Music Assistant plays an announcement
        to a group's leader on its whole group, so a room Home Assistant announces to leads only on its own."""
        rooms = list(rooms)
        best = next((r for r in self.leaders if r in rooms), None)
        return best or next((r for r in rooms if r not in self.announce_rooms), rooms[0] if rooms else None)

    def pair_of_group(self, group: str) -> str | None:
        """The virtual pair whose own Music Assistant group ``group`` is."""
        return next((r for r, g in self.pair_groups.items() if g == group), None)

    def ma_players(self) -> list[str]:
        """Every player a request's steps may send to: the commands', the pairs' second players, their groups, and
        Music Assistant's groups (Stop All stops them)."""
        return list(dict.fromkeys(self.players() + list(self.partners.values()) + list(self.pair_groups.values())
                                  + self.ma_groups))

    @property
    def room_ids(self) -> list[str]:
        return [r.entity for r in self.rooms]

    def name_of(self, entity: str) -> str:
        for r in self.rooms:
            if r.entity == entity:
                return r.name
        for p in self.presets:
            if p.id == entity:
                return p.name
        room = self.room_of(entity) or self.pair_of_group(entity)
        return self.name_of(room) if room and room != entity else entity

    def players(self) -> list[str]:
        """Every player a command may name: the rooms (a preset is its rooms)."""
        return self.room_ids

    def playlist(self, key: str | None) -> Playlist | None:
        return next((p for p in self.playlists if p.key == key), None)

    @classmethod
    def build(cls, house: House, options: Mapping[str, Any], items: Iterable[Item],
              library_entry: str | None = None, groups: Groups | None = None) -> MusicConfig:
        """The configuration from the feature's options and items, named and floored from the
        house. `library_entry`: where the host's library answers from (HA: Music Assistant's
        loaded config entry), or None. `groups`: Music Assistant's players (groups.Groups), or
        None when they cannot be read -- then no speaker is a pair."""
        opts = options
        cfg = cls(ignore_announcements=opts.get(CONF_IGNORE_ANNOUNCEMENTS, True),
                  volume=float(opts.get(CONF_VOLUME, DEFAULT_VOLUME)),
                  homes=dict(opts.get(CONF_HOMES) or {}))
        cfg.library_entry = library_entry
        rooms: list[Room] = []
        names = {}
        for p in virtual_pairs(opts):
            if p[CONF_PLAYERS][0] in (opts.get(CONF_SPEAKERS) or []):
                cfg.partners[p[CONF_PLAYERS][0]] = p[CONF_PLAYERS][1]
                if p.get(CONF_NAME):
                    names[p[CONF_PLAYERS][0]] = p[CONF_NAME]
        for i, entity in enumerate(opts.get(CONF_SPEAKERS) or []):
            if entity in cfg.partners.values():
                continue            # a pair's second player is its room's, never a room of its own
            area_id = area_of(house, house.entity(entity))
            area_name = house.area_name(area_id) if area_id else None
            state = house.state(entity)
            name = names.get(entity) or area_name or (state.attributes.get("friendly_name") if state else None) or entity
            floor = house.area_floor(area_id) if area_id else None
            rooms.append(Room(entity, name, floor.name if floor else None,
                              floor.level if floor and floor.level is not None else NO_FLOOR_LEVEL, i))
        # TWO SPEAKERS IN ONE ROOM (2026-12-20, the owner: a Loft HomePod and a Loft HomeView read as one speaker listed
        # twice): a name more than one speaker has is each one's own name instead ("Loft HomePod", "Loft HomeView"); a
        # virtual pair's name is the owner's own choice and stays
        shared = Counter(r.name for r in rooms)
        for r in rooms:
            if shared[r.name] > 1 and r.entity not in names:
                state = house.state(r.entity)
                own = state.attributes.get("friendly_name") if state else None
                if isinstance(own, str) and own.strip() and own.strip() != r.name:
                    r.name = own.strip()
        # FLOORS IN LEVEL ORDER, rooms in the order they were picked within a
        # floor -- the pill grid reads top to bottom, downstairs first.
        rooms.sort(key=lambda r: (r.level, r.index))
        cfg.rooms = rooms
        cfg.groups = groups
        cfg.leaders = [r for r in dict.fromkeys(opts.get(CONF_LEADERS) or []) if r in cfg.room_ids]
        cfg.announce_rooms = [r for r in dict.fromkeys(opts.get(CONF_ANNOUNCE_ROOMS) or []) if r in cfg.room_ids]
        speakers = [r for r in opts.get(CONF_SPEAKERS) or [] if r not in cfg.partners.values()]
        virtual = {r: [r, p] for r, p in cfg.partners.items()}
        if groups is not None:
            for r in speakers:
                parts = groups.parts(r)
                if parts:
                    cfg.pairs[r] = [groups.name(x) for x in parts]
            for r, two in virtual.items():
                g = groups.group_of(two)
                if g is not None:
                    cfg.pair_groups[r] = g
            cfg.ma_groups = [e for e in sorted(groups.pids) if groups.is_group(e) and e not in speakers
                             and e not in cfg.pair_groups.values()]
        for item in items:
            d = item.data
            if item.kind == SUB_PRESET:
                # its rooms are the ones saved with it (a group named by a preset saved before presets were
                # the host's own is left unread)
                members = [m for m in d.get(CONF_MEMBERS) or [] if m in speakers]
                cfg.presets.append(Preset(item.key, d.get(CONF_NAME) or item.title, members))
            elif item.kind == SUB_PLAYLIST:
                cfg.playlists.append(Playlist(
                    item.key, d.get(CONF_NAME) or item.title,
                    d.get(CONF_ICON) or "mdi:playlist-music",
                    list(d.get(CONF_ITEMS) or []),
                    (d.get(CONF_CHOOSER) or "").strip() or None,
                    float(d.get(CONF_ORDER, 0) or 0)))
        # WIDEST PRESET FIRST: a whole-house preset claims its rooms before a
        # one-floor one.
        cfg.presets.sort(key=lambda p: -len(p.members))
        cfg.playlists.sort(key=lambda p: (p.order, p.name))
        return cfg

    def as_client(self, user_id: str | None, covers: Mapping[str, str] | None = None) -> dict[str, Any]:
        """What a screen needs, in the shape hkMusic (cards/hk-base.js) reads. ``covers``: playlist key -> its
        picture (covers.py), for the pills that have one; a pill with none is drawn without."""
        covers = covers or {}
        floors: list[dict[str, Any]] = []
        for r in self.rooms:
            label = r.floor or "Other"
            if not floors or floors[-1]["name"] != label:
                floors.append({"name": label, "entities": []})
            floors[-1]["entities"].append(r.entity)
        pills: list[dict[str, Any]] = []
        choosers: dict[str, dict[str, Any]] = {}
        for p in self.playlists:
            if p.chooser:
                c = choosers.get(p.chooser)
                if c is None:
                    c = choosers[p.chooser] = {"name": p.chooser, "icon": p.icon, "options": []}
                    pills.append(c)
                c["options"].append(dict({"name": p.name, "key": p.key, "uris": list(p.items)}, **_cover(covers, p.key)))
                if p.key in covers and "image" not in c:       # (the choices' pill: its first choice's picture)
                    c["image"] = covers[p.key]
            else:
                # (its Music Assistant items: what the Music block's last played is matched against -- 2026-11-08)
                pills.append(dict({"name": p.name, "icon": p.icon, "key": p.key, "uris": list(p.items)}, **_cover(covers, p.key)))
        home = self.homes.get(user_id or "")
        return {
            # Music Assistant's live config entry, for Browse's get_library --
            # read at runtime so a re-added MA cannot strand the page.
            "library_entry": self.library_entry,
            "configured": True,
            # a preset is its rooms: its id is no player (the screens play its rooms); a pair room
            # says so (its players' names)
            "speakers": [{"name": p.name, "entity": p.id, "members": p.members}
                         for p in self.presets if p.members]
                        + [dict({"name": r.name, "entity": r.entity},
                                **({"pair": self.pairs[r.entity]} if r.entity in self.pairs else {}),
                                # a virtual pair's two players: the screens fold the second into the room
                                **({"parts": self.players_of([r.entity])} if r.entity in self.partners else {}))
                           for r in self.rooms],
            "floors": floors,
            "playlists": pills,
            "home": home if home in self.room_ids else None,
            "volume": self.volume,
            "ignore_announcements": self.ignore_announcements,
            # who leads a pick of rooms (leader_of): a library item plays on that room first, then the others join it
            "leaders": list(self.leaders),
            "announce_rooms": list(self.announce_rooms),
        }


def _cover(covers: Mapping[str, str], key: str) -> dict[str, str]:
    return {"image": covers[key]} if covers.get(key) else {}


def virtual_pairs(options: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The options' virtual pairs that can be read: {players: [first, second], name}, two different players each,
    no player in two (a later one that reuses a player is left out)."""
    out, used = [], set()
    for p in options.get(CONF_PAIRS) or []:
        two = p.get(CONF_PLAYERS) if isinstance(p, Mapping) else None
        if not isinstance(two, (list, tuple)) or len(two) != 2 or not all(isinstance(x, str) and x for x in two) \
                or two[0] == two[1] or used & set(two):
            continue
        used.update(two)
        name = p.get(CONF_NAME)
        out.append({CONF_PLAYERS: list(two), CONF_NAME: name.strip() if isinstance(name, str) else ""})
    return out
