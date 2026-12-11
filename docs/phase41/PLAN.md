# Phase 41: Pages drawn by the tablet app (plan, 2026-12-10)

> **Removed, 2026-12-11.** The owner, after trying fast swipes on the Kitchen tablet with every fix below: "it is still
> hitching when it swipes ... as you swipe from page to page, elements and text on the page seems to change and it
> looks really bad." The app's drawing is a second rendering of the page (Android's text and shapes, not Chromium's),
> and every swipe changes between the two: at the start, at the landing and when the page is shown again. However close
> the copy, each change shows, so the approach was taken out rather than tuned further: the page's side in one commit
> back to how it was before `5084aebc` (this file and `House-releases.md` kept as the record), and the app's
> (`nativehome/`, `docs/PAGES.md`, `tools/native-home/`) the same in jazzphone/mantel-android. What it found that
> still holds: the swipe's frames are the page's own work on the slowest tablet (see the table below), not the GPU's.
> Phase 29's sky drawn by the app is unaffected.

## Why

Swiping between pages on a wall tablet runs at about 30 frames a second on the slowest tablet in the house, with
long frames at every landing ([Building for slow tablets](../development/Slow-tablets.md): about 85 ms of CPU a
frame). A prototype on the Kitchen tablet (Mantel for Android, branch `native-home`, 2026-12-10) had the app draw the
page it was given and move it under the finger itself:

| Kitchen tablet, 12 swipes Home ⇄ Pages, two rounds | The page draws it | The app draws it |
|---|---|---|
| Swipe frames, median | 36 ms | 11 ms |
| Swipe frames over 33 ms (of 120) | 68-72 | 1-3 |
| The page's process (WebView renderer), swipes | 0.40 cores | 0.43 |
| The page's process at rest | 0.12-0.13 | 0.12-0.13 |
| The app's process at rest | 0.08-0.09 | 0.07 |

Phase 26's decision 1 ("a native renderer? No: a native shell around the web app") stood against a third copy of
every card and sheet. This is not that: the web app still builds, lays out and decides every card, and the app draws
only what the page hands it, as boxes, text and pictures. **The owner, 2026-12-10:** "since it seems like the prototype
has made a huge difference, we should go ahead and proceed to full deployment/full implementation."

## What it is

**The page hands the app a drawing, and the swipes it can draw. Everything else, every decision included, is the page's.**

