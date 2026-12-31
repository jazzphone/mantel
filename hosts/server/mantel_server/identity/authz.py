"""P3.7 wiring: from a request's identity (P3.1) to an RBAC subject (P3.2), and the hooks the read
filter (view.py), the connectors (P3.4) and the command gateway (P3.3) decide with.

* **The door.** ``resolve_door`` is installed as ``app["door_resolver"]`` (sessions.door_of asks it).
  Caddy (P3.6) stamps ``X-Mantel-Door: lan|tunnel`` after deleting any client value. Mantel believes
  a *lan* claim only from a peer in ``cfg.trusted_proxies``; a request from loopback with no claim is
  the loopback prototype and is ``lan``; anything else is ``tunnel`` (fail closed). A claim that can
  only tighten the rules (``tunnel``, or any Cloudflare header) is honoured from anyone.
* **The principal.** One per client connection (``Principal``): the session's Identity, the Subject
  built from it (roles, ids, door, ``fresh_factor_at``, the stored area scopes; a tablet with no
  stored scope gets its enrolled room), and the source IP. ``refresh`` re-reads the session and the
  device from the database, so a role change or a revocation counts at the next command
  (and on the once-a-minute tick for what a socket may see).
* **The house policy.** The stored policy (``RbacStore.policy()``) plus the house grants recorded in
  docs/phase3/GATEWAY.md (there is no step-up on any door, decision 25):
    - a wall tablet may view and live-view every camera (the doorbell pop-up shows on all tablets,
      whatever room the doorbell is in). Devices are refused on the tunnel door anyway.
* **Hooks** for ``connectors.Hooks``: ``may_read(principal, kind, ids)``, ``may_view(principal, eid)``.
"""
from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, field, replace
from ipaddress import ip_address
from typing import Any, Callable, Iterable

from aiohttp import web

from . import rbac, sessions
from .rbac import Context, Decision, Grant, Policy, Subject

log = logging.getLogger("mantel.authz")

CF_HEADERS = ("Cf-Connecting-Ip", "Cf-Access-Jwt-Assertion", "Cf-Ray")
DOOR_HEADER = "X-Mantel-Door"
ENTITY_ID = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")
# P3.4's feature names that are not RBAC features: media browsing is decided as music.
FEATURE_ALIASES = {"media": "music"}
# House grants added to the stored policy (decision recorded in GATEWAY.md).
HOUSE_GRANTS: tuple[Grant, ...] = (
    Grant(effect="allow", actions=("view",), resource_kind="feature", resource="cameras",
          roles={"wall_tablet"}, note="the doorbell pop-up on every wall tablet (LAN only: devices never on the tunnel)"),
    # Phase 4 music (docs/phase4/MANTEL-FEATURES.md "Music"): HK's Music page on every
    # wall tablet, as in HA (each tablet is an HA user who may use it). Which speakers it shows and plays stays
    # its room's (the role's area grants); an Owner adjusts it with an ordinary deny grant.
    Grant(effect="allow", actions=("view", "control"), resource_kind="feature", resource="music",
          roles={"wall_tablet"}, note="HK's Music page on every wall tablet; its speakers are still its room's"),
    Grant(effect="allow", actions=("view",), resource_kind="feature", resource="live_tv",
          roles={"wall_tablet"}, note="Live TV on every wall tablet, as in HA (each channel's camera: the grant above)"),
    # Phase 17 (docs/phase17/INTERCOM.md decision 8): the Intercom on every wall tablet. Which rooms it reaches is
    # decided per speaker with intercom_policy (INTERCOM_GRANTS below); an Owner adjusts it with a deny grant.
    Grant(effect="allow", actions=("view", "control"), resource_kind="feature", resource="intercom",
          roles={"wall_tablet"}, note="the Intercom on every wall tablet; its rooms are the Intercom's enabled ones"),
)

# THE DOORBELL ON EVERY WALL TABLET, live: watching any camera (`camera.live`) and talking at the door
# (`camera.talk`) are `control.sensitive` on the cameras feature, which also covers every other camera
# service (turn off, record, play a stream elsewhere). So the grant is not in HOUSE_GRANTS: it is added only
# where those two are decided (doorbell_policy: Authz.may_still, and talk_policy for the talk checks).
DOORBELL_GRANTS: tuple[Grant, ...] = (
    Grant(effect="allow", actions=("control.sensitive",), resource_kind="feature", resource="cameras",
          roles={"wall_tablet"}, note="live view and talk-back of the doorbell pop-up on every wall tablet (only those)"),
)

