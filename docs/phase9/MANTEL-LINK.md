# Phase 9: Mantel Link replaces HK Frontend in Home Assistant (decision 28)

**Status (2026-10-20): 9.1–9.10 built and merged to main; Mantel Link 0.1.1 on the house and holding the bridge.
9.12 (nothing left that needs HK Frontend, NO-HK-FRONTEND.md) built on a branch, not merged. The rest of 9.11 waits
for Avery, step by step.**

## The decision

HK Frontend in Home Assistant had quietly become two things: HK's dashboards running *inside* HA, and Mantel's bridge
into HA (linked mode, docs/phase5/LINKED-MODE.md). Avery (2026-10-19):

> "HK Frontend and Mantel should work together with HK Frontend bridging the gap between HA and Mantel."
> "…what we can call Mantel Link to replace HK Frontend completely."
> "Container and Core users should be able to install Mantel Link through HACS to maintain the same functionality."
> "Build it all at once with a solid plan from start to finish."

Nothing in it may be specific to one house.

> **Revised by decision 29 (2026-10-21, docs/phase9/TWO-PRODUCTS.md):** HK Frontend stays a product of its own and
> is not retired; the two run together. Mantel Link is still Mantel's integration. The text below is decision 28 as made.

**Decision 28.** There is **one product**: **Mantel** (the server) plus **Mantel Link**, a Home Assistant integration
that connects HA and Mantel.
- **Mantel Link replaces HK Frontend completely.** HK Frontend gets a final HACS release that points to Mantel, and
  then it is retired. Its `hk_frontend.*` action names live on in Mantel Link, so nobody's automations break.
- **Mantel Link is installed from HACS on every HA install type** (OS, Supervised, Container, Core).
- **Mantel itself runs as:**
  - the HA App, on OS and Supervised;
  - Docker, or the Proxmox LXC, for Container and Core (packaging/compose, packaging/lxc);
  - or Docker anywhere, if an OS user prefers.
- **Setup is "Discovered: Mantel", one click, everywhere:**
  - from the App through the Supervisor;
  - from Docker/LXC through zeroconf, with a pairing code shown in Mantel Settings;
  - by hand as a fallback.

## The end state

| HA install | Mantel runs as | Mantel Link from | Setup |
|---|---|---|---|
| OS / Supervised | The Mantel App | HACS | "Discovered: Mantel" (Supervisor discovery, credential included), confirm once |
| Container / Core | Docker or LXC | HACS | "Discovered: Mantel" (zeroconf), confirm with the pairing code Mantel shows |
| Any | Anything | HACS | By hand: Mantel's address (https) and a pairing code, or a Service credential |

**What Mantel Link does** (the whole of HA's side; no screens of its own):

1. **The link:** one authenticated WebSocket to Mantel. Reconnects; plain `ws://` only to the App on HA's internal
   network.
2. **HA's entities for Mantel:** for every tablet, the four (photo screensaver, black screen, screen in use, sleep
   screen); for the house, Seasonal decorations, the Alarm PIN panel, and Live TV's viewers, now-on sensors and
   channel cameras. They keep the entity ids HK Frontend gave them (the registry migration, below).
3. **The actions:**
   - `mantel.set_black_screen`, `mantel.show_popup`, `mantel.close_popup` and `mantel.notify`;
   - the same actions under **`hk_frontend.*`** as permanent aliases;
   - the music, clean-areas and automation-snooze actions HK Frontend had, under both names too. Mantel runs them:
     its music engine, Clean Areas and the gateway;
   - HK's Python feature engines are not ported.