- **The drawing** (`web/hk/modules/hk-appdraw.js`, the page's): the page shown and the pages either side of it, as the
  page laid them out, read into a list of boxes (fills, gradients, corners, shadows, borders), lines of text and
  pictures, cut into blocks (one per card) and the bar fixed over them (the tab bar). A card that changes sends its
  block again; a text that changes and moves nothing sends only that text; a landing reads only the cards that are new.
  With each page: how far a swipe to it goes (`span`), why the app may not swipe there (`ok`, from
  `hkPageSwipe.plain`), the tab bar's shift as it comes (`bar`: the Side Pane coming or going), and its own ground
  (`bg`: Flat's picture of it). With the whole: the tab highlight and where it goes toward each page (`hl`), the swipe's
  numbers (`physics`). The protocol is versioned (`v`), and nothing about a card is known to the app: a new card needs
  nothing new in the app.
- **The state** the page sends whenever it changes: at rest or why not (`hkPageSwipe.blocked()` -- a sheet, a pop-up,
  the menu, the screensaver, the curtain -- live glass, a running sky the app doesn't draw, an animation, a video, a
  scroll still going, a drawing not yet of this page), and why the app may not swipe each way. A reason that sends no
  word when it ends is asked again, less often each time (1, 2, 4, 8 s).
- **What the app shows**: the page itself while a finger is down that the app doesn't hold and whenever the page is not
  at rest; its own drawing only when the page says it is at rest on what was drawn, 400 ms after the last finger.
- **A swipe is handed over, never taken** (`claim`). Every touch goes to the page. Where `hk-pageswipe.js` would begin
  its own swipe (`begin`, after every rule of its own -- what keeps its own sideways swipe, the edges, a sheet, a grid's
  views), it asks `hkAppDraw.claim`; the app takes the finger from there, cancels it on the page, and moves its layers
  on the page's own physics (`hkDrag` speed, untwitch, lands, spring; START, TURN, FLICK, GIVE). Landed, it tells the
  page (`hkAppDraw.app('landed', dir, path)`), which goes there without moving (`hkPageSwipe.jump`), or as a tab tap
  would when the page beside it is another (a run of flicks), and draws anew. A finger on the app's settle is caught
  as the page catches its own (a settle on its way to a page has landed there; a flick on the way it was going goes on).
- **What goes with a swipe** is drawn by the app only where it draws it as the page does: the tab highlight (from this
  page's tab toward the next's), the bar's shift, and each page's Flat ground faded into the next's (the page's
  `swipeCover`). Anything else that goes with a page swipe (a per-page sky that differs, a page's own ground not Flat's,
  a pane that fades, Motion off) makes `plain()` refuse, and the page swipes itself, as before.
- **The app** (`jazzphone/mantel-android`, `nativehome/`): `NativeHome` (the modes WEB, APP, SWIPE, LANDING and the
  finger), `NhPager` (a hardware layer per block, drawn ahead while hidden; the pages side by side and what goes with
  them), `NhPhysics` (the page's let-go, a copy held to it), `NhDraw` (the items), `NhModel` (what the page sends). The
  page under the app's drawing is made see-through, never hidden, so Chromium keeps it live.
- **The font** is the house's own SF Pro (Apple's: never in a repository or the APK), fetched by the app from
  `/hk/fonts/SF-Pro.ttf` with the page's sign-in; Mantel unpacks an uploaded `SF-Pro.woff2` into its cache for it
  (`UserFiles.sf_pro_truetype`, as the TV card's). Without SF Pro the app draws nothing.
- **The switch**: Wall Tablets → the tablet → **Pages Drawn by the App** (`app_pages`, `hk_core` tablet_rules.py), on
  by default for Mantel for Android (`PAGES_APPS`); the page loads `hk-appdraw.js` only where the shell has a painter
  (`hkShell.pagePainter()`: Mantel for Android with `mantelNative.pages`). adb's `PAGES --ez on false` turns it off on
  one tablet until the app starts again (an A/B).

## Every way to a page

| Way | Who draws the move | Then |
|---|---|---|
| A swipe | the app, when the page hands it over; else the page | the page goes there (`jump`); the app shows its drawing once the page is at rest there |
| A tab tap, Back, the idle return | the page (shown at the touch, or by the screensaver) | the app draws again once the page is quiet |
| A cross-fade (Motion off) | the page (`plain` refuses 'calm') | the same |

## Keeping the page and the app in step

The app's copy is held to the page's by checks, so neither drifts without a failing test:

- **The physics**: `tests/test_appdraw.py` fingerprints the lines of `hk-drag.js` and `hk-pageswipe.js` the app copies
  (`PHYSICS_FINGERPRINT`). Changing them fails the test until `NhPhysics.kt` follows: work its golden values out again
  from the new `hk-drag.js` (node) into `NhPhysicsTest.kt`, and write the new fingerprint in both.
- **A new companion of the page swipe** (something else that moves or fades with a page) is refused in `plain()` until
  the app draws it too; `test_pageswipe.js` "a swipe the tablet app draws" has a case per companion.
- **What the page sends** is versioned (`VERSION`, `hello.v`); `NhModelTest.kt` reads a drawing as the page writes it.
- **The browser check** `app_sky_check` (Flat screen, "PAGES DRAWN BY THE APP") reads a real page's drawing, a claim,
  a landing and a landing on a page that isn't beside it.

## The build, in steps

1. **The page's side**: `hk-appdraw.js`, the claim in `hk-pageswipe.js` (`plain`, `toApp`, `jump`, `pages`), the
   companions' numbers (`hkSidePane.swipeOf`, `hkTabBar.tabRect`, `hkSky.groundPicture`), the setting.
2. **The app's side**: the prototype made whole, with JVM tests.
3. **On the Kitchen tablet**: every way to a page, taps, holds and scrolls, the curtain, the screensaver, a sheet, a
   pop-up; the A/B again; a soak for memory.
4. **The rules** in `CLAUDE.md`, [Rules](../development/Rules.md) and [Building for slow tablets](../development/Slow-tablets.md).
5. **The house**: Mantel (a hotfix, then the next release) and the app (published, test tablet first).
6. **iOS**: measured, and built there only if a swipe there misses frames.

## Build log

- **2026-12-10, the page's side.** `hk-appdraw.js`; the claim in `hk-pageswipe.js`; `jump()` saves the page's own
  style before it settles (the page it left kept its transform otherwise). The early design (the app takes a swipe at
  its own threshold) was dropped for the claim: the page's every rule about what keeps its swipe stays the page's.
  Bright Glass pages refuse (`background`: each has its own sky variant); on Flat, each page's accent tints the same
  photo, so each page's ground is sent as a picture and faded as the page fades it (`flatShows`, `groundPicture` in
  `hk-sky-mount.js`). `app_sky_check` found every string `waitForFunction` silently failing under the page's CSP
  (`script-src 'self'`): its waits are functions now (`timer_slide_check.cjs` still has string ones).
- **2026-12-10, the app's side.** NativeHome as above; the left neighbor was drawn on the right (`N.off` is signed: the
  page sent `d * off`), found writing the app. A scrolling page is not at rest (a fling went on after the finger, and
  the app would have shown a drawing from before it). The landing names the page the app drew (a second flick landed
  before the page had drawn anew went one page too far otherwise). SF Pro: the house has only the WOFF2, so Mantel
  serves a TrueType unpacked from it.