# THE DOORBELL'S TALK-BACK SPEAKERS for wall tablets (decision recorded in GATEWAY.md "Doorbell
# talk-back"). HK configures the doorbell pop-up in its own settings (a pop-up of kind `camera`: its
# `entity` camera and its `speaker`, hk_core settings.model.popup; Mantel's settings store keeps them
# as the house document `popups`). Every wall tablet may `control` exactly those speakers, and ONLY
# for talk-back (the gateway's two talk checks decide with talk_policy; any other command on the
# speaker -- volume, play, power -- is decided without it, by the tablet's room as before). An Owner
# adjusts it with an ordinary grant: an explicit deny on the speaker for `wall_tablet` (or one device)
# wins, since deny always wins over allow.
TALK_ROLES = frozenset({"wall_tablet"})
TALK_NOTE = "talk-back on the doorbell's speaker, from HK's pop-up settings (talk only)"
_SPEAKER = re.compile(r"^media_player\.[a-z0-9_]+$")


def talk_speakers(popups: Iterable[Any]) -> frozenset[str]:
    """The speakers of HK's camera pop-ups (the doorbell sheet's talk-back target)."""
    out = set()
    for p in popups or ():
        if not isinstance(p, dict) or (p.get("kind") or "camera") != "camera":
            continue
        sp = p.get("speaker")
        if isinstance(sp, str) and _SPEAKER.match(sp):
            out.add(sp)
    return frozenset(out)


def talk_grants(speakers: Iterable[str]) -> tuple[Grant, ...]:
    return tuple(Grant(effect="allow", actions=("control",), resource_kind="entity", resource=s, roles=TALK_ROLES,
                       note=TALK_NOTE) for s in sorted(speakers))


# THE INTERCOM'S ROOMS for wall tablets (docs/phase17/INTERCOM.md "Permissions"): every wall tablet may `control`
# exactly the speakers an Owner turned on in Settings -> Intercom, and ONLY for the Intercom's checks (decide_intercom;
# music on those speakers is still decided by the tablet's room). A person with an area-limited role (Child, Guest) is
# decided by their ordinary grants; an explicit deny on a speaker still wins.
INTERCOM_ROLES = frozenset({"wall_tablet"})
INTERCOM_NOTE = "the Intercom's enabled rooms, from Settings -> Intercom (Intercom only)"


def intercom_grants(speakers: Iterable[str]) -> tuple[Grant, ...]:
    return tuple(Grant(effect="allow", actions=("control",), resource_kind="entity", resource=s,
                       roles=INTERCOM_ROLES, note=INTERCOM_NOTE) for s in sorted(speakers))


# LIVE TV IN APPLE'S HOME APP (cameras/live_tv_buttons.py): a screen's TV turned on plays a channel on an AirPlay screen
# as the linked Service actor (alarm_pin.LINKED_ACTOR), and Live TV's gate and the stream's key decide with this policy,
# not the command gateway's (linked_actions.py's grants never reach them). So the actor gets, only while a TV is set up:
# Live TV (view on the feature) and view on exactly the cameras of the channels a TV plays (policy_for), and live
# view of the same cameras (`camera.live`, control.sensitive) only where live view is decided (doorbell_policy).
LINKED_TV_ACTOR = "mantel:linked"        # alarm_pin.LINKED_ACTOR, spelled out here (tests pin the two equal)
LINKED_TV_NOTE = "Live TV in Apple's Home app (Settings -> Live TV -> Home App): the channels its TVs play"


def live_tv_button_grants(cameras: tuple[str, ...]) -> tuple[Grant, ...]:
    if not cameras:
        return ()
    return (Grant(effect="allow", actions=("view",), resource_kind="feature", resource="live_tv",
                  users={LINKED_TV_ACTOR}, note=LINKED_TV_NOTE),
            *(Grant(effect="allow", actions=("view",), resource_kind="entity", resource=c, users={LINKED_TV_ACTOR},
                    note=LINKED_TV_NOTE) for c in cameras))