4. **Mantel's screens in HA's sidebar:**
   - the Webpage dashboards Mantel makes (Show in Home Assistant);
   - **kiosk on them** (HA's header and sidebar per the screen's "Home Assistant Header & Sidebar" setting);
   - a **way back** (messages accepted only from Mantel's own address).
5. **The Companion app:** Mantel's notifications delivered through `notify.mobile_app_*` to the lock screen, with the
   tap or action reported back to Mantel. Each person's phones are picked in Mantel Settings → People.
6. **Setup, diagnostics and repairs:** discovery flows (Supervisor and zeroconf), a manual flow, re-pairing, and
   diagnostics that never show a credential.

**What goes away with HK Frontend:**
- HK's Lovelace dashboards inside HA. A screen in HA is now Mantel's, shown through Mantel Link.
- HK Settings as an HA panel. It lives in Mantel Settings.
- HK's feature engines in HA's Python: music, Live TV transcode, energy, notifications, the sleep engine and the
  tablets watch. Mantel has its own (docs/phase4/MANTEL-FEATURES.md); anything still missing is in the parity list
  below and must be done before a house drops HK Frontend.

## Discovery and pairing

**From the App (OS / Supervised):**
- config.yaml gets `discovery: [mantel]` and `hassio_api: true`.
- At start the App posts a Supervisor discovery `{service: "mantel", config: {url, token}}`:
  - `url` is the App's own internal address (`http://local-mantel:8099`, or `<repo hash>-mantel`);
  - `token` is a `linked`-scope Service credential minted for HA, rotated whenever the App re-announces.
- HA hands the discovery to Mantel Link's `async_step_hassio`. HA's discovery is admin-only.
- HA re-discovers after Mantel Link's entry is removed. The App withdraws the discovery when it is uninstalled.

**From Docker / LXC (Container / Core):**
- Mantel advertises `_mantel._tcp` by zeroconf, with its `https://` address and a non-secret instance id. Mantel
  Link's manifest declares that type.
- The announcement is unauthenticated, so it carries **no credential**. Mantel Link's confirm step asks for the
  **pairing code** shown in Mantel Settings → Connections → Home Assistant:
  - one-time, ten minutes, as Mantel Connect's codes are (connect_pairing.py);
  - the code is exchanged over https for a Service credential.
- The instance id is the config entry's unique id, so a second announcement does not make a second entry.

**By hand:** Settings → Devices & Services → Add → Mantel Link, with Mantel's address and a pairing code, or a Service
credential.

## Moving a house from HK Frontend to Mantel Link (per house, reversible until the last step)

HA keeps an entity's id, history and customisations when its registry entry moves to another integration
(`entity_registry.async_update_entity_platform`; the entity must not be loaded at that moment). Unique ids are kept as
today's strings (`{old entry}_{uid}_{key}` etc.), so nothing on Mantel's side is renamed.

1. **Install Mantel Link** from HACS and confirm the discovery. It starts **dormant**: linked, publishing nothing,
   while HK Frontend's linked mode keeps the house as it is.
2. **Hand over the bridge.** An Owner does this once in Mantel Settings, and it is audited.
   1. Mantel tells HK Frontend over HK's link: "Mantel Link takes the bridge". HK writes `mantel_owners.bridge =
      "mantel_link"`, reloads, and stops mirroring and registering the bridged entities.
   2. Mantel Link migrates each bridged registry entry (`hk_frontend` → `mantel`: same unique id, its config entry,
      a Mantel Link device) and adds the entities. Same entity ids; history continues.
   3. While HK Frontend is loaded, `hk_frontend.*` stays HK's and forwards to Mantel through Mantel Link, so
      `set_black_screen` never has a gap.
3. **Move the rest of the house to Mantel** as the cutover does today (CUTOVER.md, per tablet, then `house`). Each
   tablet's entities move to Mantel Link as it moves.
4. **Remove HK Frontend.** This needs Avery's approval and an HA backup first.
   - Before: the parity list below is all checked for this house, and every tablet and `house` is Mantel's.
   - Uninstall HK Frontend; its leftover registry entries for moved entities are already Mantel Link's.
   - Mantel Link registers `hk_frontend.*` itself as soon as no `hk_frontend` entry is loaded. Scripts and
     automations keep working unchanged.
   - Claude can prepare a diff moving them to `mantel.*`. That is cosmetic and optional.

**Rollback:**
- Up to step 3, in Mantel Settings, "give the bridge back to HK Frontend": Mantel Link migrates the entries back
  (same unique ids) and unloads; HK clears `bridge` and reloads into today's linked mode.
- After step 4, reinstall HK Frontend from its last release and do the same. Its settings are still in Mantel and can
  be exported back (settings_store's HK format).

## HK Frontend's retirement (the public project)

- **Last feature release:** the hand-over hooks (`bridge`), "Linked to Mantel" in its Configure page, and A's
  discovery fill-in, so houses mid-move are covered.
- **Final release:** a repair in HA, "HK Frontend is now Mantel", with a link to the move guide. The README and HACS
  description point to Mantel and Mantel Link. Security fixes only after that; the repository is archived a few
  months later.
- **Users who never ran Mantel:**
  1. install Mantel (the App, or Docker for Container/Core);
  2. install Mantel Link;
  3. Mantel's one-time import of HK's settings brings their screens, tablets, pop-ups and chips across (exists today).

  The move guide walks this.

## Parity: what must exist in Mantel before a house drops HK Frontend

From docs/phase4/FEATURE-PARITY.md, checked per house; anything unchecked keeps HK Frontend installed there.
- Sleep Screen and the tablets' sleep and wake in Mantel. The Loft runs it since 2026-10-19. Prove it on every
  tablet, a real night each.
- Pop-ups (doorbell, alarm) from HA automations through `hk_frontend.show_popup` / `mantel.show_popup`.
- Music: Mantel's MA engine. The `music_*` actions are forwarded.
- Live TV: Mantel's transcode and go2rtc, the viewers sensor, and the channel cameras.
- Energy, Clean Areas, notifications (with the Companion relay), Alarm PIN: in Mantel.
- Automation snooze (`pause_automation` / `resume_automation`): through the gateway.
- Laundry's and the Dishwasher's held Done: Mantel's `sensor.laundry_done` and `sensor.hk_dishwasher` mirrored
  (house-level, `linked_house.OWN_SENSORS`); `mantel.clear_done {kind, machine}` (Mantel's own, no alias) clears one
  through the gateway as the Clear key does.
- The tablets watch (offline / charging alerts, scheduled restart): Mantel's `tablets` piece, and Kiosk Satellite
  direct (phase 8).
- **Every wire to HK Frontend, not just the features** (settings saves, the Alarm PIN page, the house's own
  entities, talk-back, the Energy plan's helper read, the Wall Tablets buttons): the checklist in
  [NO-HK-FRONTEND.md](NO-HK-FRONTEND.md), each row with its test (built 2026-10-20, 9.12 below).

## Build order (one plan, landed in slices, each tested end to end)

| Slice | What | Done when |
|---|---|---|
| 9.1 | Mantel Link skeleton in its own folder of this repo (`hosts/ha/custom_components/mantel/`): manifest (name "Mantel Link", domain `mantel`, `config_flow`, HACS metadata), manual flow (address + Service credential), the link client shared with HK's (`mantel_link.py` has no HA imports), diagnostics; its own pytest suite on the HA test harness | Connects to a local Mantel; HK's and Mantel's linked tests still pass |
| 9.2 | Mirroring and actions: the entities, `mantel.*`, and `hk_frontend.*` while no HK entry is loaded; protocol 2 (`domain` in hello; Mantel accepts both domains: linked_house reads `platform in ("mantel", "hk_frontend")`) | Scratch HA without HK Frontend: a Mantel-owned tablet's four entities live; both action names reach Mantel |
| 9.3 | Hand-over and rollback: HK's `bridge`, the registry migration both ways, Mantel Settings button, audit; an interrupted migration completes or reverts on the next start | Scratch HA with HK linked: hand over and back, entity ids and history unchanged, a waiting Sleep script never fails |
| 9.4 | Pairing codes for Mantel Link (Mantel side, reusing connect_pairing), the manual flow with a code | A code made in Mantel Settings pairs a scratch HA |
| 9.5 | Discovery: the App's Supervisor announcement and its credential (config.yaml `discovery`, `hassio_api`), Mantel's zeroconf `_mantel._tcp`, `async_step_hassio` and `async_step_zeroconf` | Flows tested with HA's discovery test helpers; the App's announcement against a fake Supervisor; zeroconf on the scratch HA with a local Docker Mantel |
| 9.6 | Kiosk on Mantel's HA dashboards + the way back (Mantel's menu → postMessage, accepted only from Mantel's origin) | Scratch HA: a framed screen with HA's chrome hidden per the screen's setting, at phone and desktop widths; other origins ignored |
| 9.7 | Companion notifications relay (Mantel → `notify.mobile_app_*`, actions back), people's phones in Mantel Settings | Scratch HA with a fake mobile_app notify: delivered with actions; a tap reaches Mantel |
| 9.8 | Forwarded `music_*`, `clean_areas`, `pause/resume_automation` under both names | Each reaches Mantel's engine on the scratch HA; commands off → refused in words |
| 9.9 | Packaging and docs: Mantel Link's own public repository for HACS (decision M1), the App and Docker docs, the move guide, LINKED-MODE.md → MANTEL-LINK.md, CUTOVER.md step for the move | A fresh scratch HA set up from the docs alone, both an App-like and a Docker-like path |
| 9.10 | HK Frontend's last feature release (hand-over hooks) and, once the house is moved, its final pointer release | Its tests green; the repair shows in a scratch HA |
| 9.11 | The house: install Mantel Link, discovery, hand-over, the rest of the cutover, then removing HK Frontend (approval for each, a backup before each) | The Loft and then every tablet sleeps and wakes across it; a night each; Avery signs off |
| 9.12 | Nothing left that needs HK Frontend: the house's entities on Mantel Link, Mantel's own Alarm PIN keypad, HK's remaining settings in Mantel, talk-back and the Energy read in Mantel Link | Every row of NO-HK-FRONTEND.md ticked with its test; the scratch HA with HK Frontend removed (`--phase house`) |

**Tests that stay green throughout:**
- HK's `test_linked_*` and Mantel's `test_linked*`;
- the linked e2e (`tests/test_linked_e2e.py`, `tools/e2e/linked_e2e.py`, for both domains while both exist);
- the full validate.sh.

**New:** Mantel Link's suite, and an e2e that installs Mantel Link alone on the scratch HA.

## Decisions (Avery)

- **M1, where Mantel Link is published:** **a public HACS repository** (e.g. `jazzphone/mantel-link`), built from this
  repo the way hk-frontend is published today. Settled (2026-10-19): HACS on every install type.
- **M2, the `hk_frontend.*` names:** kept as permanent aliases in Mantel Link (recommended); a diff to `mantel.*` is
  optional.
- **M3, HK Frontend:** ~~replaced and retired (settled, 2026-10-19)~~. **Replaced by decision 29 (2026-10-21):** HK
  Frontend stays a product; no final release (docs/phase9/TWO-PRODUCTS.md).
- **M4, names:** product "Mantel Link", domain `mantel` (actions read `mantel.set_black_screen`), devices "Mantel",
  model "Wall Tablet". Entity ids unchanged. If Avery prefers the domain `mantel_link`, change it before 9.1; after,
  it is another migration.

- **M5, announcing Mantel from Docker/LXC (settled, 2026-10-19: keep it opt-in, as built):** multicast never leaves Docker's bridge networks, so
  zeroconf needs either a process on the host's network or the host's own avahi. Built: Mantel writes a non-secret
  `announce.json`; the **opt-in** `compose.announce.yaml` runs the announcer (same image, user 10001, no
  capabilities, read-only, only the data volume read-only) on the host network, the one service anywhere that
  `package_check.py` lets do so; or `python -m mantel_server.announce --avahi` prints a service file for the
  host's avahi. Without either, Mantel Link is added by hand (address + pairing code). Avery kept the overlay
  opt-in, with `--avahi` as the alternative.

- **M6, what goes to phones (settled, 2026-10-19: Important only by default, as built):** built as a per-person choice in Mantel Settings → People → Phones:
  **Important only** (the default), every notification, or nothing; a notification for some screens only
  (`dashboards`) never goes to a phone, one naming people (`users`) only to theirs. The only action is Dismiss
  (it takes the banner down on every screen). Avery kept Important only as the default.

## Risks

- **Registry migration needs the entities unloaded.** The hand-over reloads HK first, then migrates; 9.3 tests an
  interrupted move.
- **Two integrations must never publish one unique id.** HK skips its bridge as soon as `bridge` is set, before its
  platforms load; Mantel Link adds nothing until its migration is done.
- **Discovery and credentials.**
  - The Supervisor path carries a credential: HA admin only, rotated on re-announce, revocable in Mantel Settings →
    Service Accounts.
  - The zeroconf path carries none: the pairing code is the proof, one-time and short-lived.
- **Kiosk with the sidebar hidden:** the way back must work on a phone before it ships.
- **Retiring a public project:** existing HACS users need a clear path. The final release's repair and the move guide
  are part of 9.10, not an afterthought.

## Build record (kept as slices land)

### Protocol 2 (built in 9.1)

- **Who is calling.** The HA side says so on the upgrade request: `X-Mantel-Link: domain=mantel; protocol=2;
  features=bridge`. No header (HK Frontend before its last release, e.g. the house's eabb70a) is HK Frontend,
  protocol 1, no features, answered exactly as before (`linked.parse_link_header`). A newer protocol than Mantel's
  is answered with Mantel's newest; the client then says "update Mantel" (`ProtocolMismatch`, config flow
  `mantel_too_old`).
- **hello** (protocol 2) adds `instance`: Mantel's instance id (32 hex, random, made once, kept in `linked_house`
  under `instance`; `LinkedOwners.instance_id`). It is Mantel Link's config entry's unique id: one Mantel, one
  entry. Never a secret.
- **owners** gains `bridge`: `hk_frontend` (default) or `mantel` (Mantel Link). Kept as the `linked_owners` row
  `bridge` (owner `ha` = HK Frontend, `mantel` = Mantel Link): no migration; not a tablet anywhere.
- **report** (client → Mantel, protocol 2 only): `{"hk_frontend": {installed, loaded, linked}}`, sent on connect
  and whenever HK Frontend's entry changes. Mantel keeps it on the client (Mantel Settings shows it; the
  hand-over reads it). A protocol 1 client sending it gets `bad_request`.
- Refusals name the action as the caller knows it (`mantel.x` / `hk_frontend.x`: `CallCtx.domain`).
- **One link client, two integrations.** The client is `hk_core/link/mantel_link.py`, written once and vendored into
  `hk_frontend/hk_core/` and `mantel/hk_core/`; each integration's own `mantel_link.py` only re-exports it (domain,
  protocol, features and extra frame types are arguments; the log names the domain). Mantel Link's
  `test_link_shared.py` fails if its vendored copy or HK Frontend's differs from hk_core's. It gained `probe()`
  (connect once, read hello) for setup forms. The talk-back (`talk.py`, `talk_live.py`) and the Tonight list's
  reading (`page_headers.py`) are shared the same way; each integration keeps its address and its delivery.

### 9.1 Mantel Link skeleton: done

`hosts/ha/custom_components/mantel/`: manifest (name "Mantel Link", domain `mantel`, `config_flow`,
`single_config_entry`, `after_dependencies` hk_frontend / hassio / mobile_app), the manual flow (address +
Service credential, tested with `probe` before saving; the address rules are linked mode's: https anywhere, plain
http only to loopback or the App network by resolution), reconfigure (an empty credential keeps the saved one; a
different Mantel is refused), diagnostics (no credential). Its own suite: `tests/py/` (run with `tests/py/run`;
Mantel's `tests/test_mantel_link.py` runs it inside the full validation, in the published layout (the shared
`hk_core/link/` vendored inside the component), with `MANTEL_ROOT` and a staged HK Frontend). `test_e2e_mantel.py` links it to the real `mantel_server/linked.py`.

### 9.2 Mirroring and actions: done

- `bridge.py`: the listener (the same frames as HK's linked mode), entities (`entity.py`: the same classes, so a
  mirrored entity behaves the same; devices "Mantel", model as Mantel says; the house device named "Mantel"),
  forwarding, and **dormancy**: Mantel Link mirrors only while it holds the bridge, or while this Home Assistant
  has no HK Frontend entry at all (`active_for`). A change of either reloads the entry.
- `services.py`: `mantel.show_popup` / `close_popup` / `notify` (domain actions, HK's schemas; notify answers),
  `mantel.set_black_screen` (entity action on Mantel Link's switches). The **aliases** `hk_frontend.*` are
  registered only for names HK Frontend does not answer right now (checked at start, and whenever HK Frontend's
  entry or services change); HK Frontend registering its own takes the name back. The alias
  `hk_frontend.set_black_screen` targets Mantel Link's switches (unknown targets skipped, as HA skips them). The
  aliases carry descriptions for HA's action editor.
- **A house that never had HK Frontend:** Mantel's unique ids start with its instance id
  (`features.entry_id` falls back to it) and suggested entity ids use `mantel_`, not `hk_frontend_`.
- **Mantel's pages** see Mantel Link's registry entries as platform `hk_frontend` (`registry.frontend_shapes`), so
  HK's Cameras page still leaves Live TV's channels out. (Decision 27's rule forbids the word in HK's build, so
  this is Mantel's side, not `hk-strategy.js`.)
- **Checks:** Mantel Link's suite (16, plus the e2e against the real endpoint); `tests/test_mantel_link_server.py`
  (5); **scratch HA without HK Frontend** (`tools/testha/testha.py up --fresh --no-hk`, which now installs
  Mantel Link beside HK, not set up; `tools/e2e/mantel_link_e2e.py`): **25/25**: added through HA's own flow,
  the Hall tablet's four entities live and Mantel Link's, `mantel.set_black_screen` and
  `hk_frontend.set_black_screen` each reach Mantel with the `confirmed` handshake, `show_popup` under both names
  reaches a Mantel screen, an unknown pop-up is Mantel's validation error named `hk_frontend.show_popup`, the
  Owner hands over the bridge (audited), no credential in diagnostics, no household service called.

### 9.3 Hand-over and rollback: done

**How it works (deviations from the plan above, and why):**
- **The side that takes an entity moves it** (the plan had Mantel Link move entries both ways). Mantel Link moves
  HK Frontend's entries to itself (`bridge.Bridge._place` / `take`), and HK Frontend's release moves Mantel Link's
  back to itself (`hk_frontend/handover.py` `guarded`: every HK platform's adder takes back what Mantel Link holds
  before adding). Each waits until the other has unloaded the entity (`entity_sources`), up to 120 s. Why: both
  integrations hear the same `owners` frame and reload on their own; if Mantel Link moved entries back while HK
  Frontend was already re-adding them, HK Frontend would mint `switch.hall_black_screen_2`. The taker waiting for
  the giver has no such race, needs no journal, and finishes an interrupted move at the next start by itself.
- **Devices.** HA 2026.9 keeps identifiers per config entry ("a device belongs to one integration"), so Mantel Link
  cannot join HK Frontend's device (the plan's idea). It makes its own device per tablet and carries over what the
  person set on HK Frontend's: area, the name they gave it, labels. The entity keeps its room. Back with HK
  Frontend, the entity returns to HK Frontend's own device, which kept its area.
- **HK Frontend must be its new release to hand over.** Mantel refuses the hand-over (`bridge_check`) unless Mantel
  Link is connected, every HK Frontend link says feature `bridge`, and, if Mantel Link reports HK Frontend in its
  Home Assistant, that HK Frontend is linked. Giving back needs HK Frontend linked with `bridge`. On the house
  this makes HK Frontend's last feature release (9.10) a prerequisite of the hand-over (9.11).
- **`hk_frontend.set_black_screen` while HK Frontend is loaded and Mantel Link holds the bridge:** HK Frontend
  registers it as a domain action that runs its own switches as before and sends Mantel Link's to
  `mantel.set_black_screen` (`hk_frontend/switch.py`). Without this, HA's entity action would silently skip a
  switch now Mantel Link's.
- **Removing Mantel Link** while it holds entities hands them back to HK Frontend's entry first
  (`async_remove_entry` → `give_back`), so HA does not delete the house's entity ids with the entry.
- **Mantel Settings → Connections → Home Assistant Link** (`pLink`): what is linked (HK Frontend / Mantel Link,
  protocol, what Mantel Link reported), the bridge (Owner: Hand the Bridge to Mantel Link… / Give the Bridge Back
  to HK Frontend…, confirmed; refusals in words), and who runs each wall tablet (Owner toggles over the existing
  `PUT /api/linked/owners`; everyone else reads). Audited (`linked.bridge`, `linked.owner`).

**Checks:**
- Mantel Link's `test_handover_hk.py` with the real HK Frontend (4): hand over and back with the same registry
  entries (ids), entity ids, unique ids, area and user name carried over, no `_2` anywhere; a sleep script waiting
  on `confirmed` across the move ends well; `hk_frontend.set_black_screen` reaches the tablet through Mantel Link;
  a half-done move completes at the next start, both directions; removing Mantel Link keeps the entity ids.
- HK Frontend's `test_handover.py` (5); HK's linked suites updated for `bridge` in the owners (45 green).
- Mantel: `tests/test_mantel_link_server.py` (6: the header, protocol 2's hello and report, the bridge rules, the
  registry mapping, house entities held by Mantel Link, unique ids without HK Frontend);
  `tests/test_mantel_link_settings.py` (4, the page drawn with the kit's stand-in).
- **Scratch HA with HK Frontend linked** (`tools/e2e/mantel_link_e2e.py --phase handover`): **22/22**: HK mirrors the
  Hall; Mantel Link added stays dormant; a sleep script (HA's own `execute_script`) turns the Hall black through
  `hk_frontend.set_black_screen` and waits; the Owner hands the bridge over; the same four registry entries move
  to Mantel Link, on its own device in the area HK's device had; the page's confirm ends the script's wait;
  `hk_frontend.set_black_screen` still works; HA's history of the switch runs on across the move (`unavailable ->
  off -> on -> unavailable -> on -> off`: the switch is unavailable for a moment while it moves); given back, HK
  Frontend takes the same entries back; Mantel Link dormant again. HK's own `tools/e2e/linked_e2e.py`: 23/23.
- **Browser pane** (a local Mantel against the scratch HA, signed in through the scratch HA's trusted network):
  the Home Assistant Link page at desktop and phone width, the hand-over from its button. Found: the page showed
  the pre-hand-over read until reloaded; it now reads again 4 s after a hand-over.

### 9.4 Pairing codes: done

- **Mantel** (`mantel_server/linked_pairing.py`): an Owner's one-time code (`POST /api/linked/pair`, LAN or a
  trusted HA sidebar; Mantel Connect's code format: 20 characters, about 98 bits, ten minutes, one at a time, five
  wrong proofs burn it), **held in memory only**, traded once at `POST /linked/pair` (public to sessions; the LAN
  door, never a browser; the App's HA Core peer allowed as for `/linked/ws`) for a new Service account
  "Home Assistant - Mantel Link" (scope `linked`). Both sides prove they know the code: Mantel Link's HMAC over
  the code id, a nonce and its name; Mantel's over the nonce, its instance id and the credential's hash, checked
  by Mantel Link before it believes anything, so a look-alike answering a zeroconf announcement can't hand Home
  Assistant a credential. Rate limits as Mantel Connect's. Audited (`linked.pair_start`, `_cancel`, `_ok` with the
  account id, `_failed` with `burned`); never the code or the credential.
- **Deviation:** the plan said "reusing connect_pairing". The code format, the rate-limit windows and the
  burn rule are reused; the storage is not (Connect keeps its pending code's key in SQLite and allows one pending
  Connect code at a time), so Mantel Link's codes live in memory instead and never clash with Connect's.
- **Mantel Link** (`pairing.py`; the setup form): Mantel's address and a pairing code (any case, spaces or
  dashes), or a Service credential. Errors in words: `invalid_code`, `rate_limited`, `not_mantel`,
  `code_or_token`. Plain http only to the checked internal address, as the link.
- **Mantel Settings → Connections → Home Assistant Link → Pair Mantel Link** (Owner): Make a Pairing Code, the code
  shown once with Copy and Withdraw; the page notices when it is spent. Also fixed there: with no HK Frontend in
  Home Assistant the bridge reads "Shown By Mantel Link · Home Assistant has no HK Frontend" (it said HK
  Frontend).
- **Protocol v2, the address bound (2026-10-26, the audit's T2).** Under v1 the proofs named no address, so a
  look-alike at another address that relayed the exchange to the real Mantel saw the credential go by. In v2 the
  request carries `"v": 2` and `"address"`, the address Mantel Link used, normalised the same way on both sides
  (`normalize_address`: `http`/`https` (ws/wss map to them), lower-case host without a final dot, IPv6 in
  brackets, the port always written, nothing else: `https://mantel.example.com:443`). Mantel Link's proof is
  `HMAC(key, "mantel-link-pair-v2|client|code_id|nonce|name|address")`. Mantel accepts the address only when it
  is one of its own (`own_addresses`: `public_url`, the zeroconf announcement's URL, the App's hostname as the
  Supervisor discovery remembered it, `direct_hosts`' `name:port`, and the Host the request arrived on, either
  scheme, when its name is loopback, in `allowed_hosts` (never through `*`), in `direct_hosts` or one of the
  addresses above); otherwise `403 wrong_address`, counted by the rate limits and audited (`linked.pair_failed`
  with the address), the code not spent. Its answer adds `"v": 2, "address"`, and its proof is
  `HMAC(key, "mantel-link-pair-v2|server|code_id|nonce|address|instance|sha256(token)")`; Mantel Link checks the
  version, the address and the proof against the address it used. Mantel still accepts v1 (an older Mantel Link);
  Mantel Link 0.1.6 sends only v2 and maps an older Mantel's `400 malformed` to "Update Mantel first"
  (`mantel_too_old`), and `wrong_address` to its own message. Ship order: Mantel first, then Mantel Link 0.1.6.
- **Checks:** `tests/test_linked_pairing.py` (3), Mantel Link's `test_pairing.py` (2) and an end-to-end pairing
  against the real `linked_pairing.py` (`test_e2e_mantel.py`); the settings page in node (5). **Scratch HA
  without HK Frontend** (`mantel_link_e2e.py --phase alone`): **27/27**, now adding Mantel Link with a code the
  Owner made (spent, the credential made by Mantel). Browser pane: the page, Make a Pairing Code, the code held
  while pending, Withdraw.

### 9.5 Discovery: done

- **From the App** (`mantel_server/supervisor_discovery.py`; `config.yaml` `hassio_api: true` + `discovery:
  [mantel]`, the entrypoint's `--supervisor-url http://supervisor`): at every start Mantel revokes the credential
  it made last time, makes a new `linked` one ("Home Assistant - App discovery"), deletes its previous
  announcement and posts `{service: mantel, config: {url: http://<the App's hostname from /addons/self/info>:8099,
  token, instance}}` with the App's Supervisor credential. Remembers the account id and the discovery's uuid,
  never the credential; audited (`linked.app_discovery`); failure only logs.
- **From Docker/LXC** (`mantel_server/announce.py`): Mantel writes `announce.json` ({instance, https url,
  version}, `--announce-file`, on by default in the container, `MANTEL_ANNOUNCE=0` turns it off); the announcer
  (`python -m mantel_server.announce`) advertises `_mantel._tcp` with TXT `instance`, `url`, `path`, `version`.
  Packaging: `compose.announce.yaml` (opt-in, decision M5 above), `--avahi`, `--check` (its healthcheck),
  `zeroconf` added to Mantel's dependencies (Docker image; the App doesn't need it).
- **Mantel Link** (`config_flow.py`): `async_step_hassio` → one-click `hassio_confirm` (tested with a probe before
  it is saved); an entry set up from the App's announcement follows its new credential and address (the same
  instance id), an entry set up any other way is left alone. `async_step_zeroconf` (manifest `zeroconf:
  ["_mantel._tcp.local."]`) → `zeroconf_confirm` asking only for a pairing code, with Mantel's https address
  shown; a zeroconf entry follows Mantel's new address. Announcements that aren't Mantel's (no https, no
  32-hex instance) are refused. Brand icons (`brand/icon.png`, `icon@2x.png`: the App's fireplace, redrawn at
  256/512).
