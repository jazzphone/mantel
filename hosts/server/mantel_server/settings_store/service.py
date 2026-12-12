"""``SettingsService``: the client API over the store: the feeds, HK Settings' one read, and every save."""
from __future__ import annotations

import logging
import copy
import hashlib
import inspect
import json
import re
from typing import Any, Callable, Iterable, Mapping

from hk_core.settings import home_grid as HG
from hk_core.settings import model as SM
from hk_core.settings import pages as SP
from hk_core.settings import renames as R

from .. import accessories as ACC
from ..connectors import Forbidden
from .docs import Actor, CHIP_KINDS, CHIP_TOKEN, Doc, HOUSE_DOCS, KEY_RE, PILL_COLORS, SCOPES, Scope, SettingsError, USER_SECTIONS
from .hooks import REFUSALS, SAVE_KINDS, SettingsHooks, WRITE_KEYS, _resolve, _sides, actor_of
from .importing import looks_merged, merged_house, stored_house, stored_of
from .model import ThinModel, load_model
from . import renames as RN
from .store import SettingsStore

log = logging.getLogger("mantel.settings")

# Home Assistant's entity domains: a string in a free-form card that begins with one and has the shape of an entity
# id is read as an entity (a version "1.2" or a file "a.b" is not)
_DOMAINS = frozenset("""alarm_control_panel automation binary_sensor button calendar camera climate counter cover
    device_tracker event fan group humidifier image input_boolean input_button input_datetime input_number input_select
    input_text lawn_mower light lock media_player notify number person remote scene schedule script select sensor siren
    sun switch text timer todo update vacuum valve water_heater weather zone""".split())
_ENTITY = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+\Z")


def _named_in(obj: Any) -> set[str]:
    """Every entity id a free-form card (a custom chip's YAML, a pop-up's cards) names, anywhere in it."""
    out: set[str] = set()
    stack = [obj]
    while stack:
        v = stack.pop()
        if isinstance(v, str):
            if _ENTITY.match(v) and v.split(".")[0] in _DOMAINS:
                out.add(v)
        elif isinstance(v, dict):
            stack.extend(v.values())
        elif isinstance(v, list):
            stack.extend(v)
    return out


def _popup_ids(p: Mapping[str, Any]) -> set[str]:
    out = {p[k] for k in ("entity", "speaker", "stream") if isinstance(p.get(k), str) and p[k]}
    out |= {e for e in p.get("entities") or [] if isinstance(e, str)}
    return out | _named_in(p.get("cards"))


# a screen's own lists that name things among other tokens (a chip kind, `chip:<key>`, a category): each entity in them
# is one the screen shows (hk_core/settings/model.py board)
_BOARD_LISTS = ("cameras", "scenes", "favorites", "chips_extra", "chips")


def _is_entity(v: Any) -> bool:
    return isinstance(v, str) and bool(_ENTITY.match(v)) and v.split(".")[0] in _DOMAINS


def _board_ids(b: Mapping[str, Any]) -> set[str]:
    return {v for k in _BOARD_LISTS for v in (b.get(k) or []) if _is_entity(v)} if isinstance(b, Mapping) else set()


def _cut_board(b: Mapping[str, Any], ok: set[str]) -> dict[str, Any]:
    out = dict(b)
    for k in _BOARD_LISTS:
        if isinstance(b.get(k), list):
            out[k] = [v for v in b[k] if not _is_entity(v) or v in ok]
    return out


def _cut_cards(card: Any, ok: set[str]) -> Any:
    """A free-form card (a custom page's) with what it names that the subject may not view left out: each card of a
    stack or each row of an entities list that still names one goes, the rest stay as written."""
    if isinstance(card, list):
        kept = [_cut_cards(c, ok) for c in card]
        return [c for c in kept if not (_named_in(c) - ok)]
    if not isinstance(card, dict):
        return card
    return {k: (_cut_cards(v, ok) if k in ("cards", "entities", "card") else v) for k, v in card.items()}


def _page_ids(p: Mapping[str, Any]) -> set[str]:
    return _named_in((p.get("view") or {}).get("cards")) if isinstance(p, Mapping) else set()


def _accessory_ids(acc: Mapping[str, Any]) -> set[str]:
    out: set[str] = set()
    for eid, v in (acc.get("entities") or {}).items():
        out.add(eid)
        if isinstance(v, dict):
            out |= {e for e in v.get("fav_with") or [] if isinstance(e, str)}
    for key in ("rooms", "pages", "scenes"):
        for ids in (acc.get(key) or {}).values():
            out |= {e for e in ids or [] if isinstance(e, str)} if isinstance(ids, list) else set()
    return out


def _cut_accessories(acc: Mapping[str, Any], ok: set[str]) -> dict[str, Any]:
    """The accessories document with only what concerns things the subject may view: an accessory's settings
    (and the others it shows with), a room's tile order, a category page's order. ``into`` names rooms, not things."""
    out = {k: v for k, v in acc.items() if k not in ("entities", "rooms", "pages", "scenes")}
    out["entities"] = {eid: ({**v, "fav_with": [e for e in v["fav_with"] if e in ok]} if isinstance(v, dict) and
                             isinstance(v.get("fav_with"), list) else v)
                       for eid, v in (acc.get("entities") or {}).items() if eid in ok}
    for eid, v in out["entities"].items():
        if isinstance(v, dict) and v.get("fav_with") == []:
            out["entities"][eid] = {k: x for k, x in v.items() if k != "fav_with"}
    for key in ("rooms", "pages", "scenes"):
        if key in acc:
            cut = {k: [e for e in ids if e in ok] for k, ids in (acc.get(key) or {}).items() if isinstance(ids, list)}
            out[key] = {k: ids for k, ids in cut.items() if ids}
    return out