- **2026-12-10, checks and the house.** A full run on the commit: 96 of 99, the three not this change's or fixed --
  `app_sky_check` at 390x844 began its swipe on Home's middle, a row with its own sideways swipe on a phone (it now
  starts where the page would begin its own); `now_playing_page_check` WebKit's corner ink (the known 1-2 px flake:
  six runs alternating with the commit before, all passing); `test_check_private` over 60 s on the SMB checkout
  (1 s from local disk). On the house as hotfix `0.1.172-main.7f0d98c1a`; the app (0.1.29, 1062) on the Kitchen
  tablet fetched SF Pro from it at once.
- **2026-12-10, the screensaver.** On the Kitchen, under the screensaver the background changed every ~3 s and each
  change drew the whole screen for the app: ~270 ms of page work each, 40 KB a second sent, for a drawing nobody could
  see. Now nothing is drawn while the saver or the Sleep Screen covers the page (`held`); the drawing is made once
  when it lifts, and the page says `drawing` till it is out, so the app never shows the one before. `hk-asleep` tells
  the page too. `app_sky_check` has the case. Hotfix `0.1.172-main.01ba73ff0`.
- **2026-12-10, fingers after a landing.** On the emulator (the fictional house, `tools/fake_house.py --app-pages`,
  Mantel for Android's `tools/native-home/emulator.sh`) the first swipe after every landing went nowhere: the page
  called it "off the page". The app's cancel of a claimed finger reaches the page as a `touchcancel` only, never a
  `pointercancel`, so the capture the touch took on what it touched stayed; the next finger, the same pointer to the
  browser, went to that element, on the page the landing had left. The page now releases it when it hands a finger
  over (`test_pageswipe.js` has the case). Then, quick flicks: the page's word came after the finger had lifted (24
  claims of 55 on the emulator), and the app let those go as the page would have; and a run of flicks, the second
  caught on the app's landing toward a page it had no drawing of yet, goes back to the page from its down. No claim
  between a landing and the drawing of the page landed on (`app_sky_check`). Emulator: 30 of 30 mixed flicks moved,
  10 of 10 pairs of quick flicks went two pages, `verify.py` all passing. Hotfix `0.1.172-main.29550bdbc`, app 0.1.30.
- **2026-12-10, a sky that changed nothing.** On the Kitchen tablet, lit, the page drew the whole screen for the app
  every ~3 s (`why: sky`): the Flat sky's mount runs every few seconds and set its fade to one value and back. Each
  drawing is ~270 ms of the page and puts the page itself on screen till it is out. The mount now writes the fade once,
  when it changes, and the page's drawing lets a sky write that ends where it began go. Its sky watcher also follows
  the sky element there now (one made after the drawing started was never watched).
