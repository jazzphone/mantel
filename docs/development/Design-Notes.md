# Design notes

The folders `docs/phase1/` to `docs/phase10/`, `docs/proof1/`, `docs/proof2/` and `docs/MEASUREMENTS.md` are the
project's design notes and build records, kept for history. Each was written when its piece was built: what was
decided and why, what was built, how it was checked, and what was left. Later notes can supersede earlier ones;
where that happened, the older note says so at the top.

Read them as background, not as user documentation. They describe the state of things on the day they were
written, they may refer to "the house" (the author's own test home) and to its owner as "Avery", and some name
branches, dates and build numbers that no longer mean anything outside the project. For how Mantel works today,
start with [Architecture](Architecture.md); for running it, [Operations](../OPERATIONS.md).

## Proofs and measurements (before Phase 1)

| Note | Covers |
|---|---|
| [MEASUREMENTS.md](../MEASUREMENTS.md) | Phase 0: the state hub's traffic, upstream from Home Assistant against downstream to a filtered client. |
| [proof1/APPROACH.md](../proof1/APPROACH.md) | Proof 1: how HK built its Home page inside Lovelace, and the plan to draw it without Lovelace. |
| [proof1/RESULTS.md](../proof1/RESULTS.md) | Proof 1: HK's Home page drawn by Mantel with HK's unmodified cards, and the numbers. |
| [proof2/RESULTS.md](../proof2/RESULTS.md) | Proof 2: dry-run permissions and audit, an allowed and a denied command recorded before any reply. |

## Phase 1: the frontend talks only to HKClient

| Note | Covers |
|---|---|
| [phase1/RESULTS.md](../phase1/RESULTS.md) | Slice 1: the source boundary and the first card on the shared client. |
| [phase1/STATE-CLIENT.md](../phase1/STATE-CLIENT.md) | Slice 2: shared card state and update lifecycle; Mantel serving the current frontend assets. |
| [phase1/SUBSCRIPTIONS.md](../phase1/SUBSCRIPTIONS.md) | Slice 3: the client's subscription port and settings discovery. |
| [phase1/MUSIC-ART.md](../phase1/MUSIC-ART.md) | Slice 4: artwork reconnect handling and the music feeds through the client. |
| [phase1/DETAIL-SAVER.md](../phase1/DETAIL-SAVER.md) | Slice 5: the detail sheets and the screensaver read through HKClient. |
| [phase1/ACTIONS.md](../phase1/ACTIONS.md) | Slice 6: one action port for every service call and write message. |
| [phase1/CONNECTIONS.md](../phase1/CONNECTIONS.md) | Slice 7: raw connections (forecasts, cameras, talk-back) moved onto the subscription port. |
| [phase1/HOST-SHELL.md](../phase1/HOST-SHELL.md) | Slice 8: Home Assistant's page hooks behind one host-shell adapter (`hkShell`), with its API. |
| [phase1/CARDS.md](../phase1/CARDS.md) | Slice 9: every card family reads the client instead of Home Assistant's object. |
| [phase1/STRATEGY.md](../phase1/STRATEGY.md) | Slice 10: the dashboard strategy reads a client from its entry. |
| [phase1/SETTINGS-PANEL.md](../phase1/SETTINGS-PANEL.md) | Slice 11: the HK Settings panel reads a client and saves through the action port. |
| [phase1/TESTHA.md](../phase1/TESTHA.md) | Checkpoint: the HACS build inside a real, scratch Home Assistant, and the boot-order race it found. |

## Phase 2: HK draws without Lovelace

| Note | Covers |
|---|---|
| [phase2/ROADMAP.md](../phase2/ROADMAP.md) | The Phase 2 plan: HK's own shell, so it no longer needs Lovelace to draw. |
| [phase2/ELEMENTS.md](../phase2/ELEMENTS.md) | P2.2: cards draw with HK's own elements (`hk-icon`, `hk-plate`) instead of HA's. |
| [phase2/VIEW-HOST.md](../phase2/VIEW-HOST.md) | P2.3: HK's own view host: views by address, the card factory, routing. |
| [phase2/SETTINGS-FORMS.md](../phase2/SETTINGS-FORMS.md) | P2.4: the HK Settings panel draws with HK's own controls. |
| [phase2/SHEETS.md](../phase2/SHEETS.md) | P2.5: HK's own sheets and dialogs, replacing HA's more-info dialog. |
| [phase2/HA-PANEL.md](../phase2/HA-PANEL.md) | P2.6: HK as its own Home Assistant panel (opt-in). |

## Phase 3: Mantel Server's core

| Note | Covers |
|---|---|
| [phase3/ROADMAP.md](../phase3/ROADMAP.md) | The Phase 3 plan: database, accounts, roles, gateway, connectors, settings, packaging. |
| [phase3/ACCOUNTS.md](../phase3/ACCOUNTS.md) | P3.1: the SQLite layer, accounts (passwords, TOTP, passkeys), sessions, wall-tablet devices, the first-Owner bootstrap. |
| [phase3/RBAC.md](../phase3/RBAC.md) | P3.2: roles, grants and read filtering. Its step-up rules were later removed (see GATEWAY.md). |
| [phase3/GATEWAY.md](../phase3/GATEWAY.md) | P3.3: the command gateway, its audit, and the server wiring; its first section is today's rule. |
| [phase3/CONNECTORS.md](../phase3/CONNECTORS.md) | P3.4: Music Assistant, camera signaling and the read proxies, with RBAC applied. |
| [phase3/SETTINGS.md](../phase3/SETTINGS.md) | P3.5: HK's settings in Mantel's database, with versions, history and the import from HA. |
| [phase3/PACKAGING.md](../phase3/PACKAGING.md) | P3.6: one image, three ways to run it (Docker, LXC, HA App), and the static checks. |
| [phase3/PINS-AUDIT.md](../phase3/PINS-AUDIT.md) | Tablet PINs (since superseded), the audit API and retention, the trusted proxy, page settings saves. |
| [phase3/LOGIN-PAGE.md](../phase3/LOGIN-PAGE.md) | Mantel's own sign-in page (`/login`). |
| [phase3/ADMIN-PAGE.md](../phase3/ADMIN-PAGE.md) | The admin page (`/admin`): people, tablets, roles, credentials and the audit. |
| [phase3/BACKUP-FILES.md](../phase3/BACKUP-FILES.md) | Encrypted backups with a tested restore, and the "Your files" upload. |
| [phase3/HA-APP.md](../phase3/HA-APP.md) | Mantel as a Home Assistant App: Ingress identity, the path prefix, the Supervisor connection. |
| [phase3/CONNECT.md](../phase3/CONNECT.md) | Mantel Connect: putting a Mantel that runs outside Home Assistant into HA's sidebar. |
| [phase3/HA-SIDEBAR-SCREENS.md](../phase3/HA-SIDEBAR-SCREENS.md) | Mantel's screens added to Home Assistant's sidebar as dashboards. |

## Phase 4: features in Mantel

| Note | Covers |
|---|---|
| [phase4/MANTEL-FEATURES.md](../phase4/MANTEL-FEATURES.md) | Mantel's House adapter and the feature host: `hk_core` features running in Mantel Server. |
| [phase4/FEATURE-PARITY.md](../phase4/FEATURE-PARITY.md) | HK's feature pages on Mantel: Live TV, Energy, Power and Clean Areas. |
| [phase4/PHOTOS.md](../phase4/PHOTOS.md) | Mantel Photos: the screensavers' own photo library. |
| [phase4/VIRTUAL-PAIRS.md](../phase4/VIRTUAL-PAIRS.md) | Virtual Pairs: two Music Assistant speakers as one room, grouped at play time, beside Music Assistant's own groups. |

## Phase 5: linked mode

| Note | Covers |
|---|---|
| [phase5/LINKED-MODE.md](../phase5/LINKED-MODE.md) | HK Frontend "Linked to Mantel Server": keeping HK's actions and entities in Home Assistant (protocol 1; the bridge has since moved to Mantel Link). |

## Phase 8: wall tablets and settings

| Note | Covers |
|---|---|
| [phase8/KIOSK.md](../phase8/KIOSK.md) | Wall-tablet kiosk apps (Kiosk Satellite, Fully Kiosk) talking to Mantel directly. |
| [phase8/SETTINGS.md](../phase8/SETTINGS.md) | One Mantel Settings page for HK Settings and Mantel's own settings. |

## Phase 9: Mantel Link

| Note | Covers |
|---|---|
| [phase9/MANTEL-LINK.md](../phase9/MANTEL-LINK.md) | Mantel Link replaces HK Frontend in Home Assistant: design, protocol 2, the hand-over and its checks. |
| [phase9/NO-HK-FRONTEND.md](../phase9/NO-HK-FRONTEND.md) | Everything Mantel still needed from HK Frontend, and what replaced each one. |

## Phase 10: the Apple apps

| Note | Covers |
|---|---|
| [phase10/APPLE-APPS.md](../phase10/APPLE-APPS.md) | Mantel for iPhone, iPad and the Mac: the plan and the slices built. |
| [phase10/NATIVE-FEEL.md](../phase10/NATIVE-FEEL.md) | What makes the iPhone app feel native rather than a website, and the order to build it. |

## The screensaver's plan and its switch

Moved from the top of `web/hk/modules/hk-saver.js`.

WHAT IT IS
A generated wall tablet's screen (Screens -> the screen -> Behavior ->
Photo Screensaver, with a Tablet User) gets `hk_screensaver:` in its
dashboard config (hk-strategy.js hkSaver()); a YAML dashboard can write the
same block, or get it from its screen's HK settings (fromSettings below).
After the screen has been left alone for `starts_after` seconds -- or the
moment its switch turns on -- the house's photos cross-fade
full screen, with the clock, the weather, what is playing and the running
timers over them (the same HK cards the header and the pages use). A touch
takes it away again, and does not press whatever was under the finger.