def _slug(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", str(text or "").lower().replace("'", "").replace("’", "")).strip("-")
    return s[:40]


class SettingsService:
    """The client API over the store. Every save: shape check, RBAC, model check, store, feed."""

    def __init__(self, store: SettingsStore, hooks: Any = None, model: ThinModel | None = None) -> None:
        self.store = store
        self.hooks = SettingsHooks.coerce(hooks)
        self.model = model or load_model()
        self._feeds: dict[int, tuple[Any, Callable[[dict], None]]] = {}
        # the digest of the last frame each person's subscriber was sent (publish sends only what changed for
        # that subscriber, as music.py and page_headers.py do); gone with the subscription
        self._sent: dict[int, str] = {}
        self._next = 0
        # the feature host (features.register sets it): the feed's `added` / `energy` per subject
        # (``client_part(identity)``) and panel/get's `features` (``panel_features()``), as HA adds them
        self.features: Any = None
        # Hidden Accessories' house copy (hidden.Hiding, readproxy.register puts it in app["hiding"]): a getter
        self.hiding: Any = None
        # whether Mantel has the house's states yet (register: Home Assistant's first full state): until then
        # Status & Chips' lists are not sent, and the screens find them themselves (hk-chip.js FIND)
        self.house_ready: Callable[[], bool] = lambda: False
        self.kinds_sent: dict[str, list[str]] | None = None      # the lists the screens were last sent
        # told after every publish, whoever subscribes (linked_settings.py: a linked HK Frontend's mirror)
        self.watchers: list[Callable[[], None]] = []
        # a document's owner told when a restore put an older version back ("house/music": Music follows it)
        self.after_restore: dict[str, Callable[[], None]] = {}
        # where a screen is drawn besides Mantel, for HK Settings' list (linked_settings.place): {text, icon} or None
        self.place: Callable[[str], dict | None] | None = None
        # a tablet removed (tid, its room, who): its devices signed out (devices.retire_room, server.py) -> their ids
        self.after_tablet_removed: Callable[[str, str | None, Any], list] | None = None

    # -- RBAC -----------------------------------------------------------------------------------
    async def allowed(self, identity: Any, scope: Scope) -> bool:
        try:
            return (await _resolve(self.hooks.may_configure(identity, scope))) is True
        except Exception:  # noqa: BLE001 -- a failing hook refuses
            log.exception("may_configure failed; refusing")
            return False

    async def need(self, identity: Any, scope: Scope) -> None:
        if not await self.allowed(identity, scope):
            log.warning("refused a settings change of %s", scope)
            raise SettingsError("forbidden", f"may not change {scope}")

    async def need_control(self, identity: Any, feature: str) -> None:
        """A household action a save stands for (a chore ticked off): the RBAC ``control`` of ``feature``."""
        try:
            ok = (await _resolve(self.hooks.may_control(identity, feature))) is True
        except Exception:  # noqa: BLE001 -- a failing hook refuses
            log.exception("may_control failed; refusing")
            ok = False
        if not ok and await self.allowed(identity, Scope("house", "settings")):
            ok = True                          # (who may configure the house may do what it stands for)
        if not ok:
            log.warning("refused %s", feature)
            raise SettingsError("forbidden", f"may not control {feature}")

    # -- payloads -------------------------------------------------------------------------------
    def _items(self, key: str) -> list:
        return list(self.store.body("house", key).get("items") or [])

    def house_settings(self) -> dict:
        """The house settings as every reader sees them (the feed, HK Settings, a person's checks): the stored
        differences over the defaults (SET-2: what is stored is only what differs, as HA stores it)."""
        return merged_house(self.store.body("house", "settings"))

    def _apply_house(self, changes: Any) -> dict:
        """A house save's new body as stored (the differences), or SettingsError with the fields refused."""
        stored = self.store.body("house", "settings")
        new, errors = self.model.save_house(stored, merged_house(stored), changes)
        if errors:
            raise SettingsError("invalid_format", fields=errors)
        return new

    def personal(self, identity: Any) -> dict:
        uid = _sides(identity)[0]
        return self.store.body("user", uid) if uid else {}

    def _base_feed(self) -> dict:
        house = self.house_settings()
        sections = {k: dict(v) for k, v in house.items() if isinstance(v, dict) and k != "counts"}
        # Browse Music's Discover rows go out as the queries themselves (HA's as_client: discover_rows), not
        # the stored keys: a screen runs each as music_assistant.get_library and keeps no copy of SHELVES.
        # (Sent as keys, every shelf asked for nothing and drew empty: the house, 2026-10-18.)
        disc = (sections.get("browse") or {}).get("discover")
        if isinstance(disc, list) and all(isinstance(k, str) for k in disc):
            sections["browse"]["discover"] = SM.discover_rows(disc)
        # the screens and tablets AS READ (stored_of), as HA's feed sends them: a screen following All Screens'
        # menu, tab bar, screensaver, rooms or cameras gets All Screens'; a tablet following All Tablets' Idle
        # gets it (sent raw, every screen kept the defaults, and no tablet returned Home when idle)
        stored = stored_of(self.store)
        tablets = SM.tablets(stored)
        boards = SM.boards(stored)
        # the car viewports, read off the screens (HA's as_client: legacy_screens): tesla-viewport.js reads car.*
        if boards:
            for section, values in SM.legacy_screens(boards).items():
                sections[section] = {**(sections.get(section) or {}), **values}
        acc = self.store.body("house", "accessories") or {"entities": {}, "rooms": {}, "into": {}, "pages": {}}
        return {
            "configured": not self.store.empty(),
            **sections,
            "boards": boards,
            "tablet_items": {tid: {
                "name": t["name"], "screen": t["screen"], "room": t["room"], "user": t["user"],
                "app": t["app"], "idle_return": t["idle_return"], "idle_time": t["idle_time"],
                "black_screen": t["black_screen"],
                # Sky Drawn by the App (phase 29): the decision, on a Mantel for Android tablet (hk-sky-handover.js)
                "app_sky": SM.sky_by_app(t),
                # a tablet's own HA switches: HA run-time entities, not settings (linked mode, later)
                "screensaver_switch": None, "black_switch": None,
            } for tid, t in tablets.items()},
            "accessories": acc,
            "extras": {},
            "popups": self._items("popups"),
            "custom_pages": self._items("custom_pages"),
            "custom_chips": self._items("custom_chips"),
            "kinds": {},
            "added": [],
        }

    @staticmethod
    def _personalise(base: dict, personal: Mapping[str, Any]) -> dict:
        out = dict(base)
        for section, values in personal.items():
            if section in USER_SECTIONS and isinstance(values, dict):
                out[section] = {**(out.get(section) or {}), **values}
        out["personal"] = copy.deepcopy(dict(personal))
        return out

    def house_feed(self) -> dict:
        """The feed with no person's own values over the house's: what a linked HK Frontend's dashboards get
        (HA's feed was always the same for every user; linked_settings.py). `kinds` the house's, unfiltered
        (Home Assistant's own screens show what its users may see): a linked HK Frontend hands this feed to its
        screens as it is, so without them they counted every door and lock, What Counts' choices made in Mantel
        never reaching them (the house, 2026-10-28). None before Mantel has the house's states. The Energy
        page's plan is in it (features.house_part), as HK Frontend's own feed always had it."""
        payload = self._personalise(self._base_feed(), {})
        found = self.kind_lists()
        if found:
            payload = self._put_kinds(payload, {k: list(v) for k, v in found.items()})
        part = getattr(self.features, "house_part", None)
        if part is None:
            return self._with_features(payload, None)
        try:
            payload.update(part())
        except Exception:  # noqa: BLE001 -- the rest of the feed still goes out
            log.exception("the features' part of the house feed failed")
        return payload

    def feed_payload(self, identity: Any) -> dict:
        """What ``hk_frontend/settings/subscribe`` sends this subject: the same shape HA's feed sends
        (settings.as_client), with the person's own values over the house's (``personal`` says which)."""
        found = self.kind_lists()
        self.kinds_sent = found
        return self._for(identity, self._base_feed(), self.personal(identity), found)

    def _for(self, identity: Any, base: dict, personal: Mapping[str, Any], found: Any) -> dict:
        """One subject's frame from the house's: their own values, the features' part, the kinds, and what they
        may see of what names a thing (``_cut_to_viewable``)."""
        payload = self._with_kinds(self._with_features(self._personalise(base, personal), identity), identity, found)
        return payload if identity is None else self._cut_to_viewable(payload, identity)

    # -- what the feed names that a person may not view (the third audit pass, SRV-4) ----------------
    def _cut_to_viewable(self, payload: dict, identity: Any) -> dict:
        """The frame went to every screen of every person with each screen's Home Grid blocks' entities, the Owner's
        names for accessories, and custom chips' cards, so a Child was told that ``camera.nursery`` exists and what
        the Owner calls it. Cut to what this subject may ``view`` (as ``kinds`` is): a block arrives without the
        entity it names (``home_grid.only_viewable``: its place stays), an accessory's settings, a room's order and
        a chip or a pop-up that names one are left out. The subject's own screens draw as before: the states the
        socket sends them never held what they may not view. In-process listeners (identity None) get it all."""
        boards = payload.get("boards") if isinstance(payload.get("boards"), dict) else {}
        acc = payload.get("accessories") if isinstance(payload.get("accessories"), dict) else {}
        chips = [c for c in payload.get("custom_chips") or [] if isinstance(c, dict)]
        pops = [p for p in payload.get("popups") or [] if isinstance(p, dict)]
        ids: set[str] = set()
        pages = [p for p in payload.get("custom_pages") or [] if isinstance(p, dict)]
        for b in boards.values():
            ids |= HG.entity_ids(b.get("home_grid") if isinstance(b, dict) else None)
            ids |= _board_ids(b)
        for p in pages:
            ids |= _page_ids(p)
        ids |= _accessory_ids(acc)
        for c in chips:
            ids |= _named_in(c.get("card"))
        for p in pops:
            ids |= _popup_ids(p)
        if not ids:
            return payload
        ok = self._visible(identity, ids)
        ok = set() if ok is None else ok                  # fail closed: it could not be asked, nothing is named
        out = dict(payload)
        if boards:
            out["boards"] = {path: (_cut_board({**b, "home_grid": HG.only_viewable(b["home_grid"], ok)}
                                               if b.get("home_grid") else b, ok) if isinstance(b, dict) else b)
                             for path, b in boards.items()}
        if pages:
            # (a custom page keeps its place and title; a card on it naming what the subject may not view is left out,
            # as its state never reaches them anyway -- SRV-4's remainder, 2026-11-02)
            out["custom_pages"] = [({**p, "view": {**p["view"], "cards": _cut_cards(p["view"].get("cards") or [], ok)}}
                                    if isinstance(p.get("view"), dict) else p) if isinstance(p, dict) else p
                                   for p in payload["custom_pages"]]
        if acc:
            out["accessories"] = _cut_accessories(acc, ok)
        if "custom_chips" in payload:
            out["custom_chips"] = [c for c in payload["custom_chips"]
                                   if not (isinstance(c, dict) and _named_in(c.get("card")) - ok)]
        if "popups" in payload:
            out["popups"] = [p for p in payload["popups"] if not (isinstance(p, dict) and _popup_ids(p) - ok)]
        return out

    # -- Status & Chips: what each kind counts (HA: kinds.Tracker, settings.as_client's `kinds`) ----------
    def kind_lists(self) -> dict[str, list[str]] | None:
        """What each kind counts now (hidden.resolve over Mantel's copy of the house), or None before Mantel
        has the house's states (the screens then find them themselves, as from a server without them)."""
        hiding = self.hiding() if callable(self.hiding) else None
        if hiding is None or not hiding.ready or not self.house_ready():
            return None
        try:
            return hiding.found(self._hide_settings())
        except Exception:  # noqa: BLE001 -- the feed still goes out; the screens find the kinds themselves
            log.exception("Status & Chips' kinds failed")
            return None

    def _visible(self, identity: Any, ids: Iterable[str]) -> set[str] | None:
        """The ids this subject may view, asked synchronously (the feed is built in a callback); None when
        that cannot be asked (fail closed: no lists at all)."""
        host = self.features
        check = getattr(getattr(host, "hooks", None), "may_read", None)
        if check is None and callable(getattr(self, "authz", None)):
            check = getattr(self.authz(), "may_read", None)
        if check is None or identity is None:
            return None
        try:
            got = check(identity, "view", sorted(set(ids)))
        except Exception:  # noqa: BLE001 -- a failing hook refuses
            log.exception("Status & Chips' kinds: the read hook failed")
            return None
        if inspect.isawaitable(got):
            if hasattr(got, "close"):
                got.close()
            return None
        return set(got or ())

    def _with_kinds(self, payload: dict, identity: Any, found: Mapping[str, list[str]] | None) -> dict:
        """HA's as_client: ``kinds`` (each kind's entities) and the older lists that are a kind's
        (kinds.LEGACY: security's locks, doors, windows and garage; features' thermostats) set to it. Each list
        holds only what this subject may view, so a chip counts what its screen can show."""
        if not found:
            return payload
        ok = self._visible(identity, (e for v in found.values() for e in v))
        if ok is None:
            return payload
        return self._put_kinds(payload, {k: [e for e in v if e in ok] for k, v in found.items()})

    @staticmethod
    def _put_kinds(payload: dict, kinds: dict[str, list[str]]) -> dict:
        from hk_core.settings.kinds import LEGACY
        payload["kinds"] = kinds
        for kind, (section, key) in LEGACY.items():
            if isinstance(payload.get(section), dict) and kind in kinds:
                payload[section] = {**payload[section], key: list(kinds[kind])}
        return payload

    def _with_features(self, payload: dict, identity: Any) -> dict:
        """HA's feed adds which features are added (`added`) and the Energy page's plan (`energy`); so
        does Mantel's, from its feature host (``house/mantel_features``), once there is one."""
        if self.features is None:
            return payload
        try:
            payload.update(self.features.client_part(identity))
        except Exception:  # noqa: BLE001 -- the rest of the feed still goes out (as HA's does)
            log.exception("the features' part of the settings feed failed")
        return payload

    @staticmethod
    def screen_title(path: str, board: Mapping[str, Any]) -> str:
        """A screen's name: the board's own ``title`` if it has one, else its address made readable
        (``dashboard-kitchen`` -> ``Kitchen``). The import keeps no dashboard titles (HA's are Lovelace's)."""
        t = board.get("title") if isinstance(board, Mapping) else None
        if isinstance(t, str) and t.strip():
            return t.strip()
        words = re.sub(r"^(dashboard|hk)-", "", path).replace("-", " ").replace("_", " ").strip()
        return words.title() if words else path

    def dashboards(self, boards: Mapping[str, Mapping[str, Any]]) -> list[dict]:
        """``dashboards`` of panel/get (panel.py ``_dashboards``' shape) from Mantel's boards: each board is
        a screen HK draws itself (so ``generated``), kept here rather than in Lovelace (``mode`` is
        ``mantel``: not renamable or deletable the way a stored HA dashboard is), and has its settings
        (``item`` is the board's key)."""
        out = [{"path": path, "title": self.screen_title(path, b), "mode": "mantel", "id": None,
                "generated": True, "require_admin": False, "item": path, "icon": (b or {}).get("icon"),
                **({"where": self._place(path)} if self._place(path) else {})}
               for path, b in boards.items()]
        return sorted(out, key=lambda d: d["title"].lower())

    def _place(self, path: str) -> dict | None:
        if self.place is None:
            return None
        try:
            return self.place(path)
        except Exception:  # noqa: BLE001 -- the list still opens
            log.exception("a screen's place failed")
            return None

    def panel_payload(self) -> dict:
        """What ``hk_frontend/panel/get`` answers (panel.py ws_panel_get's shape). The parts HA works out
        at run time (its dashboards, entities per tablet, third-party status, HA's users) are empty here;
        Hidden Accessories and Status & Chips' ``counts`` and ``kinds`` are added by register's panel_get,
        from Mantel's copy of the house, for what the person may view."""
        stored = stored_of(self.store)
        boards = SM.boards(stored)                     # as read, as HA's panel/get (S.boards)
        pages = [{**p, "used_on": [path for path, b in boards.items()
                                   if p.get("path") in (b.get("custom_pages") or [])]}
                 for p in self._items("custom_pages")]
        catalog = self.store.body("house", "catalog")
        features: dict = {}
        features_auto = None
        if self.features is not None:
            try:
                features = self.features.panel_features()
                # Turn Features On Automatically (features/auto.py): Advanced -> Features' switch, Mantel's own
                auto = getattr(self.features, "auto", None)
                features_auto = {"enabled": auto.switch(), "save": "mantel/features/auto/set"} \
                    if auto is not None else None
            except Exception:  # noqa: BLE001 -- HK Settings still opens
                log.exception("panel/get's features failed")
        # the kiosk apps' devices in HA (a tablet's Setup -> Device), as HK Frontend lists them; it was always
        # empty here, so no tablet could be given its device in Mantel (the house, 2026-10-20)
        kiosk_devices: list = []
        house = getattr(self.features, "house", None)
        if house is not None:
            try:
                from hk_core.tablets import kiosk as KT
                kiosk_devices = KT.devices(house)
            except Exception:  # noqa: BLE001 -- HK Settings still opens
                log.exception("panel/get's kiosk devices failed")
        return {
            "entry_id": "mantel", "source": "mantel",
            "settings": self.house_settings(),
            "boards": boards,
            "screensavers": {},
            "tablets": {k: {**t, "parts": {}} for k, t in SM.tablets(stored).items()},   # with idle_*_own
            "kiosk_devices": kiosk_devices, "tablet_suggest": [], "dashboards": self.dashboards(boards),
            "popups": self._items("popups"),
            "custom_pages": pages,
            "custom_chips": self._items("custom_chips"),
            "accessories": self.store.body("house", "accessories") or {"entities": {}},
            "kinds": {}, "hidden": {},
            "presets": catalog.get("presets", []), "chip_kinds": SP.chip_kinds_with(catalog.get("chip_kinds"), CHIP_KINDS),
            # the imported catalog's kinds, with those Mantel's model knows and it lacks (the Timeline, a page kind
            # newer than the import): a screen whose Pages or Scenes are its own can add them
            "page_kinds": SP.page_kinds_with(catalog.get("page_kinds", [])),
            "scene_pages": [k for k in SP.page_kinds_with(catalog.get("scene_pages", [])) if k in SM.SCENE_PAGES],
            "shelves": catalog.get("shelves", {}),
            "setup_done": bool(self.store.body("house", "setup").get("setup_done")),
            "suggest": {}, "counts": {}, "users": [], "integration": {}, "thirdparty": {}, "features": features,
            "features_auto": features_auto,
            "choices": SP.choices_with(catalog.get("choices", {})),
            "versions": self.versions(),
        }

    def versions(self) -> dict[str, int]:
        """panel/get's ``versions`` (also each linked HK Frontend's settings frame, linked_settings.frame_of, so
        its dashboards' saves carry Mantel's numbers): every stored document's ("board/<path>", "house/<key>"),
        and Edit mode's two by their short names, for an expect_version -- "accessories" (accessory/*) and
        "house" (the house settings document: settings/set). 0: none stored yet."""
        return {**{f"{s}/{k}": d.version for s in SCOPES if s != "user" for k, d in self.store.docs(s).items()},
                "accessories": self._acc_version(), "house": self._house_version()}

    # -- the feed -------------------------------------------------------------------------------
    @staticmethod
    def _digest(payload: dict) -> str | None:
        """A digest of a frame as it is sent (None if it can't be serialized: it is then always sent)."""
        try:
            return hashlib.sha1(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()
                                ).hexdigest()
        except (TypeError, ValueError):
            return None

    def subscribe_feed(self, identity: Any, on_event: Callable[[dict], None]) -> Callable[[], None]:
        self._next += 1
        sid = self._next
        self._feeds[sid] = (identity, on_event)
        first = self.feed_payload(identity)
        self._remember(sid, identity, first)
        on_event(first)                                       # now, as HA's feed does (always: a first frame)

        def end() -> None:
            self._feeds.pop(sid, None)
            self._sent.pop(sid, None)
        return end

    def _remember(self, sid: int, identity: Any, payload: dict) -> None:
        """Note what a person's subscriber holds. In-process listeners (identity None: linked_house, the feature
        host) are told every publish -- they re-read the store for more than the frame holds -- so keep no digest."""
        if identity is None:
            return
        d = self._digest(payload)
        if d is None:
            self._sent.pop(sid, None)
        else:
            self._sent[sid] = d

    def publish(self, user_only: str | None = None) -> int:
        """Send the feed again to every subscriber (or only to one person's, after a personal save). A subscriber
        whose frame would be the same as the one it holds is sent nothing (2026-10-29: a save of one person's look
        rebuilt and re-sent every tablet's feed, and each page redrew from an identical one). The count is the
        frames sent."""
        base = None
        found: Any = ()
        sent = 0
        mine: dict[Any, dict] = {}                           # each person's own document, read once per publish
        for sid, (identity, cb) in list(self._feeds.items()):
            uid = _sides(identity)[0]
            if user_only is not None and uid != user_only:
                continue
            if base is None:
                try:
                    base = self._base_feed()
                except Exception:  # noqa: BLE001 -- the save is committed: say so in the log, not as its error
                    log.exception("the settings feed could not be built; nothing was sent")
                    break
            if found == ():
                found = self.kind_lists()            # once per publish, not per screen
                self.kinds_sent = found
            try:
                if uid not in mine:
                    mine[uid] = self.personal(identity)
                payload = self._for(identity, base, mine[uid], found)
                if identity is not None:
                    d = self._digest(payload)
                    if d is not None and self._sent.get(sid) == d:
                        continue
                cb(payload)
                if identity is not None:
                    self._remember(sid, identity, payload)   # (after it went: a listener that failed gets it again)
                sent += 1
            except Exception:  # noqa: BLE001 -- one bad listener never stops the others
                log.exception("settings feed listener failed")
        if user_only is None:
            for fn in list(self.watchers):
                try:
                    fn()
                except Exception:  # noqa: BLE001 -- a watcher never stops the feed
                    log.exception("settings watcher failed")
        return sent

    # -- reads ----------------------------------------------------------------------------------
    @staticmethod
    def _only(msg: dict, required: set[str], optional: set[str] = frozenset()) -> None:
        extra = set(msg) - {"type", "id"} - required - set(optional)
        missing = required - set(msg)
        if extra or missing:
            raise SettingsError("invalid_format", fields={**{k: "unexpected" for k in sorted(extra)},
                                                          **{k: "required" for k in sorted(missing)}})

    def _scope(self, kind: Any, key: Any) -> Scope:
        if kind not in SCOPES or not isinstance(key, str):
            raise SettingsError("invalid_format", fields={"scope": "choice"})
        if kind == "house" and key not in HOUSE_DOCS:
            raise SettingsError("invalid_format", fields={"key": "choice"})
        if kind != "house" and not KEY_RE[kind].match(key):
            raise SettingsError("invalid_format", fields={"key": "invalid"})
        return Scope(kind, key)

    async def panel_get(self, identity: Any, msg: dict) -> dict:
        self._only(msg, set())
        if not await self.allowed(identity, Scope("house", "settings")):
            raise Forbidden("HK Settings needs configure on settings")
        return self.panel_payload()

    async def get(self, identity: Any, msg: dict) -> dict:
        self._only(msg, {"scope", "key"})
        scope = self._scope(msg["scope"], msg["key"])
        if not await self.allowed(identity, scope):
            raise Forbidden(f"may not read {scope}")
        d = self.store.get(scope.kind, scope.key)
        return {"scope": scope.kind, "key": scope.key, "version": d.version if d else 0, "body": d.body if d else {}}

    async def grid_starter(self, identity: Any, msg: dict) -> dict:
        self._only(msg, {"options"})
        if not await self.allowed(identity, Scope("house", "settings")):
            raise Forbidden("Home Grid needs configure on settings")
        from hk_core.settings.home_grid import starter_request, GridInvalid
        try:
            return {"grid": starter_request(msg["options"])}
        except GridInvalid as exc:
            raise SettingsError("invalid_format", fields={"home_grid": exc.code}) from exc

    async def history(self, identity: Any, msg: dict) -> dict:
        self._only(msg, {"scope", "key"}, {"limit", "bodies"})
        scope = self._scope(msg["scope"], msg["key"])
        if not await self.allowed(identity, scope):
            raise Forbidden(f"may not read the history of {scope}")
        limit = msg.get("limit", 50)
        if not isinstance(limit, int) or isinstance(limit, bool):
            raise SettingsError("invalid_format", fields={"limit": "number"})
        d = self.store.get(scope.kind, scope.key)
        return {"scope": scope.kind, "key": scope.key, "version": d.version if d else 0,
                "history": self.store.history(scope.kind, scope.key, limit, bool(msg.get("bodies")))}

    # -- saves ----------------------------------------------------------------------------------
    async def save(self, identity: Any, msg: Any, label: str | None = None) -> Any:
        """One save, as the page sends it to HA (same type, same keys). Raises SettingsError. ``label``: where
        it came from, for the history (linked_settings.py: "Home Assistant")."""
        if not isinstance(msg, dict) or not isinstance(msg.get("type"), str):
            raise SettingsError("invalid_format", fields={"type": "required"})
        t = msg["type"]
        kind = SAVE_KINDS.get(t)
        if kind is None:
            raise SettingsError("unknown_type", f"{t!r} is not a settings save")
        if kind == "feature":
            return await self._feature_save(identity, msg)
        if kind != "settings":
            raise SettingsError(kind, REFUSALS[kind])
        required, optional = WRITE_KEYS[t]
        self._only(msg, required, optional)
        actor = actor_of(identity, label)
        handler = getattr(self, "_" + t.split("/", 1)[1].replace("/", "_"))
        return await handler(identity, actor, msg)

    async def _feature_save(self, identity: Any, msg: dict) -> Any:
        """A feature page's save (HK Settings -> Features): Mantel's feature host checks it with the shared
        checks and stores it in ``house/mantel_features`` (feature_pages.py). Without a feature host: not yet."""
        pages = getattr(self.features, "pages", None)
        if pages is None:
            raise SettingsError("not_yet", REFUSALS["not_yet"])
        from ..pages.feature_pages import PageError
        try:
            return await pages.save(identity, msg)
        except PageError as exc:
            if exc.code == "forbidden":
                log.warning("refused a feature settings change: %s", msg.get("type"))
            raise SettingsError(exc.code, str(exc), exc.fields or None) from None

    def _store(self, changes: list[tuple[str, str, dict]], actor: Actor, msg: dict, user_only: str | None = None,
               **kw) -> list[Doc]:
        if actor.label and "source" not in kw:
            kw["source"] = actor.label        # where a save came from ("Home Assistant": linked_settings.py)
        got = self.store.write(changes, actor=actor, message=msg["type"], **kw)
        if got:
            self.publish(user_only=user_only)
        return got

    def _house_version(self) -> int:
        d = self.store.get("house", "settings")
        return d.version if d else 0

    async def _settings_set(self, identity, actor, msg):
        """House settings. With ``expect_version`` (panel/get's versions["house"]; Edit mode's Room Order sends
        it): an older one is a `conflict` and nothing is written, as board/set's SET-7. The answer carries the
        document's version either way."""
        opened = msg.get("expect_version")
        if "expect_version" in msg and type(opened) is not int:
            raise SettingsError("invalid_format", fields={"expect_version": "number"})
        await self.need(identity, Scope("house", "settings"))
        expect = None if opened is None else {("house", "settings"): opened}
        self._store([("house", "settings", self._apply_house(msg["changes"]))], actor, msg, expect=expect)
        return {"settings": self.house_settings(), "version": self._house_version()}

    async def _calendar_color(self, identity, actor, msg):
        key, color = msg["key"], msg.get("color")
        if not isinstance(key, str) or not 5 <= len(key) <= 240:
            raise SettingsError("invalid_format", fields={"key": "invalid"})
        if color is not None and color not in PILL_COLORS:
            raise SettingsError("invalid_format", fields={"color": "choice"})
        await self.need(identity, Scope("house", "settings"))
        house = self.house_settings()
        cur = dict((house.get("calendar") or {}).get("event_colors") or {})
        if color:
            cur[key] = color
        else:
            cur.pop(key, None)
        self._store([("house", "settings", self._apply_house({"calendar.event_colors": cur}))], actor, msg)
        return {"event_colors": cur}

    async def _calendar_mark(self, identity, actor, msg):
        """An event marked a chore or given a glyph from its sheet, or a day's chore ticked off (hk_core
        changes.calendar_mark), as an event's color is."""
        from hk_core.settings import changes as CH
        # (a chore ticked off is the household's, as a to-do's is -- a Wall Tablet's, a child's: RBAC "chores"; marking an
        # event a chore or giving it a glyph is configuring. 2026-11-29, the owner: "I get not allowed when I try and
        # complete a chore")
        if "day" in msg and "chore" not in msg and "glyph" not in msg:
            await self.need_control(identity, "chores")
        else:
            await self.need(identity, Scope("house", "settings"))
        cal = self.house_settings().get("calendar") or {}
        try:
            change = CH.calendar_mark(cal, msg, self._today())
        except CH.Invalid as e:
            raise SettingsError("invalid_format", fields={"key": str(e)}) from None
        self._store([("house", "settings", self._apply_house(change))], actor, msg)
        cal = self.house_settings().get("calendar") or {}
        return {"event_marks": cal.get("event_marks") or {}, "chores_done": cal.get("chores_done") or []}

    def _today(self) -> str:
        from datetime import date
        return date.today().isoformat()

    async def _board_set(self, identity, actor, msg):
        dash = msg["dashboard"]
        if not isinstance(dash, str) or not KEY_RE["board"].match(dash):
            raise SettingsError("invalid_format", fields={"dashboard": "invalid"})
        # SET-7: the version the editor opened (panel/get's versions["board/<dash>"]); an older one is a
        # `conflict` (someone else saved meanwhile) and nothing is written. Without it the save goes as before.
        opened = msg.get("expect_version")
        if "expect_version" in msg and type(opened) is not int:
            raise SettingsError("invalid_format", fields={"expect_version": "number"})
        await self.need(identity, Scope("board", dash))
        cur = self.store.get("board", dash)
        if cur is None:
            raise SettingsError("no_item", "This dashboard has no item yet")
        new, errors = self.model.apply_board(cur.body, msg["changes"])
        if errors:
            raise SettingsError("invalid_format", fields=errors)
        got = self._store([("board", dash, new)], actor, msg,
                          expect={("board", dash): cur.version if opened is None else opened})
        # AS READ (resolved), as panel/get sends every screen and HK Frontend's board/set answers: the page keeps this
        # answer as the screen. Sent as stored it had no side_pane_read, so the settings page forgot which Side Pane
        # groups the screen sets, and its next change saved that one group alone -- the rest of the screen's pane
        # gone (the owner, 2026-11-01: "it deleted my whole side pane configuration")
        read = SM.boards(stored_of(self.store)).get(dash)
        return {"board": read if read is not None else self.store.body("board", dash),
                "version": got[0].version if got else cur.version}

    async def _tablet_set(self, identity, actor, msg):
        tid = msg["tablet"]
        if not isinstance(tid, str) or not KEY_RE["tablet"].match(tid):
            raise SettingsError("no_tablet", "There is no such tablet")
        await self.need(identity, Scope("tablet", tid))
        cur = self.store.get("tablet", tid)
        if cur is None:
            raise SettingsError("no_tablet", "There is no such tablet")
        new, errors = self.model.apply_tablet(cur.body, msg["changes"], tid)
        if errors:
            raise SettingsError("invalid_format", fields=errors)
        self._store([("tablet", tid, new)], actor, msg, expect={("tablet", tid): cur.version})
        return {"tablet": self.store.body("tablet", tid)}

    async def _setup_done(self, identity, actor, msg):
        if not isinstance(msg["done"], bool):
            raise SettingsError("invalid_format", fields={"done": "bool"})
        await self.need(identity, Scope("house", "setup"))
        self._store([("house", "setup", {**self.store.body("house", "setup"), "setup_done": msg["done"]})], actor, msg)
        return {"setup_done": msg["done"]}

    async def _chip_save(self, identity, actor, msg):
        await self.need(identity, Scope("house", "custom_chips"))
        chips = self._items("custom_chips")
        data, errors = self.model.chip(msg["name"], msg.get("after"), msg["card"])
        key = msg.get("key")
        if key and not any(c.get("key") == key for c in chips):
            errors["key"] = "chip_gone"
        if errors:
            raise SettingsError("invalid_format", fields=errors)
        if not key:
            taken = {c.get("key") for c in chips} | {p.get("path") for p in self._items("custom_pages")}
            base = (_slug(data["name"]) or "chip")[:36]
            key, n = base, 2
            while key in taken:
                key, n = f"{base}-{n}", n + 1
            chips.append({"key": key, **data})
        else:
            chips = [{"key": key, **data} if c.get("key") == key else c for c in chips]
        chips.sort(key=lambda c: str(c.get("name", "")).lower())
        self._store([("house", "custom_chips", {"items": chips})], actor, msg)
        return {"key": key, "custom_chips": chips}

    async def _chip_remove(self, identity, actor, msg):
        key = msg["key"]
        await self.need(identity, Scope("house", "custom_chips"))
        chips = self._items("custom_chips")
        if not isinstance(key, str) or not any(c.get("key") == key for c in chips):
            raise SettingsError("invalid_format", fields={"key": "chip_gone"})
        changes: list[tuple[str, str, dict]] = [
            ("house", "custom_chips", {"items": [c for c in chips if c.get("key") != key]})]
        token = CHIP_TOKEN + key
        for path, d in self.store.docs("board").items():      # and from every screen that listed it
            mine, order = list(d.body.get("chips_custom") or []), list(d.body.get("chips") or [])
            if key in mine or token in order:
                if not await self.allowed(identity, Scope("board", path)):
                    raise SettingsError("forbidden", f"may not change board/{path}")
                changes.append(("board", path, {**d.body, "chips_custom": [k for k in mine if k != key],
                                                "chips": [k for k in order if k != token]}))
        self._store(changes, actor, msg)                       # one transaction, all or nothing
        return {"custom_chips": self._items("custom_chips")}

    async def _settings_user_set(self, identity, actor, msg):
        uid = msg.get("user_id") or _sides(identity)[0]
        if not isinstance(uid, str) or not KEY_RE["user"].match(uid):
            raise SettingsError("invalid_format", fields={"user_id": "required"})
        await self.need(identity, Scope("user", uid))
        if not self.store.user_exists(uid):
            raise SettingsError("no_user", "There is no such user")
        new, errors = self.model.apply_user(self.store.body("user", uid), msg["changes"], self.house_settings())
        if errors:
            raise SettingsError("invalid_format", fields=errors)
        self._store([("user", uid, new)], actor, msg, user_only=uid)
        return {"user_id": uid, "settings": self.store.body("user", uid)}

    async def _settings_restore(self, identity, actor, msg):
        scope = self._scope(msg["scope"], msg["key"])
        version = msg["version"]
        if not isinstance(version, int) or isinstance(version, bool) or version < 1:
            raise SettingsError("invalid_format", fields={"version": "number"})
        if scope == Scope("house", "catalog"):
            raise SettingsError("forbidden", "the catalog is not edited")
        await self.need(identity, scope)
        body = self.store.version_body(scope.kind, scope.key, version)
        if body is None:
            raise SettingsError("no_version", f"{scope} has no version {version}")
        self.model.check_document(scope.kind, scope.key, body)
        # an old version of the house settings stored merged (before 0.1.78) comes back as the differences
        normalise = stored_house if scope == Scope("house", "settings") and looks_merged(body) else None
        got = self.store.restore(scope.kind, scope.key, version, actor=actor, message=msg["type"], normalise=normalise)
        if got:
            self.publish(user_only=scope.key if scope.kind == "user" else None)
            follow = self.after_restore.get(str(scope))
            if follow is not None:
                try:
                    follow()
                except Exception:  # noqa: BLE001 -- the restore is stored; say so in the log, not as its error
                    log.exception("%s: following a restore failed", scope)
        d = self.store.get(scope.kind, scope.key)
        return {"scope": scope.kind, "key": scope.key, "version": d.version if d else 0, "restored_from": version,
                "changed": got is not None}

    # -- renamed entities (renames.py; docs/development/Design-Notes.md "Renamed entities") ----------------------
    def rename_plan(self, pairs: list[tuple[str, str]]) -> RN.RenamePlan:
        """What following these renames (old, new, in the order they happened) would change, and leave."""
        return RN.plan(self.store, R.compose(pairs), self.model.check_document)

    def _renamed(self, rp: RN.RenamePlan, actor: Actor, msg: dict) -> list[Doc]:
        got = self._store(rp.writes, actor, msg, expect=rp.expect) if rp.writes else []
        follow = self.after_restore.get("house/music")
        if follow is not None and any(d.scope == "house" and d.key == "music" for d in got):
            try:
                follow()                       # Music keeps its own copy (music.py: host.changed)
            except Exception:  # noqa: BLE001 -- the renames are stored; say so in the log, not as an error
                log.exception("house/music: following a rename failed")
        return got

    def follow_renames(self, pairs: list[tuple[str, str]]) -> None:
        """Home Assistant renamed entities (ha_client's ``on_renames``, once a burst's registries are reloaded):
        follow them in every settings document, in one write by "Home Assistant". A rename across domains is not
        followed, as HK Frontend's rename.py never follows one."""
        pairs = [p for p in pairs if not R.pair_errors([p])]
        rp = self.rename_plan(pairs)
        if rp.empty():
            return
        try:
            self._renamed(rp, Actor(label="Home Assistant"), {"type": "mantel/settings/rename"})
        except SettingsError as exc:
            log.warning("renamed in Home Assistant: not followed (%s); settings_rename can follow them", exc)
            return
        if rp.changed:
            log.info("renamed in Home Assistant: %d rename(s) followed in %s", len(pairs), ", ".join(sorted(rp.changed)))
        left = {**rp.manual, **{k: [v] for k, v in rp.refused.items()}}
        for name, items in sorted(left.items()) + sorted(rp.conflicts.items()):
            log.warning("renamed in Home Assistant: left in %s: %s", name, "; ".join(items))

    async def _settings_rename(self, identity, actor, msg):
        """``mantel/settings/rename {renames: {old: new}}``: what follow_renames does, asked for (a rename Mantel
        missed while it was not connected). An Owner's: it may change Mantel's own feature settings."""
        given = msg["renames"]
        if not isinstance(given, dict) or not given:
            raise SettingsError("invalid_format", fields={"renames": "object"})
        pairs = list(given.items())
        errors = R.pair_errors(pairs)
        if errors:
            raise SettingsError("invalid_format", fields={f"renames.{k}" if k else "renames": v for k, v in errors.items()})
        if _sides(identity)[1] != "owner":
            log.warning("refused a rename across the settings: not an Owner")
            raise SettingsError("forbidden", "only an Owner renames entities across Mantel's settings")
        rp = self.rename_plan(pairs)
        for scope, key, _body in rp.writes:
            await self.need(identity, Scope(scope, key))
        got = self._renamed(rp, actor, msg)
        return {"documents": [{"scope": d.scope, "key": d.key, "version": d.version,
                               "previous": rp.expect.get((d.scope, d.key), 0)} for d in got], **rp.report()}

    # -- Wall Tablets' Add and Remove, a screen's title (HK Frontend's panel.py, now Mantel's) ------------------
    async def _tablet_add(self, identity, actor, msg):
        """A new tablet (Add Tablet): its settings checked as any change, its id from its name."""
        given = msg["tablet"]
        if not isinstance(given, dict):
            raise SettingsError("invalid_format", fields={"tablet": "object"})
        tid = SM.tablet_id(str(given.get("name") or ""), set(self.store.docs("tablet")))
        if not KEY_RE["tablet"].match(tid):
            raise SettingsError("invalid_format", fields={"name": "name_needed"})
        await self.need(identity, Scope("tablet", tid))
        return self.add_tablet(given, actor, msg["type"], tid=tid)

    def add_tablet(self, given: dict, actor: Actor, message: str, *, tid: str | None = None) -> dict:
        """Write a new HK tablet (its settings checked by the model) and publish it. The caller has decided who may:
        the socket's Add Tablet through RBAC (``_tablet_add``), enrolment as an Owner or Admin (devices.enroll)."""
        tid = tid or SM.tablet_id(str(given.get("name") or ""), set(self.store.docs("tablet")))
        if not KEY_RE["tablet"].match(tid):
            raise SettingsError("invalid_format", fields={"name": "name_needed"})
        new, errors = self.model.apply_tablet({}, {"name": "", **given}, tid)
        if errors:
            raise SettingsError("invalid_format", fields=errors)
        new["uid"] = f"tablet_{tid}"
        self._store([("tablet", tid, new)], actor, {"type": message})
        return {"id": tid, "tablet": self.store.body("tablet", tid)}

    async def _tablet_remove(self, identity, actor, msg):
        """A tablet gone: its document (its history stays), and the devices that spoke for it signed out
        (``after_tablet_removed``: devices.retire_room); its screen and its kiosk app stay."""
        tid = msg["tablet"]
        if not isinstance(tid, str) or not KEY_RE["tablet"].match(tid) or self.store.get("tablet", tid) is None:
            raise SettingsError("no_tablet", "There is no such tablet")
        await self.need(identity, Scope("tablet", tid))
        room = self.store.body("tablet", tid).get("room") or None
        self.store.remove("tablet", tid, actor=actor, message=msg["type"])
        self.publish()
        gone: list = []
        # (a room another HK tablet still has keeps its devices: they speak for that one -- read from this store, which the
        # features host's copy of the tablets follows only after publish)
        if room and any((self.store.body("tablet", t).get("room") or None) == room for t in self.store.docs("tablet")):
            room = None
        if room and self.after_tablet_removed is not None:
            try:
                gone = list(self.after_tablet_removed(tid, room, identity) or [])
            except Exception:  # noqa: BLE001 -- the tablet is gone either way; its devices stay listed
                log.exception("could not sign out tablet %s's devices", tid)
        return {"removed": tid, "devices_revoked": len(gone)}

    async def _dashboard_titled(self, identity, actor, msg):
        """HK Settings asks this after renaming a screen: on Mantel a screen's title is its board's own, so this
        only answers it (HK Frontend followed an HA dashboard's title here)."""
        path = msg["dashboard"]
        if not isinstance(path, str) or not KEY_RE["board"].match(path) or self.store.get("board", path) is None:
            raise SettingsError("no_dashboard", "There's no dashboard at that address")
        await self.need(identity, Scope("board", path))
        return {"title": self.screen_title(path, self.store.body("board", path))}

    # -- accessories, favorites, Hidden Accessories (HK Frontend's accessories.py and hiding.py, now Mantel's) ---
    def _accessories(self) -> dict:
        return ACC.clean(self.store.body("house", "accessories"))

    def _acc_version(self) -> int:
        d = self.store.get("house", "accessories")
        return d.version if d else 0

    async def _acc_change(self, identity, actor, msg, work):
        """One change to the accessories document. With ``expect_version`` (panel/get's versions["accessories"],
        as board/set's SET-7; Edit mode sends it): an older one is a `conflict` and nothing is written, and the
        answer carries the new version -- a dict answer (set, room_scenes) gains "version", a list answer (order,
        page_order) comes as {"entities": [...], "version": n}. Without it the answer is as before."""
        opened = msg.get("expect_version")
        if "expect_version" in msg and type(opened) is not int:
            raise SettingsError("invalid_format", fields={"expect_version": "number"})
        await self.need(identity, Scope("house", "accessories"))
        try:
            doc, answer = work(self._accessories())
        except ACC.Refused as exc:
            raise SettingsError("invalid_format", fields=exc.fields) from None
        if opened is None:
            self._store([("house", "accessories", doc)], actor, msg)
            return answer
        self._store([("house", "accessories", doc)], actor, msg, expect={("house", "accessories"): opened})
        version = self._acc_version()
        return {**answer, "version": version} if isinstance(answer, dict) else {"entities": answer, "version": version}

    async def _accessory_set(self, identity, actor, msg):
        changes = {k: msg[k] for k in ACC.FIELDS if k in msg}
        return await self._acc_change(identity, actor, msg,
                                      lambda d: ACC.set_one(d, msg["entity_id"], changes, msg.get("screen")))

    async def _accessory_order(self, identity, actor, msg):
        return await self._acc_change(identity, actor, msg, lambda d: ACC.order(d, msg["area_id"], msg["entities"]))

    async def _accessory_into(self, identity, actor, msg):
        return await self._acc_change(identity, actor, msg, lambda d: ACC.into(d, msg["area_id"], msg["into"]))

    async def _accessory_page_order(self, identity, actor, msg):
        return await self._acc_change(identity, actor, msg, lambda d: ACC.page_order(d, msg["page"], msg["entities"]))

    async def _accessory_room_scenes(self, identity, actor, msg):
        def work(d):
            doc, scenes = ACC.room_scenes(d, msg["area_id"], msg["entities"])
            return doc, {"scenes": scenes}
        return await self._acc_change(identity, actor, msg, work)

    async def _board_favorite(self, identity, actor, msg):
        """An accessory added to (or taken off) one screen's Favorites, at the end (HK's board/favorite)."""
        dash, eid, on = msg["dashboard"], msg["entity_id"], msg["favorite"]
        if not isinstance(dash, str) or not KEY_RE["board"].match(dash):
            raise SettingsError("invalid_format", fields={"dashboard": "invalid"})
        if not isinstance(eid, str) or not ACC.ENTITY.match(eid):
            raise SettingsError("invalid_format", fields={"entity_id": "invalid"})
        if not isinstance(on, bool):
            raise SettingsError("invalid_format", fields={"favorite": "bool"})
        await self.need(identity, Scope("board", dash))
        cur = self.store.get("board", dash)
        if cur is None:
            raise SettingsError("no_item", "This dashboard has no item yet")
        favs = [f for f in (cur.body.get("favorites") or []) if f != eid]
        if on:
            favs.append(eid)
        self._store([("board", dash, {**cur.body, "favorites": favs})], actor, msg, expect={("board", dash): cur.version})
        return {"favorites": favs}

    def _hiding(self):
        hiding = self.hiding() if callable(self.hiding) else None
        if hiding is None or not hiding.ready:
            raise SettingsError("unavailable", "Mantel has no copy of the house to work Hidden Accessories out from")
        return hiding

    def _hide_settings(self) -> dict:
        return {**self.house_settings(), "accessories": self._accessories()}

    @staticmethod
    def _hide_ids(msg) -> list[str]:
        ids = msg["entity_ids"]
        if not isinstance(ids, list) or not 1 <= len(ids) <= ACC.IDS_MAX or \
                not all(isinstance(i, str) and ACC.ENTITY.match(i) for i in ids):
            raise SettingsError("invalid_format", fields={"entity_ids": "invalid"})
        return list(dict.fromkeys(ids))

    async def _hide_write(self, identity, actor, msg, changes: dict, acc_changes: dict) -> None:
        writes: list[tuple[str, str, dict]] = []
        if changes:
            await self.need(identity, Scope("house", "settings"))
            writes.append(("house", "settings", self._apply_house(changes)))
        if acc_changes:
            await self.need(identity, Scope("house", "accessories"))
            writes.append(("house", "accessories", ACC.set_many(self._accessories(), acc_changes)))
        if writes:
            self._store(writes, actor, msg)                     # one transaction, as HA's one save

    async def _hidden_set(self, identity, actor, msg):
        """Hide these accessories everywhere, or from exactly the places given (HK's hidden/set)."""
        from ..accessories.hidden import ORDER
        await self.need(identity, Scope("house", "settings"))
        ids, places = self._hide_ids(msg), msg.get("places", {})
        if not isinstance(msg["everywhere"], bool):
            raise SettingsError("invalid_format", fields={"everywhere": "bool"})
        if not isinstance(places, dict) or not all(k in ORDER and isinstance(v, bool) for k, v in places.items()):
            raise SettingsError("invalid_format", fields={"places": "invalid"})
        hiding = self._hiding()
        changes, acc_changes = hiding.plan(self._hide_settings(), ids, msg["everywhere"], places)
        await self._hide_write(identity, actor, msg, changes, acc_changes)
        return hiding.snapshot(self._hide_settings(), ids)

    async def _hidden_also(self, identity, actor, msg):
        """Also count these accessories in (or no longer in) the kinds given (HK's hidden/also)."""
        from hk_core.settings.kinds import KINDS
        await self.need(identity, Scope("house", "settings"))
        ids, kinds = self._hide_ids(msg), msg["kinds"]
        if not isinstance(kinds, dict) or not all(k in KINDS and isinstance(v, bool) for k, v in kinds.items()):
            raise SettingsError("invalid_format", fields={"kinds": "invalid"})
        hiding = self._hiding()
        changes = hiding.also_plan(self._hide_settings(), ids, kinds)
        await self._hide_write(identity, actor, msg, changes, {})
        return hiding.snapshot(self._hide_settings(), ids)
