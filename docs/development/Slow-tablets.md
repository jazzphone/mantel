# Building for slow tablets

What to know before building a card, a page, an animation, a glass surface or a server overlay, so it is right on the
slowest wall tablet the first time. Everything here was measured on real tablets in November 2026 (an Android wall
tablet with a mid-range chip, and a car's browser); each line names where its record is. [Rule 13](Rules.md) is the
part tests enforce; [Motion](Motion.md) is how things move under a finger; this page is the rest, as a checklist.

The short version: **a slow tablet pays for every frame, every state and every layer.** Draw fewer frames, read fewer
states, keep fewer layers, and never make the page wait.

## Before you build

| You are adding | Read |
|---|---|
| a card or a block | "What a card reads", "Anything that moves", "A card beside the screen" |
| something that animates or loops | "Anything that moves" |
| a surface with glass behind it | "Glass" |
| something that goes with a page (a pane, a bar, a ground) | "Every way to a page", "Pages the app draws" |
| a card's look (anything drawn), or a change to the page swipe | "Pages the app draws" |
| a listener on a swipe, a landing or a resize | "A landing is one layout" |
| a server overlay or a cache over the house's states | "The server's side" |
| a setting that trades looks for speed | "A switch of its own" |

## What a card reads

[Rule 13](Rules.md) in one line: a card reads its states when it is told, and never walks the house.

- **A screen keeps only what its cards read.** One room tile that sorted the whole house made a tablet keep 4,602
  entities and take every update of each; fixed, it keeps 288 (`docs/phase29/PLAN.md`, "the day after"). To check a
  screen: `window.__mantelNarrow` in its page is how many states it keeps.
- **A look across the house that is no screen's need** runs in `hkShell.unrecorded(fn)`; one that needs every state asks
  `hkShell.wholeHouse()` first.
- **A walk that has to happen happens once a snapshot.** A snapshot's states and its registry are new objects whenever
  anything in them changes, and never changed in place (mantel-host.js `_publish`; Home Assistant's `hass` the same), so
  what a walk of one found is kept with it (a `WeakMap` on `client.states` or `client.entities`) and is the answer a walk
  would give. The Side Pane's domains, the dishwasher (which, finding none, walked every sensor at every look), the
  calendars, the weather, the strategy's domain index and the action blocks each walked again every time they were
  asked: about a second of a busy screen's start at 4x CPU, and a 640 ms task (2026-12-01, the performance pass). A
  walk inside a card's told phase still reads what it read (hk-grid-math.js `own`). `Object.keys` of the states is
  dearer than it looks: in Mantel they are a Proxy.
- **Read the registry before the states.** A search for a device's battery or progress sensor that read every entity's
  state first and checked its device after was a walk of the house (the People sheet's phone, 88 ms of its opening on the
  Kitchen tablet, 2026-12-05): check `device_id` and the domain on `client.entities`, then read the few states left.
- **The states' Proxy traps `get` and `has`, nothing else.** An `ownKeys` trap (to notice a card listing every id)
  made every `Object.keys` of the states check its whole answer: 106 ms of a start at 4x CPU, ~45 % more blocking at a
  warm start (perf_matrix against the morning's tree, 2026-12-05). The chips list the scenes at every telling.
- **A state come or gone is a change only for who read it** (mantel-host.js `_shapeRev`). Every page change asks for its
  page's states, and the snapshot that brought them told every card on the screen and beside it again, 300-750 ms of a
  tap that opened a page (2026-12-05). A card that read an id, or asked for one it didn't get, is told when it comes or
  goes; a card that looked over the whole house (`Object.keys` of the states, a walk, `hkShell.unrecorded`) is marked
  as one (`walks` on its reads) and looks again whenever which states there are changes.
- **What is worked out from many states is worked out again only for the part whose states changed.** At rest the
  Kitchen tablet hears little but the battery's power sensors, every few seconds (2026-12-05: 94 updates in two minutes,
  nearly all five sensors), and each one had House Status work out every section -- doors, locks, lights, climate --
  for the one line that moved, and the Side Pane sync each second: 1.8 s of every two minutes between them. A piece of
  work that reads many states runs in `hkShell.watched(fn)`, which takes down what it read and says later whether any of
  it has changed (`still()`); House Status keeps each section by its plan item (hk-chip-row.js `hsRead`), the Side Pane
  syncs on a tick or a push only when what it read changed, its half minute turned or a song's grace ran out
  (hk-sidepane.js `due`). In Home Assistant `still()` is never true: the work is done each time, as before.
- **A card drawn again with the same elements changes only what its html says differently** (hk-kit.js
  `draw(card, html, bind, inPlace)`, against a template of the last drawing): put in whole, a kit card made every element
  again, parsed its styles again and was styled from nothing for one reading that moved. What a bind or an element added
  stays unless the html changed it. Only a card whose keys read what they need at the tap asks for it; one whose bind
  keeps what it drew (Live TV's channels, the Timers' wheels) is drawn whole. `house_status_check` (Chromium) has the case.
- **A card made with its states draws once.** Made by the view host with a client, an HkBase card leaves its drawing at
  `setConfig` to the feed that follows (`configureFed`); a container that makes cards through Lovelace's helpers passes
  its client too (`createCardElement(cfg, client)`), and one that is not an HkBase is fed by its container once it is in
  place, as before. Every card of a page or a sheet drew itself bare and then again with its states: ~200 ms of the
  Home sheet's opening.
- **Nothing widens the feed and leaves it wide.** A navigation, an idle return or a sheet that asks for more gives it
  back when it is done.
- **A page's first visit after a load is drawn from what it read before** (`web/shim/page-reads.js`, kept per screen,
  page and the page's config): widening for a page with nothing kept cost the Kitchen tablet a 1.38 MB snapshot and ~320 ms
  at the first tap on every page after every load (2026-12-01). So what a card reads should be the same load after load
  for the same config; a read it did not make before still arrives as a miss, a beat late.
- **A shipped file is asked for under the build's id** (`hkV(url)`), never `no-cache`: a picture asked for again at
  every showing is a network wait on the page.
- **A picture worked on is kept.** Flat's photo look reads back and recolors every pixel of its landscape; with one canvas,
  every swipe between two pages with their own landscapes did it again, about 100 ms of each swipe on the Kitchen tablet.
  The last three are kept (`hk-sky-mount.js` `renderFlatImage`), and so is the picture's average color, which the sky's
  look every 3 s read back from the GPU each time (`meanKept`). A drawing that comes out the same is kept too: the Side
  Pane's camera put its still's address in its markup, so a still refreshed in place made the next look a new drawing.

## Anything that moves

- **A frame costs the same whatever moves.** On the slowest tablet a 20 px dot moved by the compositor cost as much
  processor as a full animation: about 85 ms of CPU for each frame drawn. Moving work to the GPU does not help; only
  fewer frames do. A CSS animation with `steps()` at 30 fps saves nothing either, because the browser makes 60 frames
  while any animation runs. A timer that steps a drawing 4 times a second costs a quarter of one that steps 10.
- **A loop that must run is stepped by a timer, not run by CSS.** A CSS animation, even in `steps()`, has the browser
  draw 60 frames a second. Paused, with its `currentTime` set by a timer, it draws only at the timer's steps: the
  wallpapers' drift (`hk-sky-static.js` `wallStep`) and Flat's seasonal snow (`hk-sky-surprises-more.js` `fxStep`, 20
  a second: on the Kitchen tablet 54 -> 21 frames a second, the snow's own cost about a third, 2026-12-02).
  **The rest of the sky keeps the sky's one clock** (`hk-sky-api.js`, 2026-12-09, Chromium only): every animation in
  a sky at `playbackRate` 0, its time set when its keyframes say it has moved about a pixel, the steps on one shared
  beat (Sky Lab in Chromium: a cloudy day 70 -> 10 frames a second, the holidays 70 -> 16-20; rain and a flight in
  sight run every frame as before). A new animation in a sky needs nothing: the clock finds it, and reads its pace
  from its keyframes.
- **So nothing loops at rest unless it says something.** A spinner, a pulse, a drawing that turns: it runs while the
  thing it shows is happening, and stops when its card is off the screen.
- **Two switches decide whether it may run, and a card obeys both.** *Motion* (Appearance) is the page's own movement:
  `hkSettings.rendering().motion`, and a card's CSS gets it through `hkCards.flatCss` (the `hk-still` attribute holds
  animations, transitions and press scales). *Animations* (Background) is the sky's and a drawing's loop:
  `hkSettings.skyLook().animations`, read as the base card's `stillNow()`. Flat decides neither: `hk-flat` is no blur,
  no filter, no text shadow, and nothing else.
- **A moving layer under full-screen layers makes each of them a layer.** A wallpaper moved by a transform turned the
  grain, the scrim and the page into three full-screen layers (183 MB of tiles against 74), and a car's browser ran out
  of GPU memory and left cards undrawn. Draw the movement into the layer that is already there (a registered custom
  property), not onto a layer of its own.

## Glass

- **A glass surface is `hk-glass`'s**, not a `backdrop-filter` of its own. The shared layer is what Pre-rendered
  replaces with a picture; a blur written by hand stays live on the tablets that chose Pre-rendered because they
  cannot afford it.
- **A transform above a glass layer puts it out of line**, and an out-of-line layer blurs live in Pre-rendered. A Home
  Grid's fit scale did that to every paged block (6 of 7 layers live on a test screen). If a container must be
  transformed at rest, it says so the way the grid does (`__hkFit`) and `hk-glass.js` `lined()` knows it.
  `hkGlass.stats()` in a page says how many layers wear the picture and how many are live.
- **Never `will-change` on a glass layer** (rule 13), and nothing `position: fixed` inside a page.
- **What a layer adds to its anchor goes with the layer.** A scroll listener added for each layer and never removed kept
  every layer a pager's track ever had, and each one's picture, and a picture's fade listener that never fired kept the
  picture before it (2026-12-01, the follow-up's soak): one listener an anchor, dropped with it (`hk-glass.js` `recFor`).

## A landing is one layout

The hitch people feel in a swipe is the task that ends it, not the drag ([Motion](Motion.md), "One layout a landing").

- **A listener that measures answers once a frame** (`requestAnimationFrame`), and reads before it writes. Four modules
  each reading layout between another's writes made one landing 220 ms of script (at 4x CPU).
- **Nothing is written on the root at a landing.** An attribute, a class or a style on `<html>` or `<body>` restyles
  every element (about 60 ms a pass on the slowest tablet). Write it on the nearest element that needs it, and never
  read the root's computed style for a value someone writes inline there. A custom property costs that whether or not
  anything reads it: the Side Pane's band height on `<html>` was 40-45 ms of every landing on Home on the Kitchen tablet
  (2026-12-04); it is `hkSidePane.published()` now, written into the one rule that reads it.
- **A list kept by a key is keyed by what it shows.** The tab bar's key named the page (for an Edit Page row that is the
  same on every page), so every landing built the bar again and read a new tab's box: 30 ms of each landing on the
  Kitchen tablet (2026-12-04).
- **Blocking touches is not free.** `pointer-events: none` on a page was a layout of its own, `inert` 12 ms;
  `hk-pageswipe.js` `untouched()` says when neither is set.
- **Under a finger nothing is mounted, built or measured** (Motion's rule 1), and the hub's updates are held until the
  finger lifts.

## A card beside the screen

The pages either side of the one shown stay attached, off the stage (`data-hk-offstage`, inert), and so does a page two
away once it has been beside it: parked, not fed until it is beside the page again (`hk-pageswipe.js` `stow`,
2026-12-04; put back in the document, every card of the Weather page was attached again, 40-55 ms of a swipe on the
Kitchen tablet). So "connected" is not "on the screen". A card with an effect outside itself when it connects (a pop-up, a sound, a timer, a full-screen
layer) listens for the stage (`hk-swipe-left`, `hk-swipe-landed`) or checks `data-hk-offstage`, as `hk-popup.js` does.
A live camera is one: on the Kitchen tablet the Cameras page beside Music played nine streams nobody saw, a whole core
of its processor (2026-12-01). A live tile asks for its stream when its IntersectionObserver says it is on the screen,
and lets it go a few seconds after it leaves (`hk-view-host.js` `PIC_AWAY_MS`).

**Live video on Android takes turns.** The Kitchen tablet's video decoder service (Rockchip's codec2) crashed when a
decoder was destroyed while another was half made, and a stream closed mid-draw lost the app its GPU under Vulkan. Both
came from a page's nine live tiles starting, or closing, at one moment. `hk-view-host.js` makes and closes live
connections one at a time on Android (LIVE IN TURN: a start's turn ends when its video plays, then 0.3 s); the tablet
draws with OpenGL (Mantel Settings, the tablet, Graphics). A page with many live tiles is checked with fast passes on
and off it, on the tablet (60 passes, no crash, 2026-12-02); nine play in about 7 s instead of 5.

**A card on a page waiting off the screen measures by its observer, not its box**: the Pages screen measured itself at
every draw (`getBoundingClientRect`), and beside Home that laid out the page each minute and each time the house was
looked over, 45 ms of every two minutes at rest on the Kitchen tablet (hk-pages-screen.js `_size`, 2026-12-05). (Skipping
such a page's style and layout altogether -- content-visibility: hidden while it waits -- was tried the same day: opening
a page got 11 % cheaper only because the page's neighbors were laid out after the frames measured; laid out at a quiet
moment so that a swipe finds them ready, the twelve taps came out level and swipes 10 % dearer. Taken out.)

**A page made ready beside another stays made** (hk-view-host.js hold): let go as soon as it was no longer a neighbor,
Climate's two neighbors were built again at every visit to Climate (320 ms of each, the Kitchen tablet, 2026-12-05). It is
kept as a page seen, the least recent, while Home and the last four leave room.

**A card is toned once it is placed.** Flat's ~80 tokens go on a card in one `cssText` (60 cards' tokens by
`setProperty` were 74 ms on the Kitchen tablet, by `cssText` 17), and only once the card is in the document: before
that it doesn't know whether it is inside another card, and every block of a grid took the tokens and gave them back as
it went in.

**What is measured as a page is put back is measured by its observer.** A Home Grid put back (Back to Home) measured
itself in its connectedCallback, laying out the whole page it had just been put into (112 ms); a Weather page put back
asked `document.fonts.ready` again, which works out the whole page's styles (94 ms). Measured once before, the grid
waits for its ResizeObserver's first word, after the frame's own layout; the face in, the hero balances at the next
frame. The tab bar works out its highlight at the frame after `hk-view-ready`, not inside it: a page says it is in
while it is still being built.

## Every way to a page

A page is reached by a swipe, a tab tap, Back, the idle return under the screensaver, and a cross-fade (Motion off, or
Reduce Motion). What goes with a page must be right after each. The Side Pane rode a swipe correctly and was lost on
the other four, and every swipe check passed with the bug in. A check for anything that follows a page has a case for
each way (`tools/headless/side_pane_check.cjs` is the model).

## Pages the app draws

On Mantel for Android the app draws the pages at rest and moves them under the finger itself (phase 41,
`docs/phase41/PLAN.md`): the Kitchen's swipe frames went from 36 ms to 11. It draws only what the page hands it, and
the page decides everything, so a change to the web app stays right on the tablet if it keeps to this:

- **A card is drawn from what the page lays out**: boxes (a fill, a gradient, corners, shadows, borders), text (one
  font, SF Pro, its weight and size), pictures (an `<img>`, a canvas, a CSS background image). What the drawing can't
  read (`hkAppDraw.stats().unread` counts it) is a picture of that element. A fade in a card is waited for and the
  card read when it ends; an endless loop in a card (the weather glyph's twinkle) is drawn still; a video, or an
  endless animation outside the cards, keeps the page shown. A new card needs nothing new in the app.
- **A card that changes says so the usual way** (its DOM changes): the page sends its block again. Nothing a card
  draws is known to the app by name.
- **What changes with no change to the page says so itself.** A canvas painted by script (a camera's frame) calls
  `hkAppDraw.painted(canvas)` after it paints (when `window.hkAppDraw` is there); otherwise the app keeps the picture it
  read, as the Side Pane's camera stayed black after the screensaver (`tests/test_appdraw.py` holds the camera mosaic
  and player to it). A picture still loading, and a block empty when the drawing was made, are read again by the page
  on their own. A navigation goes through `hkShell.navigate` (its `onNavigate` makes a new drawing).
- **Something new that goes with a page swipe** (moves or fades with the page) is refused in `hkPageSwipe.plain()`
  until the app draws it too (`nativehome/NhPager.kt`), with a case in `test_pageswipe.js` "a swipe the tablet app
  draws". Otherwise the app's swipe would leave it behind.
- **The swipe's numbers are the page's** (`hkDrag` speed, lands, spring; `hk-pageswipe.js` START, TURN, FLICK, GIVE).
  The app keeps a copy (`NhPhysics.kt`), and `tests/test_appdraw.py` fingerprints the lines it copies: change them and
  the test says to bring the app's copy along (`PHYSICS_FINGERPRINT`).
- **A page that isn't at rest says why** (`hkAppDraw._.restWhy`): the app shows the page itself then. A card that
  moves by script, with no animation the browser knows of (the radar's history), calls `hkAppDraw.moving(el, on)`
  while it plays and when it stops. Anything shown above the page outside the view, the pane and the bar (on the
  document's body: a notification's banner) is in no drawing, so it needs a reason there too (`hkNotify.up()`) and a
  refusal in `hkPageSwipe.plain()`, and says when it has gone (`hk-note-gone`). The same holds outside the cards: the
  Side Pane's slide after a landing is a tween of its own and says it moves.
- **A write that changes nothing must not look like a change.** A change the drawing can't place in one card (the sky,
  the view host, the bar) is a whole drawing: ~270 ms of the Kitchen tablet's page, and the app shows the page itself
  till it is out. Code on a timer writes a style or a class only when it differs, and never sets a value and then
  another (the Flat sky set its fade one way and back every 3 s: a whole drawing each time, 2026-12-10). The sky's
  watcher lets a write that ends where it began go; the cards' doesn't.
- **A finger the page hands over is let go of entirely** (`hk-pageswipe.js` toApp): the app's cancel reaches the page
  as a `touchcancel` only, so the capture a touch takes on what it touched is released by hand, or the next finger
  goes to the page the landing left. Nothing is handed over between the app's landing and the drawing of the page it
  landed on (`hkAppDraw.claim`).
- **Check it on the tablet's screen**: `tools/headless/app_sky_check.cjs` reads a real page's drawing; on the tablet,
  adb's `am broadcast -a com.jazzphone.mantel.android.PAGES -n com.jazzphone.mantel.android/.AdbControl` says what
  the app is doing, `--ez on false` turns it off for an A/B. Mantel for Android's `tools/native-home/verify.py` takes
  every way to a page with real touches (a swipe each way, a run of flicks, a slow drag back, a tab tap, Back, the
  screensaver and the idle return) and sets the app's drawing beside the page's; `emulator.sh` with `fake_house.py
  --app-pages` runs it on the emulator against the fictional house.

## The server's side

- **Never key a cache or an overlay on how many states there are** (`len(states)`). While Home Assistant starts, that
  number changes with every batch: one overlay's full scan per batch stalled the event loop for minutes, the health
  check failed and every tablet stopped loading. React to a registry load, a settings change, or the ids in the batch.
- **A batch handler reads the batch's ids**, not every state. `tests/test_laundry_done.py` has the guard
  (`test_no_overlay_looks_at_every_state_per_batch_while_home_assistant_starts`).
- **An entity seen for the first time is worked out alone**, never the whole catalog again. The Timeline worked out
  every member each time a batch brought a new sensor (about 300 ms on a house of 6,400 entities, four times a second
  while Home Assistant started: 2026-11-30); its guard is `tests/test_timeline_sources.py`
  (`test_home_assistant_starting_works_out_only_each_batchs_new_entities`).

## A switch of its own

A setting that trades looks for speed is its own switch, not a side effect of a look: Motion is separate from Flat,
and separate from the Background's Animations, by the owner's decision (2026-11-14). The policy is read in one place
(`hkSettings.rendering()`: `flat`, `blur`, `liveSky`, `motion`); a card never works it out from the look's name. Where
two switches touch the same thing, a footer says so (Motion's names the Background's Animations).

## Measuring, and what fooled us

- **On the tablet, with real touches, before and after** (rule 13; [Motion](Motion.md), "On a real tablet"). A script's
  `navigate()` hides what a tap shows.
- **Know which page is showing before a tap, and after.** The tab bar moves when a Side Pane is beside it, so the same
  point is a different tab on a different page; a whole comparison was read wrong that way. Read the page from the
  screen first.
- **Keep the screensaver away** while measuring at idle, and at night mind the curtain: an opaque curtain makes the
  browser skip everything under it, so the numbers are of nothing.
- **A landing is measured as script time in its long animation frame**, at 4x CPU, not as frames per second.
- **A screenshot repaints fresh.** Flicker and a wrong picture mid-swipe show only in real frames (a recording, or
  `media_card_check.py --pixels`).
- **An app with no DevTools can still be timed:** Android's pointer bar and `screenrecord`, read frame by frame.
  Mantel for Android has DevTools by an adb broadcast (`com.jazzphone.mantel.android.DEVTOOLS --ez on true` to its
  `AdbControl`, then `adb forward` to `webview_devtools_remote_<pid>`), and `FILES --ez on false` lets a DevTools
  `Fetch` answer a changed file in place of the app's own copy: a before and after on the tablet with no release. Put
  both back after.
- **A forced layout moved is not a layout saved.** A read that lays the page out early in a frame (a
  `requestAnimationFrame`) shows in the long animation frame as that script's "forced" time; read after the frame's own
  layout instead (a ResizeObserver), the same work shows as the frame's style and layout. On the Kitchen tablet
  (2026-12-05) moving a row's `scrollWidth` read and the tab bar's highlight read took 311 ms of "forced" off a tap to
  Climate and put 291 on the frame's own layout: no gain, and reverted. Judge a change by the frame's whole duration.
- **One number at the edge is noise.** Three runs each, old against new.
- **A tracer changes the landing.** Under Chromium's tracing the swipe's landing came out at 2-3 ms, six times of six;
  without it, 95-160 ms every time (2026-12-04). Find the cost with the page's own long animation frames and by timing
  its layout reads (a wrapped `getBoundingClientRect` and the `offset*` / `client*` / `scroll*` getters, with the
  caller); use a trace for what fed a restyle, not for how long it took.
- **A round longer than the screensaver's wait measures the screensaver.** Its 60 s came inside every ~70 s round, so a
  round's first swipes were the quick ones; switch it off (the tablet's Photo Screensaver switch) while measuring.
- **An idle figure waits for the page to settle.** For a minute or two after a reload or a DevTools session the page
  is still busy: on the Kitchen tablet that read 0.85 of a core where its idle is 0.1 (2026-12-02). Read idle with
  DevTools off, from the kernel's ticks (`/proc/<pid>/task/<tid>/stat`, fields 14 and 15, for the WebView renderer's
  `CrRendererMain`), every 20 s or so over an hour, and set it beside [Performance baseline](Performance-baseline.md)
  before chasing it.

## Where the records are

`docs/phase29/PLAN.md` (the tablet app's sky, the feed, a swipe's layers, the landing's suspects), [Motion](Motion.md)
(swipes, landings, glass under a moving page), [Performance baseline](Performance-baseline.md) (a screen at rest).