WHAT IT COSTS. Nothing while the dashboard is in use: no element, no timer
but one idle timeout, no listener work beyond noting the time. While the
photos show, only the 3 s cross-fade animates, once per photo; the sky and
every card behind the photos hold still (hk-sky `hidden`, hk-base
`hk-asleep`), which on a wall tablet's WebView is what lets the page stop
drawing frames between photos.

Written for HK Frontend from its own plan (hk_house/docs/PLAN-HK-SCREENSAVER.md)
and from how the tablets behave; it replaces WallPanel (HACS), which a
screen can still choose instead (screensaver_engine).

THE SWITCH (input_boolean.wallpanel_screensaver_<room>, the name kept from
the WallPanel days so no automation changes) is two-way, exactly as the
house's tablet scripts and want sensor expect:
  * the screensaver starting by itself turns it ON; a touch turns it OFF --
    the only way a tablet gets back to photos while it is awake;
  * the house turning it on (the sleep script, under Fully's dark) starts
    the screensaver; turning it off (wake, the doorbell) stops it.
Only the tablet's own user ever runs this, so only the tablet writes it: a
desk opening the same dashboard never gets a screensaver and never touches
the switch.

## Upright wall tablets (2026-11-28)

A 1080 x 1920 tablet held tall draws the same pages as a landscape one, so most of them ended two thirds of the way down. What
changed, and where each piece lives:

- **A page as tall as an iPad's takes the iPad's page layouts**: `data-hk-tall` on the root (hk-menu-drawer.js `publishLeft`:
  taller than 1.15 x its width, a page 1,024 to 1,400 px wide) turns on a block in `hk-responsive.css` that gives the cameras and
  Live TV two across, the Weather page its radar over its days over its tiles, and the Energy and Power pages a card a row. It is
  not the band's `data-hk-band`: the pill stays the wall tablet's 196 px, which fills 1,080 px; the iPad's 170 would leave a
  hand's width over. An iPad or a 720 px tablet held tall is already in the band.
- **The Music page puts what plays in a band across the foot** (`.mu[up]`, hk-music.js `_layout`): two columns on a screen taller
  than wide become Browse above and the player below, where a hand reaches.
- **The screensaver's slides end above the band and beside a pane**: every slide layer (`.en`, `.wx`, `.hkhol`, and now `.tm`)
  has its room set in `hk-saver-css.js` for a pane at either side and for the band. The music slide's stack is centered between
  the corner and the foot, and a band under it is no pane beside it (`pdown`, not `band`, which is the forecast's strip).
- **A drawn face is never wider than its room** (`min(72cqh, 88cqw)`): in a portrait room 72 % of the height is wider than the room.

What is left: the Clock design on its own, with no layout, was not judged. In the twin Flip and Nixie Tubes run over the sides of
a landscape screen too, and Words and Poster stand small, so it is not the upright shape alone. With a layout (the owner's) every
face is sized by the layout's Size, and Flip fits.

## Upright screens: controls at the bottom (2026-11-29)

On the 1080 x 1920 tablet the owner found a page's controls at the top, out of reach. From his approved mockup: **read at the
top, touch at the bottom**. Titles, status chips and charts stay where they are; what you tap moves over the tab bar. Only on a
screen held upright -- `hkCards.upright()` (hk-base.js): wider than a phone and taller than 1.15 x its width, the Calendar's and
the Music page's test. Phones and sideways screens keep their pages.

- **Back is in the tab bar** (hk-tabbar.js `backbtn`): a round button at the bar's left end, as Rooms is at its right, its room
  counted on every page so the tabs fit the same everywhere; on Home it is gone and the bar centered (2026-11-29, the owner). The way back is shared with the page's chevron
  (hk-layout-small.js `goBack`, `backPath`: a page with depth of its own still gets first refusal), and the chevron stands
  down while the bar holds Back (`hkTabBar.backShown`).
- **Music**: Browse fills the page with its search and Plays on at its foot (hk-library.js `foot`), and the player's plate runs
  down round them, one box (the owner: "built into the bottom of the player"), in the room Browse keeps for it (`--hk-lib-gap`,
  `--mu-bar`, measured by `_upFit` whenever the player or the search row changes size). Nothing up next (a station, one song, nothing playing): the cover large beside the controls. Songs up
  next ([q], `_upQueue`, the Queue panel's `hk_music/queue`): the cover small, the controls under it and Up Next beside them,
  a tap playing that song (`hk_music/queue_play`). HK Settings -> Music -> Player -> Compact (`look.music_player`, every screen) keeps one
  row instead.
- **Nothing playing shows what played last**, on the Music page in every layout as in the Side Pane's Now Playing: one record,
  `hkMusic.keepLast` / `lastPlayed` (hk-base-music.js, under the Side Pane's old storage key), its Play resuming the song
  where it played unless other rooms were picked for what plays next.
- **A bar or box at the foot is a card docked in its page** (hk-layout.js `footDock`): the page's last card, `position:
  sticky` a gutter above the tab bar -- part of its page, so it swipes, fades and scrolls with it, nothing fixed -- padded
  down to the foot on a page shorter than the window, and counted where it stands for the page's end (`dockPlace`).
- **Energy**: the Now / Today / This Week / This Month tabs are a second `hk-energy-period-card` (`part: 'bar'`), the page's
  last, docked; the first keeps the period's title at the top and draws no tabs.
- **Security**: the keypad's box is the page's last card (`dock: 'foot'`; the top one, `dock: 'top'`, draws nothing upright),
  taller for a wall -- 84 px keys, the code over them, Home / Away / Disarm stacked beside them -- and the house and its
  activity take the whole row (`--hk-sec-over`, hk-responsive.css). Nothing under the locks: the cameras, doors and windows
  first put there upright (the owner: "Doors & Windows and Cameras Row") went unseen behind the docked keypad, and were
  taken out the same day (the owner: "we could probably get rid of the doors and windows and cameras sections").

## Renamed entities (2026-12-12)

When an entity id changed in Home Assistant, Mantel's settings kept the old one: a room's tile order, a door
excluded from notifications, an Energy room. Mantel now follows a rename the way HK Frontend's `rename.py`
already did, and an assistant can do the same for renames Mantel missed.

- **The decision is hk_core's** (`hk_core/settings/renames.py`, pure): given old -> new pairs (in the order they
  happened, chains and swaps composed into one map, never across domains) it rewrites one settings document. It
  changes every string equal to an old id and every key that is one. A list keeps one copy, in the first one's
  place. A key whose new id already has settings is a **conflict**, left as it was, unless both hold the same
  settings, in which case the old key goes. **Free-form card configurations are never rewritten**, as in HK
  Frontend: a pop-up's `cards`, a custom page's `view`, a custom chip's `card`, a screen's `kiosk_options` /
  `wallpanel_options`, the radar's options. Each one that names an old id (as a whole string or inside a template)
  is reported for a person to edit.
- **Mantel's side** (`settings_store/renames.py`) runs it over the documents the settings feed refreshes: house
  settings, accessories, pop-ups, custom pages and chips, Music, Mantel's feature settings, every screen, tablet
  and person. Each changed document is checked as a restore is, and the feature settings by their own checks,
  then all of them are written in one transaction, a new version each, with its history. Documents owned by a
  feature's own host (Intercom, Apple TV alerts, cameras, frames, screen moves) are only reported.
- **Following HA** (`ha/ha_client.py`): an `entity_registry_updated` event with `old_entity_id` is a rename. The
  renames of a burst are collected, and once the registries are reloaded they are followed in one write, by
  "Home Assistant", with what was left logged. A rename made while Mantel was not connected is not seen; the tool
  below is for that.
- **The save and the tool**: `mantel/settings/rename {renames: {old: new}}` is a settings save (Owner only: it
  can change Mantel's feature settings), and the `settings_rename` MCP tool plans and applies it. Its answer also
  lists what is left for a person and the conflicts.