- **2026-12-11, what the page shows that the drawing missed.** On the Kitchen tablet, night after night of `verify.py`:
  - a block made after the drawing (a card that came late) is not in the app's drawing, so it comes in a whole one
    (`1affa3e9`);
  - a card in a long animation (a timer's progress) is read where it is: `settling` waits only for an animation that
    ends within 1.2 s (`9dedc152`; the washer card was never read again, and cost ~16 ms a second);
  - only the screen's own Side Pane (`mode="dash"`) is drawn: the screensaver's copy, still there in its fade, stayed
    as a ghost under the band (`1c13b1e5`);
  - a scaled text's own font size (`os`) goes with it, for the font's optical size: Chrome sets `opsz` from the
    computed size before the transform, and the app's date came out wider than the page's and was clipped
    (`de2fd076`; the app's `NhText.opsz`, HarfBuzz widths matched);
  - a drawing without its page (made as the page loaded) is never at rest (`25fca14c`), and is made again, slower each
    time, till it has its page (`9e488e9b`: on the emulator's Weather after a reload it said `drawing` for good);
  - a picture that loads after its block was read, and a block empty when drawn (the clock's face, made in a shadow
    root after the walk as the screensaver lifts), are read again (`2ec9ff80`);
  - a canvas painted by script says so: `hkAppDraw.painted(el)`, called by the camera mosaic and the camera player
    after each paint (`b9598b2d`). The Side Pane's camera was black in the app after the screensaver: Chrome drops a
    hidden page's canvases and the mosaic paints the frame back on `contextrestored`, no change to the page;
  - a navigation the page's swipe does not land (from Weather, off the swipe's order, back to Home) makes a drawing:
    `hkShell.onNavigate`, and a flush on another page than the drawing's is whole (`5bfc4d41`).
  Each has its `app_sky_check` case, each case seen to fail without its fix. All on the house as hotfixes, the last
  `0.1.172-main.5bfc4d41a`.
- **2026-12-11, the app.** A swipe goes by the page's latest word (the state's `swipe`), not the drawing's `ok`, which
  was stale after a late claim (a rubber band); a drawing is shown only with its page in it (0.1.33). Its text's
  optical size from `os` (0.1.32). 0.1.34 (1069), the same code, published to the house; on the Kitchen tablet.
- **2026-12-11, verify and the house's night.** The house's Sleep Screen, with nobody in the kitchen, dims and blackens
  the screen soon after the last touch, and at night a touch does not lift it: `verify.py` touches before each shot,
  redoes a section the screen went dark in, checks its shots are of a lit screen and that the app's shot is the app's
  drawing, and leaves out what changes by itself (the page shot twice) and live pictures (a camera's canvas or video).
  It touches and flicks only at a place the page says nothing is pressed (the fictional house's Home has a link to
  Weather in its top band). Results: the Kitchen 0.1.33, every way to a page passing in 9 of 15 runs, the others
  the Sleep Screen's dark; the drawing 2.6% of pixels clearly different without the camera (text edges). The
  emulator 0.1.34: every way passing, 1.17%.
- **2026-12-11, the Kitchen in daylight.** With the screen lit and the Sleep Screen only watching (`decided_by:
  shadow` for the morning), `verify.py` and the app's drawing set beside the page's (`PAGES --ez on false`) found:
  - the radar's street map empty: its tiles are another site's, and a picture read without asking that site taints
    the canvas; it is loaded again asking (`crossOrigin`), and sent (`f5253f24`);
  - the radar's history plays a frame a second by script, no animation the browser knows of: `hkAppDraw.moving(el,
    on)` says so, and the card is read when it stops (`f5253f24`);
  - a fade inside a card was never waited for: `document.getAnimations()` leaves out a shadow root's, so they are
    asked too (`f5253f24`). That made the weather glyph's endless twinkle keep Home and Weather from rest: every swipe
    began and ended with the page and the app changing places. A card's endless loop is drawn still again, as it was
    before; a fade is waited for (`67623185`);
  - **no card had ever been read again alone**: the flush copied its Sets with `[].slice.call`, always empty for a
    Set, so a card's change waited for the next whole drawing. After the screensaver the app's Home had half its
    cards in their loading state and the timer's countdown stood still. `Array.from` (`80e6a629`); the app counted
    166 block updates in the first minutes after, 0 before. A card read alone is put in its page's coordinates (one
    on the page beside came a page's width off);
  - the tab bar's lit icon was the page before's: each tab's icon is a block, and a class on its tab changes only the
    color it inherits. A class change, and a fade's end, mark the blocks inside changed (`80e6a629`);
  - a card's 1 px dividers (the calendar's, the door rows') were missing and the washer card's screen-reader "1 of 2"
    was drawn: at 0.95 a 1 px box is 0.95 px, and the walk drew and clipped only from 1 px. Any box the browser paints
    is drawn, any overflow box clips, a CSS `clip` is read (`0764a871`);
  - a calendar reminder's banner was under the app's drawing: it is on the document's body, in no drawing. While one
    is up the page is shown (`notice`) and swipes by itself (`hkNotify.up()`, `hk-note-gone`).
  The drawing beside the page after these: 2.9% of pixels clearly different without the camera (a countdown that
  moved between the two shots, text edges).
- **2026-12-11, fast swipes on the Kitchen** (the owner: "sometimes the page swipes and no content appears on the new
  page, or the swipe stops half way through"). Screen recordings of a run of 14 flicks, each frame matched to the page
  it shows (`screenrecord`, the app's log, the page's messages):
  - after a landing the app held its drawing of the page beside till the page's drawing of where it landed was out
    (~1.2 s, a landing's whole drawing ~740 ms): the Pages screen laid out for beside, Weather's cards blank and
    filling. The page now says when it is there and painted (`landed`, two frames on), and is shown from then
    (`2e563249`; app 0.1.35);
  - a run of flicks handed back to the page before it had gone where the app landed showed the page it had left: a
    flash back, a swipe begun from the wrong page, stopped part-way. The app's drawing stays up till the page is there
    (or 500 ms) (app 0.1.35);
  - a flick handed over toward a page the page's older state refused (the Pages screen settling: 'ground') was pulled
    back as a swipe toward no page. The way a finger is handed over is the latest word (app 0.1.35);
  - **every swipe the app moved stopped 138 px short**, held, and jumped when the page took over: the page parks its
    neighbors further out than their places (`park`: 48 px and a tenth of the window), and the drawing read them from
    their places. Each is read from where it is, the Side Pane beside from its place (`56fa04c1`);
  - with blocks now kept across a landing, the Pages tiles came back without glyphs: pictures both sides let go while
    a page was in no drawing were never sent again. A block is kept only with its pictures (`1487e21a`);
  - Home's band under Pages and Weather: the Side Pane slides away after a landing by script, and a drawing made then
    had it mid-way. The slide says it moves (`hkAppDraw.moving`), and no finger is handed over while the drawing is
    known to be stale as a whole (`1487e21a`);
  - text a pixel above or below the page's: Chrome's baseline is the font's ascent rounded in the page's own layout
    pixels (1.5 a CSS pixel on the Kitchen), then scaled with its card. The page measures each font's baseline once
    and sends each line's (`by`); the app draws it on a whole pixel (`ef4f9428`; app 0.1.35). Text regions that were
    off by a pixel now match; what is left is the two rasterizers' anti-aliasing.
  After: 8 of 8 flicks drawn by the app and landed, no frame held on a wrong or empty page, no jump, frames every
  20 ms (the recording's own) with a few at 40-70 ms. `verify.py`: every way to a page passes but the idle return,
  where `hkSaver.stop()` left the screensaver running (a real touch ends it and the app draws again within 2 s).
- **iOS.** The same build is not worth porting before a measurement: in headless WebKit at an iPad's size a Flat look
  swipes at 60 fps with no late frames and a live sky at 48.8; the house's wall tablets are Android, and there is no
  swipe measured on an Apple device yet. The owner's iPad, with a real finger, decides it.