# A NOTIFICATION'S CAMERA ON AIRPLAY SCREENS (features/airplay_alerts.py): its own Service actor may view, live, exactly
# the cameras of the notifications that name a screen, and nothing else.
NOTIFY_ACTOR = "mantel:notifications"    # airplay_alerts.ACTOR, spelled out here (a test pins the two equal)
NOTIFY_NOTE = "a notification's camera on AirPlay screens (Settings -> Notifications)"


def notify_grants(cameras: tuple[str, ...], action: str = "view") -> tuple[Grant, ...]:
    return tuple(Grant(effect="allow", actions=(action,), resource_kind="entity", resource=c, users={NOTIFY_ACTOR},
                       note=NOTIFY_NOTE) for c in cameras)


def live_tv_button_live(cameras: tuple[str, ...]) -> tuple[Grant, ...]:
    return tuple(Grant(effect="allow", actions=("control.sensitive",), resource_kind="entity", resource=c,
                       users={LINKED_TV_ACTOR}, note=LINKED_TV_NOTE + " (live view only)") for c in cameras)


def _is_loopback(peer: str | None) -> bool:
    try:
        return peer is not None and ip_address(peer).is_loopback
    except ValueError:
        return False


def _global_peer(peer: str | None) -> bool:
    """The socket peer itself is an internet address (not private, loopback or link-local)."""
    try:
        ip = ip_address((peer or "").split("%", 1)[0])
    except ValueError:
        return True                                       # unknown: never the LAN door
    if ip.version == 6 and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return ip.is_global


def _global_client(request: web.Request) -> bool:
    """The forwarded client is an internet address (not private, loopback or link-local)."""
    try:
        ip = ip_address(sessions.client_ip(request) or "")
    except ValueError:
        return False
    if ip.version == 6 and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return ip.is_global


def claim_of(headers) -> str | None:
    claim = headers.get(DOOR_HEADER)
    return claim.strip().lower() if claim is not None else None


def resolve_door(request: web.Request) -> str:
    """'lan' or 'tunnel' for this request (see the module docstring). Never raises."""
    h = request.headers
    if any(k in h for k in CF_HEADERS):
        return "tunnel"
    from ..network import direct, proxy_trust
    if getattr(request, "get", None) is not None and request.get("link_direct"):
        # Mantel Link straight to Mantel Connect's listener (connect_pairing.LINK_PATHS): no proxy stamps a door, the
        # socket peer decides -- a home address is the LAN door, an internet one never
        return "tunnel" if _global_peer(request.remote) else "lan"
    if direct.builtin_https(request):
        # the App's built-in HTTPS listener (direct.py): no proxy stamps a door, the socket peer decides.
        # A stricter claim from the client is still honoured.
        if claim_of(h) not in (None, "lan"):
            return "tunnel"
        return direct.https_door(request)
    if getattr(request, "get", None) is not None and request.get("ha_core"):
        # HA App mode: HA Core's own socket peer on linked mode's endpoint only (ingress.middleware marks it;
        # the endpoint still wants a Service credential) -- the machine on the far side is the HA host
        return "lan"
    claim = claim_of(h)
    peer = request.remote
    if proxy_trust.is_trusted(request):
        if claim == "lan":
            # with the home's own proxy, only with this installation's door key (door_key.py)
            from . import door_key
            if door_key.door_allowed(request):
                if direct.is_direct(request) and _global_client(request):
                    # the App's direct port: a keyed `lan` for an internet client means the proxy host is
                    # reachable from outside (defence in depth; DOCS.md asks for an access list)
                    proxy_trust._warn(peer, f"{DOOR_HEADER}: lan for an internet client")
                    return "tunnel"
                return "lan"
            proxy_trust._warn(peer, f"{DOOR_HEADER}: lan without the right {door_key.HEADER}")
        return "tunnel"                                   # Caddy always stamps: missing/unknown fails closed
    if direct.is_direct(request):
        if claim == "lan" and proxy_trust.listed(request):
            from . import door_key
            proxy_trust._warn(peer, f"{DOOR_HEADER}: lan without the right {door_key.HEADER}")
        return "tunnel"                                   # the direct port behind the home's proxy: not loopback rules
    if claim is not None and claim != "lan":
        return "tunnel"                                   # a stricter claim is honoured from anyone
    if claim == "lan" and not _is_loopback(peer):
        log.warning("ignored %s: lan from untrusted peer %s", DOOR_HEADER, peer)
    return "lan" if _is_loopback(peer) else "tunnel"