- **Deviation:** `single_config_entry` is dropped from the manifest. With it, HA aborts every flow, discovery
  included, while an entry exists, so the App's rotated credential could never reach the entry it set up. "One
  Mantel, one entry" is kept by the flow itself (a different instance id: `another_mantel_linked`; by hand while
  linked: `single_instance_allowed`).
- **Checks:** Mantel Link's `test_discovery.py` (8, HA's `HassioServiceInfo` / `ZeroconfServiceInfo`);
  `tests/test_mantel_link_discovery.py` (5: the App's announcement and rotation against a fake Supervisor, the
  file and its avahi form, the entrypoint's flags in both modes, the packaging rules). **Real HA, real
  announcer** (`mantel_link_e2e.py --phase zeroconf`, everything on loopback: the scratch HA does not load HA's
  own zeroconf, which would browse the home network; `testha.py --zeroconf-probe` adds a scratch-only component
  browsing `_mantel._tcp` on 127.0.0.1): **5/5**, one "Discovered: Mantel" flow keyed by the instance id, asking
  for the code, a repeat announcement no second flow. Browser pane: the Discovered card with the icon, the form's
  words. Not done here: the code exchange after a zeroconf discovery on a real HA needs Mantel's real https
  address (covered by the pairing tests and the alone phase); a real Supervisor (covered by the fake; on the
  house in 9.11).

### 9.6 Kiosk on Mantel's HA dashboards, and the way back: done

- **Mantel's screen, framed by HA** (`web/shim/ha-frame.js`, started by `home.js`; never under the App's Ingress
  sidebar, which has HA's own frame protocol, nor opened on its own): tells the page around it the screen's own
  "Home Assistant Header & Sidebar" setting (`{source: 'mantel', type: 'mantel/kiosk', header, sidebar, admins}`,
  HK's `fromBoard` rule), again on a settings change or when Mantel Link's script asks; its menu gains
  **Mantel → Home Assistant** (`mantel-shell.js` hostMenu), which sends `mantel/back`. HK's menu learned a
  generic host row that runs an action (`run`) instead of opening a link: no word of Mantel in HK's build.
- **Mantel Link** (`frontend.py`, `frontend/mantel-link.js`, served at `/mantel_link/` and added to HA's pages):
  believes a message only from one of Mantel's screen origins (Mantel says them in protocol 2's hello,
  `screen_origins`: its https address; none for an Ingress-only App) AND from an iframe on the dashboard shown
  now. It hides HA's header and sidebar the way HK's `hk-kiosk.js` did (one stylesheet per shadow root, applied
  only while its attribute is on, so leaving the screen puts everything back), honours `admins: false`, and
  `mantel/back` goes to `/` (HA's start page) and nowhere else. `mantel/frontend/config` (any signed-in user)
  answers `{origins, version}`.
- **Checks:** Mantel Link's `test_frontend.py` (2: served and added; the config names only Mantel's origins) and
  `test_frontend_js.py` (2, node, a stand-in for HA's page: other origins, frames not on the page and messages
  not Mantel's ignored; header only; admins; leaving; back only to `/`); Mantel's `test_ha_frame.py` (2) and HK's
  `test_menu.js` (a host row's `run`). **Scratch HA + a local Mantel, browser pane:** a Webpage dashboard framing
  the screen, whose setting hides both: desktop (1024 px: header and sidebar `display: none`, the frame
  1024×768) and phone (375 px: header and the pull-out drawer hidden, the screen full-screen); Mantel's menu in
  the frame shows Mantel → Home Assistant, and tapping it lands on HA's Overview with its header back; a forged
  message from HA's own page changes nothing. Finding: the pane draws a cross-origin frame scaled into a corner at
  desktop size (its capture only: the frame's rect and the page laid out at full size, as a direct load shows).

### 9.6b The screen's Home Assistant section, by where the screen is: done (2026-10-19)

Avery: "if there is a Home Assistant hotlink (accessing just through Mantel) or if the dashboard is being accessed
through Home Assistant to show the full Home Assistant Sidebar/tab-nav bar options"; then "it has to detect if it's
inside HA or not, or else the menu items don't do anything... which is the case today!" (a screen's Menu → Home
Assistant Section, `ha_row`, drew HA's Notifications, Show Menu and Profile on Mantel's page, none of which did
anything). His answers: the hotlink opens HA in the same window, a wall tablet gets none; the section still follows
the screen's setting.

- **HK's contract** (`web/client/hk-host-shell.js`): `haNav()` says what the section is: `'own'` (HA's sidebar,
  `sidebarData`; the default, so HK in HA is unchanged), `{link, top}` (one row, *Open Home Assistant*), or null
  (no section); `haNavigate(path)` opens an HA page (default: HK's own navigate); `openHaMenu()` opens HA's sidebar
  when the host can (default false: HK's `openHaSidebar`). `hk-menu.js` (`haList`, `haOpen`, `haKey`) and
  `hk-tabbar.js` use them; both redraw on `hk-ha-nav-changed`. No word of Mantel in HK's build.
- **Mantel** (`web/shim/mantel-shell.js`, `web/shim/ha-frame.js`): in a **Webpage dashboard**, Mantel Link's
  `mantel-link/sidebar` (believed only from `window.parent` at its own origin; only plain keys, titles and icons
  kept) makes the section HA's sidebar; a row sends `mantel/navigate` (a plain path), Notifications
  `mantel/notifications`, Show Menu `mantel/menu`. Until Mantel Link says the sidebar there is no section (see the fix
  below: first built as a top-window link, which HA's sandbox blocks). Under the App's **Ingress** panel the
  sidebar is read from HA's own page around the frame (same origin, `home-assistant` `.hass`; the user's
  `frontend/get_user_data` sidebar), and a row uses HA's own frame protocol (`home-assistant/navigate`,
  `home-assistant/toggle-menu`, to this origin only); no Mantel → Home Assistant row there (HA's sidebar is there).
  **Opened at Mantel's address**: `GET /api/me` now carries `ha_address` (`frame_origins.ha_address`: HA's
  external URL, else internal, else `ha_browser_url`, else Mantel's own HA address when a browser can use it;
  **None for a wall tablet**), and the section is that one row. `web/mdi/icons.json` gained the icons of HA's built-in
  panels it lacked (`format-list-bulleted-type`, `chart-box`, `play-box-multiple`, `clipboard-list`, `puzzle`,
  `view-dashboard`, `tooltip-account`, from HA's own MDI data).
- **Mantel Link 0.1.1** (`frontend/mantel-link.js`, script version 2): answers a screen's `mantel/kiosk` with
  `mantel-link/sidebar` to that frame at its own origin (HA's panels with localized titles, icons, `require_admin`;
  the user's sidebar order and hidden pages; whether HA's sidebar is beside the frame), again on resize;
  `mantel/navigate` only to a plain path whose first part is a panel this user has; `mantel/notifications` opens
  HA's drawer; `mantel/menu` opens HA's sidebar over the page as HK's Show Menu did (drawer made modal, the screen's
  hiding lifted while it is open; closed or the page changed, all as it was). Still never a command.
- **Checks:** Mantel `test_ha_frame.py` (5, node: a dashboard frame with and without Mantel Link, forged
  sidebars, only plain paths; Ingress through HA's page and protocol; opened alone with and without an address),
  `test_frame_origins.py` (+2: `ha_address`'s order, a wall tablet gets none, never the Supervisor's address), the
  `/api/me` shape in `test_auth`, `test_devices`, `test_sessions`, `test_ingress_tablets`; HK `test_menu.js` (+6:
  `haList` by `haNav`, a host's prefs, `haOpen`), `test_hostshell.js` (+5: the defaults); Mantel Link
  `test_frontend_js.py` (+1: the sidebar told to Mantel's frame only, navigate's refusals, notifications, Show Menu
  and its undo). **Scratch HA + a local Mantel, browser pane:** a Webpage dashboard (kiosk on, `ha_row` on) at
  desktop and phone width, side menu and tab bar: HA's whole sidebar listed (admin), Map and Automations open in
  HA with its chrome back, Notifications opens HA's drawer, Show Menu opens HA's sidebar over the screen and a
  page chosen there puts everything back; Mantel at its own address, desktop and phone, side menu and tab bar: one
  *Open Home Assistant* row, which opens the scratch HA. **Not checked in a real HA:** the Ingress panel (the
  scratch HA has no Supervisor); it is covered in node against HA 2026.9's `ha-panel-app` protocol, read from the
  frontend's own code. Mantel's client still refuses the menu's repairs count (`repairs/list_issues`) inside HA, so
  Settings shows no repairs badge there (notifications' count works).

**Fix (2026-10-20), Avery:** "The Open In Home Assistant button in the side menu when looking at a dashboard in
Home Assistant does not work... although the Home Assistant button at the bottom, next to Mantel Settings, does work."
Why: HA frames a Webpage dashboard in a sandbox without top navigation (HA 2026.9's iframe card:
`allow-forms allow-popups allow-pointer-lock allow-same-origin allow-scripts allow-modals allow-downloads`;
`allow-top-navigation-by-user-activation` only with the card's `allow_open_top_navigation`, which a Webpage
dashboard doesn't set), so the frame's `window.open(…, '_top')` did nothing. The house runs Mantel Link 0.1.0, which
never says the sidebar, so the section was that one dead row; the bottom row works because it asks Mantel Link
(`mantel/back`). Now, in a Webpage dashboard, the frame never moves HA's window itself: no Home Assistant section
until Mantel Link (0.1.1 and later) says the sidebar, and the Mantel → Home Assistant row always asks Mantel Link
(`mantel/back`), never the top window. It does not wait for Mantel Link's hello: 0.1.0 says hello only for three
seconds after HA's page loads, and a frame that signs in later never hears it (seen on the scratch HA). The App's
Ingress panel (no sandbox) keeps its fallback. No Mantel Link file changed. Checks: `test_ha_frame.py` (6: before
Mantel Link answers, no section and the bottom row asks Mantel Link; Mantel Link 0.1.0, no section, the bottom row
sends `mantel/back`). **Scratch HA with Mantel Link 0.1.0's script** (the house's, from 792de50), a framed screen with
kiosk on and the Home Assistant Section on, signed in late: the menu shows no Home Assistant section and the
Mantel → Home Assistant row, which lands on HA's Overview with its header and sidebar back.

**Fix (2026-10-20), Show Menu, Mantel Link 0.1.2** (script version 3), Avery: "the Show Menu option sometimes gets
the menu to appear briefly but it goes away quickly." Why: `mantel/menu` forced HA's drawer into its pop-over mode
behind HA's back (HK Frontend's old trick: `type = 'modal'`, `open = true`). In HA 2026.9 that pop-over is a
`wa-drawer` light-dismiss dialog whose open state HA's own `home-assistant-main` doesn't know (its `_drawerOpen` stays
false), so it could close again at once. Now Mantel Link asks HA, as HA's own menu button does: where HA draws its
sidebar as a drawer (`ha-drawer` type `modal`: a narrow window, a sidebar set to always hidden, HA's kiosk mode) it
sends `hass-toggle-menu` `{open: true}` to `home-assistant-main`, lifts the screen's hiding, and puts it back on HA's
`hass-drawer-closed` (or a page change); beside the page (a wide window) the docked sidebar simply comes back as the
person has it, until a page is chosen or Show Menu is used again. Checks: Mantel Link `test_frontend_js.py` (the wide
toggle, HA asked to open its drawer, the hiding back when HA says it closed). **Scratch HA** (127.0.0.1:8125: another
session's scratch HA held 8124) with Mantel Link 0.1.2: desktop, the docked sidebar back and still there 5 s later;
phone, HA's drawer open and still there 5 s later, and closing it by a tap outside puts the screen's hiding back.
**Mantel Link file changed:** reaches the house only by a hand copy (Avery's approval).

### 9.7 Companion-app notifications: done

- **Mantel Link** (`phones.py`): reports the phones this Home Assistant can notify (the Companion app's
  `notify.mobile_app_*` services, named from their mobile_app entries; again whenever one comes or goes); carries
  out Mantel's `phone_notify` only for such a service HA has, with the title, the message and known fields
  (`tag`, `group`, an https or relative `url`/`clickAction`, up to three `MANTEL_*` actions, iOS
  interruption-level up to time-sensitive, Android priority and `ttl: 0`; anything else dropped); sends a
  `MANTEL_*` action from `mobile_app_notification_action` back as `phone_action`.
- **Deviation (the plan implied it, the protocol said never):** `phone_notify` is the one server frame by which
  Mantel asks Home Assistant to do something. It is pinned (`linked.SERVER_TYPES_2`), protocol 2 only, and
  bounded on HA's side as above; `tests` prove a `call_service`-shaped frame still does nothing.
- **Mantel** (`mantel_server/phones.py`, migration `0015_person_phones.sql`): each person's phones and what goes
  there (Owner or Admin, an Admin never an Owner's, audited `phones.set` first); every notification Mantel shows
  (rules, calendars, `notify` forwarded) also goes to the phones of the people it is for, in the background;
  a phone's Dismiss sends `notification_dismiss` to the screens. HK's banners learned that event
  (`hk-notify.js` `dismissId`; generic, HK in HA never sends it). **Migration 0015**: renumber if another branch
  took it before this merges.
- **Mantel Settings → People → a person → Phones:** a switch per phone HA has, a "Gone" row for one HA no longer
  has, and Send (Important Only / Every Notification / Nothing); says when Mantel Link isn't linked or HA has no
  Companion-app phone.
- **Checks:** Mantel Link's `test_phones.py` (3); Mantel's `tests/test_phones.py` (5) and the page in node (2);
  HK's `test_notify.js`. **Scratch HA** (`mantel_link_e2e.py --phase phones`, a stand-in phone
  `notify.mobile_app_e2e_phone` from `testha.py --phone-probe`): **11/11**: reported, picked by the Owner,
  `mantel.notify` reaches a Mantel screen and the phone with Mantel's Dismiss and tag, the phone's Dismiss takes
  the banner down, another app's action does nothing, no household service called. Browser pane: the Phones
  group, a switch saved.

### 9.8 Forwarded music, Clean Areas and automation snooze: done

- **Mantel Link** registers `music_play`, `music_transfer`, `music_stop`, `music_transport`, `music_play_media`,
  `clean_areas`, `pause_automation` and `resume_automation` as `mantel.*` and, while HK Frontend doesn't answer
  them, `hk_frontend.*`, with HK Frontend's schemas (music and Clean Areas answer; `until` goes over the link as
  ISO text). Protocol 2 only (`linked.SERVICES_2`); HK Frontend's protocol 1 still forwards only its four.
- **Mantel** (`mantel_server/linked_actions.py`) runs them with its own engines and **never sends one back to HA's
  `hk_frontend`**, which may now be Mantel Link's own alias (a loop): music only on Mantel's engine (else
  `not_set_up` in words), Clean Areas with hk_core's plan and one vacuum call per robot (a dry run only plans),
  the snooze as `automation.turn_off` now and `turn_on` at `until` (default the next midnight, the house's time;
  resumed early on request; forgotten if someone turns it on; kept in `linked_house` across restarts; a 30 s
  tick). All through the command gateway as `mantel:linked`, audited first, refused in words with commands off.
- **Its grants** (computed, never stored): `control` on the vacuums Clean Areas uses, on `media_player` and the
  music feature, and `control` + `control.sensitive` on `automation` (turning one off or on is sensitive in
  Mantel's RBAC). An Owner's deny naming `mantel:linked` wins (tested).
- **Finding, now done (below):** a page's own `hk_frontend.clean_areas` / `pause_automation` (Mantel's gateway,
  `service_command`) went to HA's `hk_frontend`. With HK Frontend there, that is HK's, as it was; once it was removed
  it reached Mantel Link's alias and came back to `linked_actions` (the right engines, one hop longer, and nothing
  at all with the link down).
- **A page's own Clean Areas and snooze run directly (follow-up, built):** the seam is the gateway, so the web
  modules (`hk-home.js`, `hk-detail.js`, `hk-headers.js`, `hk-settings-features.js`) are unchanged. After the
  gateway's classification, `Gateway._direct` asks `LinkedActions.direct_of(cmd)`; for `hk_frontend.clean_areas` /
  `pause_automation` / `resume_automation` (as a service command or a `call_service` WebSocket message, no target)
  it answers `(service, data, return_response)` and `LinkedActions.run_direct` runs the same engines
  (`clean` / `pause` / `resume`, now taking the hands they call with) **with the page user's Principal**: each
  `vacuum.clean_area` / `vacuum.start` / `automation.turn_off` / `turn_on` goes through the same gateway as that
  person, so their grants decide it and the audit row is theirs (never `mantel:linked`); a refusal is that call's own
  reply (`forbidden` with the target, audited `denied`). The request itself has no row (a plan, or the timer, changes
  nothing); a dry run shows only robots the person may `view`. A person who may control one robot and not another
  gets the rest started and the refused one in `failed`; refused on every robot, the refusal itself. The reply is
  HA's shape (`{"response": ...}` when asked). The midnight turn-on is nobody's button: the tick still acts as
  `mantel:linked`.
- **When it applies: only once Mantel Link holds the bridge (`linked_owners.bridge()` == `mantel`).** Not always:
  while HK Frontend holds it, `hk_frontend.*` is HK's in Home Assistant, with its own Clean Areas settings (a house
  may not have set Clean Areas up in Mantel yet) and its own snooze store, which resumes at midnight with Mantel
  down; a second engine here would split that state, and an automation HK paused would be resumed by Mantel without
  clearing HK's record. Once the bridge is Mantel's the names are only Mantel Link's aliases, so the round trip is
  pure cost, and "not set up" is the same answer in words either way. Commands off needs nothing: there is no
  gateway, the page's command is refused as for any command. **Left for later:** the page's "paused until" display
  reads `hk_frontend/snooze/subscribe`, which Mantel has no read route for (a fixture in dev only), so after HK Frontend
  is gone the card shows no pause; Mantel should serve that feed from `linked_actions._snoozes()`.
- **Checks:** Mantel's `tests/test_linked_actions.py` (6) and `tests/test_linked_actions_direct.py` (9: the bridge
  HK Frontend's still goes to HA; the bridge Mantel's runs here as the person, with no link; their grants and audit;
  refusals in words; commands off; the timer); Mantel Link's `test_more_actions.py` (3). **Scratch HA**
  (`mantel_link_e2e.py --phase actions`, no HK Frontend): **11/11**: commands off: a Clean Areas dry run answers its
  plan through `hk_frontend.clean_areas`, Clean Areas, pause and music refused in words, every attempt audited as
  `mantel:linked`, the robot untouched; commands on (fictional demo devices): `mantel.clean_areas` starts the
  demo robot in the Kitchen through Mantel's gateway, audited allowed and sent.

### 9.9 Packaging and docs: done (prepared locally; nothing published)

- **Mantel Link's public repository** is built by `hosts/ha/custom_components/mantel/tools/publish/publish.py REPO_DIR
  [--commit msg]`: `custom_components/mantel/` (what HACS installs), `tests/`, `docs/`, `README.md`, `LICENSE` (MIT,
  jazzphone), `hacs.json` ("Mantel Link", Home Assistant 2026.9.0), `.github/` (tests and HACS/hassfest validation, as
  HK Frontend's). Every file scanned with HK Frontend's private-data rules; the suite then runs in the built tree
  (34 passed, 1 skipped: the shared-client check needs HK Frontend beside it). **It has no push**: creating
  `jazzphone/mantel-link` and pushing is Avery's step. `tests/test_mantel_link.py` keeps the build clean.
- **Mantel Link's docs** (published with it): README, `docs/Setup.md` (from the App, on the network, by hand),
  `docs/Actions.md`, `docs/Moving-from-HK-Frontend.md` (**the move guide**), `docs/How-It-Works.md` (the link, the
  bridge, what Mantel can make HA do, discovery).
- **Mantel's docs:** LINKED-MODE.md now points to Mantel Link for the bridge; CUTOVER.md gains Step 9 (Mantel Link
  replaces HK Frontend, five sub-steps in the log); `packaging/ha-app/DOCS.md` (Mantel Link, the announcement and what
  `hassio_api` is for); `packaging/compose/README.md` (`compose.announce.yaml`, avahi, and that HA must trust Mantel's
  certificate: Caddy's own CA is refused until trusted where HA runs).
- **Deviation:** `hk_frontend` is no longer in Mantel Link's `after_dependencies` (hassfest knows core integrations
  only); the aliases are checked once HA has started, after HK Frontend has set up, so nothing depended on it.
- **Open, for Avery (not Mantel Link's to decide):** users who never ran Mantel can follow the move guide only once
  Mantel itself is installable outside this house (the App's distribution decision in PLAN.md, "Decisions waiting").
- **Checks:** a **fresh scratch HA set up from the docs** with Mantel Link installed from the **built repository**
  (`mantel_link_e2e.py --phase docs`): **11/11**: App-like (Mantel's real announcer, a stand-in Supervisor handing
  the announcement to HA's hassio discovery: Discovered: Mantel, Add, one click; the next start's new credential
  followed by itself, the old one revoked, no second card) and Docker-like by hand (address + pairing code), every
  action offered under both names. Browser pane: the by-hand form in HA (credential field masked).
  `tools/check_links.py` and `tools/package_check.py` clean.

### 9.10 HK Frontend's last feature release and its final release: done (prepared locally; nothing published)

- **Last feature release, HK Frontend 1.9.0** (manifest bumped; built by HK's own `tools/publish/publish.py` as every
  release): the hand-over hooks landed in 9.3 (`handover.py`, `bridge` in the owners, the platforms' guarded adders,
  `features=("bridge",)` in its hello, the domain-level `set_black_screen` that follows the bridge); Configure's page
  is now **"Linked to Mantel"** and says Mantel Link takes the bridge over; its address **fills itself in** from Mantel
  Link's entry when this HA has one (A's discovery: the App's announcement or zeroconf), else the Mantel App's own
  address as before (`linked_mode.suggested_url(hass)`; a plain address outside this machine or the App network is
  never offered). HK's docs (HK-Settings.md "Linked to Mantel", with the move guide) and the form's errors say
  "Mantel", not "Mantel Server".
- **(Removed by decision 29, 2026-10-21: no final release; 1.10.0 is an ordinary release.)** **Final release, HK Frontend 1.10.0**: `publish.py REPO_DIR --final` builds it from the same tree: `retire.py`'s
  `RETIRED` on (every other build leaves it off), `tools/publish/final/README.md` as the README ("HK Frontend is now
  Mantel": what Mantel and Mantel Link are, the move guide link, security fixes only, to be archived), version
  1.10.0. **The repair**: at setup, `retire.async_raise` creates one Repairs issue, "HK Frontend is now Mantel"
  (warning, not fixable, learn-more link to Mantel Link's `docs/Moving-from-HK-Frontend.md`); everything else keeps
  working until the house moves. The HACS description change is Avery's step on GitHub with the release.
- **Order:** 1.9.0 must reach a house before its hand-over (9.11); 1.10.0 only once the house has moved and Mantel
  Link's repository is public (the repair links into it).
- **Release notes, for Avery** (nothing is published from here):
  - *1.9.0:* "Getting ready for Mantel. Configure → Linked to Mantel (renamed from Linked to Mantel Server) now
    fills Mantel's address in when the Mantel App or Mantel Link is installed, and HK Frontend can hand its wall
    tablets' entities to Mantel Link, HK Frontend's successor, and take them back, keeping every entity id and its
    history. Nothing changes for a house that hasn't linked to Mantel."
  - *1.10.0:* "HK Frontend is now Mantel. This final release adds one repair pointing to the move guide; everything
    else works as before. Security fixes only from here; the repository will be archived."
- **Checks:** HK's `test_retire.py` (no repair in an ordinary release; the final one raises it with the guide; the
  final build), `test_handover.py` (the address fill-in from Mantel Link's entry), the linked tests on both sides;
  Mantel's `tests/test_mantel_link.py::test_hk_frontend_s_final_release_builds` (the whole HK build with `--final`,
  scanned clean). **Scratch HA** with HK's final variant (`TESTHA_HK_FINAL=1 testha.py up --fresh`), in the browser
  pane: Settings → Repairs lists "HK Frontend is now Mantel" and its dialog shows the text and the guide link; HK
  Frontend 1.9.0's Configure → "Linked to Mantel" shows the new wording and the address field.

### 9.12 Nothing left that needs HK Frontend: built on a branch (2026-10-20)

Avery: "We shouldn't be relying on anything from HK Frontend with Mantel." The whole record, the checklist of every
wire with its test, and the house's steps: [NO-HK-FRONTEND.md](NO-HK-FRONTEND.md). In short:
- **The house's own entities** move to Mantel Link with `house` (Mantel learns them read-only while HA still runs
  them; reversible while HK Frontend is there; refused back once it is gone). Mantel Link takes the `hk_frontend.*`
  names the moment HK Frontend's entry is deleted.
- **The Alarm PIN keypad is Mantel's**: one panel per keypad in Mantel's table, HK's unique id kept; HK Settings' Alarm
  PIN page reads and saves only Mantel's table once `house` is Mantel's (8d48e95's way until then).
- **HK's remaining settings are Mantel's**: accessories, favorites, Hidden Accessories, Music, Live TV's quality, Wall
  Tablets' Add/Remove/Wake/Sleep/Fix; the snooze feed.
- **Mantel Link 0.1.2** gains HK Frontend's talk view, live talk, the Energy plan's helper read and the Lights page's
  "Tonight" list (which Mantel's screens never had); Mantel asks it first.
- **Checks:** the full validation; the scratch HA's `--phase house` 45/45 with HK Frontend removed; alone 27/27,
  handover 22/22, actions 11/11, HK's linked e2e 23/23.

### Protocol v3: Mantel by its address, its own certificate pinned (2026-11-02)

The owner, after a DNS view sent Home Assistant to the wrong side of the proxy: "would it be more reliable with just an
IP connection?" Mantel Link may now link to `https://<Mantel's address>:8766`, Mantel Connect's listener, whose
certificate is from Mantel's private CA (connect_pairing.Pki). Its `/linked/pair` and `/linked/ws` are answered there
without a client certificate (connect_pairing.LINK_PATHS), on the LAN door when the socket peer is a home address
(authz.resolve_door), and refuse an Origin as everywhere.

- **Pairing v3** (linked_pairing.py, Mantel Link's pairing.py): over TLS that checks nothing (there is nothing to check
  yet), the v2 exchange with its own label, the address bound, plus: Mantel's answer carries `ca` (its CA certificate),
  covered by the server proof, and `token_sealed` (the credential, AES-GCM under HMAC(code key, "v3|token|" + nonce), the
  address as associated data) instead of the plain token. A relay in the middle can't swap the CA (no code, no proof) or
  read the credential. v3 is answered only on Connect's listener; elsewhere `pin_elsewhere` names the link address.
- **The link** (hk_core/link/mantel_link.py `pinned_tls`): the entry keeps `ca`; the WebSocket trusts that CA alone,
  for the listener's fixed name (`mantel-connect`), Python's strict X.509 checks on. HK Frontend linked to the same
  address uses Mantel Link's CA (linked_mode.pinned_ca).
- **When:** an https address that is an IP, or on port 8766, pairs v3 at once (no publicly-checked handshake bound to
  fail first); any other falls back to v3 on a certificate error. A public name works as before (v2).
- **Checks:** tests/test_linked_pairing.py (v3's proof, sealed credential, pin_elsewhere, the door, a real handshake with
  Pki's certificate), Mantel Link's test_pairing.py (pairing and linking pinned through a TLS stand-in, a swapped CA
  refused), HK Frontend's test_linked_mode.py.