@dataclass
class Principal:
    """Who is on one client connection. Mutable: ``Authz.refresh`` keeps it current."""
    identity: sessions.Identity
    subject: Subject
    source_ip: str | None = None
    gate: Any = None                      # the rbac.Gate of this connection's read filter
    valid: bool = True
    extra: dict = field(default_factory=dict)

    @property
    def user(self) -> sessions.User | None:
        return self.identity.user

    @property
    def device(self) -> sessions.Device | None:
        return self.identity.device

    @property
    def door(self) -> str:
        return self.identity.door

    @property
    def fresh_factor_at(self) -> float | None:
        return self.identity.fresh_factor_at

    @property
    def via(self) -> str | None:
        return self.identity.via


class Authz:
    def __init__(self, app: web.Application, hub, rbac_store, clock: Callable[[], float] = time.time) -> None:
        self.app = app
        self.hub = hub
        self.rbac = rbac_store
        self.clock = clock
        self.tz = getattr(app.get("cfg"), "house_tz", "UTC") or "UTC"
        self.tz_source = "config"
        self._derived: dict[str, tuple[Policy, Policy]] = {}   # door -> (stored policy, house policy)
        self._ctx: tuple[tuple, Context] | None = None

    # -- time and registry ------------------------------------------------------------------------
    def set_tz(self, tz: str, source: str) -> bool:
        """Use `tz` (an IANA name) for schedules. False if it is not a zone this system knows."""
        try:
            Context(now=0.0, tz=tz)
        except Exception:  # noqa: BLE001 -- ZoneInfoNotFoundError, ValueError, ...
            log.warning("house time zone %r is unknown here; keeping %s", tz, self.tz)
            return False
        changed = tz != self.tz
        self.tz, self.tz_source = tz, source
        return changed

    def context(self) -> Context:
        """Registry lookups and the exact time. The lookups read the live registry and states at each call
        (a room moved in Home Assistant counts at once, rbac.Context.from_registry), so they are built once
        per zone and registry; the time is always now (a schedule window must count at once)."""
        now = self.clock()
        key = (self.tz, id(self.hub.registry), id(self.hub.store))
        cached = self._ctx
        if cached is None or cached[0] != key:
            store = self.hub.store
            cached = (key, Context.from_registry(self.hub.registry, now, self.tz, lambda: store.states))
            self._ctx = cached
        return replace(cached[1], now=now)

    # -- the policy -------------------------------------------------------------------------------
    def policy_for(self, subject: Subject) -> Policy:
        base = self.rbac.policy()            # cached by the store until a grant/role/scope write
        # (a timer turned on in Which Timers belongs to no room, and every tablet shows its last minute, as a quick timer's)
        timers = getattr(self.app.get("timers"), "turned_on", None) or ()
        tv = self.tv_button_cameras()
        shown = self.notify_cameras()
        key = (tuple(sorted(timers)), tv, shown)
        cached = self._derived.get(subject.door)
        if cached is not None and cached[0] is base and cached[2] == key:
            return cached[1]
        extra = tuple(Grant(effect="allow", actions=frozenset({"view", "control"}), resource_kind="entity", resource=e, roles=frozenset({"wall_tablet"})) for e in key[0])
        got = replace(base, grants=tuple(base.grants) + HOUSE_GRANTS + extra + live_tv_button_grants(tv)
                      + notify_grants(shown))
        self._derived[subject.door] = (base, got, key)
        return got

    def decide(self, subject: Subject, action: str, entity_id: str | None, *, feature: str | None = None,
               ctx: Context | None = None) -> Decision:
        return self.policy_for(subject).decide(subject, action, entity_id, ctx or self.context(), feature=feature)

    # -- talk-back (the doorbell's speaker for wall tablets; see TALK_ROLES) ------------------------
    def talk_speakers(self) -> frozenset[str]:
        """The doorbell talk-back speakers HK's pop-up settings name (Mantel's settings store)."""
        svc = self.app.get("settings")
        store = getattr(svc, "store", None)
        if store is None:
            return frozenset()
        try:
            return talk_speakers(store.body("house", "popups").get("items") or [])
        except Exception:  # noqa: BLE001 -- unreadable settings grant nothing
            log.exception("could not read HK's pop-ups for the talk-back speakers")
            return frozenset()

    def tv_button_cameras(self) -> tuple[str, ...]:
        """The Live TV channel cameras the Home app's TVs play (cameras/live_tv_buttons.py ``cameras``): none while no
        TV is set up. Read as it is (worked out when the TVs or the house change), never computed here."""
        got = getattr(self.app.get("live_tv_buttons"), "cameras", None)
        return got if isinstance(got, tuple) else ()

    def notify_cameras(self) -> tuple[str, ...]:
        """The cameras a notification may show on an AirPlay screen (airplay_alerts ``cameras``), read as it is."""
        got = getattr(self.app.get("airplay_alerts"), "cameras", None)
        return got if isinstance(got, tuple) else ()

    def doorbell_policy(self, subject: Subject) -> Policy:
        """The house policy plus DOORBELL_GRANTS, and live view of the Live TV TVs' channels for the linked actor.
        Used ONLY for camera live view and talk-back."""
        base = self.policy_for(subject)
        cached = getattr(self, "_doorbell_cache", None)
        if cached is not None and cached[0] is base:
            return cached[1]
        got = replace(base, grants=tuple(base.grants) + DOORBELL_GRANTS + live_tv_button_live(self.tv_button_cameras())
                      + notify_grants(self.notify_cameras(), "control.sensitive"))
        self._doorbell_cache = (base, got)
        return got

    def talk_policy(self, subject: Subject) -> Policy:
        """The doorbell policy plus the talk-back speaker grants. Used ONLY for the talk-back checks."""
        base = self.doorbell_policy(subject)
        speakers = self.talk_speakers()
        if not speakers:
            return base
        key = (id(base), speakers)
        cached = getattr(self, "_talk_cache", None)
        if cached is not None and cached[0] == key and cached[1] is base:
            return cached[2]
        got = replace(base, grants=tuple(base.grants) + talk_grants(speakers))
        self._talk_cache = (key, base, got)
        return got

    def decide_talk(self, subject: Subject, action: str, entity_id: str | None, *, feature: str | None = None,
                    ctx: Context | None = None) -> Decision:
        return self.talk_policy(subject).decide(subject, action, entity_id, ctx or self.context(), feature=feature)

    # -- the Intercom (its enabled rooms for wall tablets; see INTERCOM_ROLES) ----------------------
    def intercom_speakers(self) -> frozenset[str]:
        """The rooms turned on in Settings -> Intercom (Mantel's settings store, ``house/intercom``)."""
        svc = self.app.get("settings")
        store = getattr(svc, "store", None)
        if store is None:
            return frozenset()
        try:
            rooms = (store.body("house", "intercom") or {}).get("rooms") or {}
            return frozenset(e for e, r in rooms.items() if isinstance(r, dict) and r.get("enabled") is True
                             and _SPEAKER.match(e))
        except Exception:  # noqa: BLE001 -- unreadable settings grant nothing
            log.exception("could not read the Intercom's rooms")
            return frozenset()

    def intercom_policy(self, subject: Subject) -> Policy:
        """The house policy plus the Intercom's room grants. Used ONLY for the Intercom's checks."""
        base = self.policy_for(subject)
        speakers = self.intercom_speakers()
        if not speakers:
            return base
        key = (id(base), speakers)
        cached = getattr(self, "_intercom_cache", None)
        if cached is not None and cached[0] == key and cached[1] is base:
            return cached[2]
        got = replace(base, grants=tuple(base.grants) + intercom_grants(speakers))
        self._intercom_cache = (key, base, got)
        return got

    def decide_intercom(self, subject: Subject, action: str, entity_id: str | None, *, feature: str | None = None,
                        ctx: Context | None = None) -> Decision:
        return self.intercom_policy(subject).decide(subject, action, entity_id, ctx or self.context(), feature=feature)

    # -- identity -> subject ----------------------------------------------------------------------
    def rules_door(self, door: str) -> str:
        """The door whose RBAC rules apply. 'ha' (HA's sidebar through Ingress, HA App mode) follows
        cfg.ha_door_rules: "trusted" (the App's default: the sidebar and the Companion
        app are trusted as HK in HA always was) and "lan" get the LAN's rules, "tunnel" the tunnel's
        (docs/phase3/HA-APP.md). Unknown: tunnel (fail closed)."""
        if door == "ha":
            return "lan" if self.ha_door_mode() in ("trusted", "lan") else "tunnel"
        return door if door in rbac.DOORS else "tunnel"

    def ha_door_mode(self) -> str:
        mode = getattr(self.app.get("cfg"), "ha_door_rules", "tunnel")
        return mode if mode in ("trusted", "lan", "tunnel") else "tunnel"

    def ha_trusted(self, ident: sessions.Identity) -> bool:
        """A person through HA's sidebar when the sidebar is trusted: HA's own sign-in counts as a fresh
        sign-in (for account administration) and the "remote access" notice is not sent, as HK in HA never
        had either. Roles still decide what they may do."""
        return ident.door == "ha" and ident.user is not None and self.ha_door_mode() == "trusted"

    def ha_tablet(self, ident: sessions.Identity) -> bool:
        """A wall tablet that is its own HA user (ingress.py ``ha_tablet_links``), through HA's sidebar
        with the home rules (``trusted`` or ``lan``): the LAN door's tablet in every respect -- the same
        RBAC rules (its role's grants decide, with no PIN), and no "remote access" notice to the
        Owners. Its trust root is the HA user Ingress vouches for (HA's trusted_networks sign-in on the
        tablet), never a device credential. With ``tunnel`` rules ingress.py refuses such a tablet."""
        d = ident.device
        return ident.door == "ha" and d is not None and bool(d.ha_user_id) and self.rules_door("ha") == "lan"

    def home_door(self, ident: sessions.Identity) -> bool:
        """Where an Owner may change house-level wiring (linked mode's ownership, Service credentials):
        the LAN door, or HA's sidebar when it has the home rules -- in the HA App there is no LAN door."""
        return ident.door == "lan" or (ident.door == "ha" and self.rules_door("ha") == "lan")

    def _ha_tablet_link_live(self, ha_user_id: str, device_id: str) -> bool:
        store = self.app.get("store")
        if store is None:
            return True
        try:
            return store.db.execute("SELECT 1 FROM ha_tablet_links WHERE ha_user_id = ? AND device_id = ?",
                                    (ha_user_id, device_id)).fetchone() is not None
        except Exception:  # noqa: BLE001 -- no table (a bare test database): no link
            return False

    def subject_of(self, ident: sessions.Identity) -> Subject:
        u, d = ident.user, ident.device
        subject = self.rbac.subject(user_role=u.role if u else None, user_id=u.id if u else None,
                                    device_role=d.role if d else None, device_id=d.id if d else None,
                                    door=self.rules_door(ident.door),
                                    fresh_factor_at=(self.clock() if self.ha_trusted(ident)
                                                     else ident.fresh_factor_at if u else None))
        if d is not None and not subject.device_areas and d.room:
            subject = replace(subject, device_areas=frozenset({d.room}))  # its enrolled room, until scoped
        return subject

    def principal(self, request: web.Request) -> Principal:
        return self.principal_of(sessions.identity(request), sessions.client_ip(request))

    def principal_of(self, ident: sessions.Identity, source_ip: str | None = None) -> Principal:
        """A connection's principal for an identity that came another way than a request (linked_reads.py: a
        linked HK Frontend's dashboard, as the person linked to its Home Assistant user)."""
        p = Principal(ident, self.subject_of(ident), source_ip)
        p.gate = rbac.Gate(lambda: self.policy_for(p.subject), p.subject, self.context)
        return p

    def refresh(self, p: Principal) -> bool:
        """Re-read the session and device rows. False (and ``p.valid`` cleared) when either is gone."""
        ident = p.identity
        now = self.clock()
        user, fresh_at, fresh = ident.user, ident.fresh_factor_at, ident.fresh_factor
        if ident.session_id is not None:
            mgr = self.app.get("sessions")
            row = mgr.get(ident.session_id, now) if mgr is not None else None
            if row is None:
                p.valid = False
                return False
            user = sessions.user_from_row(row)
            fresh_at, fresh = row["fresh_factor_at"], row["fresh_factor"]
        elif user is not None and ident.door == "ha" and user.ha_user_id:
            # Home Assistant's sidebar before the page set Mantel's cookies (ingress.resolve: the user, no
            # session). No session row to re-read, so the link itself is: unlinked, disabled or re-linked to
            # someone else ends it, and a role change counts, as for a session.
            from ..network.ingress import linked_user
            row = linked_user(self.app["store"].db, user.ha_user_id)
            if row is None or row["disabled"] or row["id"] != user.id:
                p.valid = False
                return False
            user = replace(user, name=row["name"], role=row["role"], kind=row["kind"], username=row["username"])
        device = ident.device
        if device is not None:
            mgr = self.app.get("devices")
            row = mgr.get(device.id) if mgr is not None else None
            if row is None or row["revoked"] is not None:
                p.valid = False
                return False
            if device.ha_user_id and not self._ha_tablet_link_live(device.ha_user_id, device.id):
                p.valid = False                      # the Owner unlinked the tablet's HA user
                return False
            device = sessions.Device(id=row["id"], name=row["name"], role=row["role"], room=row["room"],
                                     ha_user_id=device.ha_user_id, ha_name=device.ha_name)
        p.identity = replace(ident, user=user, device=device, fresh_factor_at=fresh_at, fresh_factor=fresh)
        p.subject = self.subject_of(p.identity)
        if p.gate is not None:
            p.gate.subject = p.subject
        return True

    # -- the P3.4 hooks ---------------------------------------------------------------------------
    def may_read(self, principal: Any, kind: str, ids: Iterable[str]) -> list[str]:
        """The ids (entity ids, statistic ids that are entity ids, or ``feature:<name>``) the subject
        may ``kind`` ("view" / "history"). Anything else is refused."""
        if not isinstance(principal, Principal) or not principal.valid or kind not in ("view", "history"):
            return []
        subject, ctx = principal.subject, self.context()
        policy = self.policy_for(subject)
        out = []
        for i in ids:
            if not isinstance(i, str):
                continue
            if i.startswith("feature:"):
                f = FEATURE_ALIASES.get(i[8:], i[8:])
                if f in rbac.FEATURE_DOMAINS and policy.decide(subject, kind, None, ctx, feature=f).allowed:
                    out.append(i)
            elif ENTITY_ID.match(i) and policy.decide(subject, kind, i, ctx).allowed:
                out.append(i)
        return out

    def may_view(self, principal: Any, entity_id: str) -> bool:
        """Camera live view: the subject may ``view`` the camera AND ``camera.live`` is allowed, as for its
        still (``may_still``). ``camera.live`` alone let a camera hidden by a deny on ``view`` (gone from the
        page, its still refused) still be watched by its guessed entity id. Exactly True or False."""
        return self.may_still(principal, entity_id)

    def may_still(self, principal: Any, entity_id: str) -> bool:
        """A camera still (``GET /api/camera/<entity>/still``): the live-view policy. The subject may
        ``view`` the camera and ``camera.live`` is allowed; the door's camera rules (the tunnel's
        ``tunnel_cameras``) refuse as they do for live view. Exactly True or False.

        A direct camera (``camera.mantel_*``, cameras_direct.py, 2026-11-02) is decided here exactly as Home
        Assistant's: the rules key on the entity id and its area, and its registry entry carries its area. Nothing
        dispatches on the source here, on purpose: one rule for every camera."""
        if not isinstance(principal, Principal) or not principal.valid or not isinstance(entity_id, str):
            return False
        if not ENTITY_ID.match(entity_id) or not entity_id.startswith("camera."):
            return False
        ctx = self.context()
        if not self.decide(principal.subject, "view", entity_id, ctx=ctx).allowed:
            return False
        live = self.doorbell_policy(principal.subject).decide(principal.subject, "camera.live", entity_id, ctx)
        return live.allowed is True

    def may_see(self, principal: Any, entity_id: str) -> bool:
        """Plain ``view`` of one entity (no camera live-view rules, unlike ``may_view``) for a route that serves something of it (media artwork).
        Exactly True or False."""
        if not isinstance(principal, Principal) or not principal.valid or not isinstance(entity_id, str):
            return False
        if not ENTITY_ID.match(entity_id):
            return False
        return self.decide(principal.subject, "view", entity_id).allowed is True

    def visible(self, principal: Principal | None, entity_id: str) -> bool:
        return principal is None or principal.gate is None or principal.gate.visible(entity_id)
