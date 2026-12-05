# Performance baseline

How fast and how heavy each screen is, measured on the house's real tablets before the performance work begins, so
every later change can be judged against numbers instead of a feeling.

## What is measured

Every screen's page (the dashboard, and Mantel Settings) reports a few numbers to Mantel over its own socket, with the
page-health frames that were already sent (`web/shim/page-health.js`, `hosts/server/mantel_server/pages/page_health.py`).
Nothing is asked of the person using it.

| Column | What it is | When it is taken |
|---|---|---|
| Device | Platform (an iPad reports itself as a Mac; touch points tell them apart), device memory where the browser says (Chrome and Android do, Safari does not), CPU cores, screen size and pixel ratio | once, when the page loads |
| Download | Bytes the page had fetched by its first screen: the document and every file, by `transferSize`, or the encoded size when the file came out of the cache | once, at the first draw |
| Files | How many requests that was | once, at the first draw |
| First draw | Milliseconds from the start of the navigation to the first screen on the glass | once, at the first draw |
| FPS | Frames a second over 5 seconds of `requestAnimationFrame`, taken only while the page is visible, nobody has touched it for 5 seconds and the screensaver or black screen is not up | about 20 seconds after load, then hourly |
| Memory | The page's JS heap in MB, where the browser reports it (Chrome only) | every minute; read the newest |

Mantel keeps the last 24 hours of these in memory per screen, and each wall tablet's latest device, FPS, download and
first draw in the `tablet_health` table (migration 0026), so a restart does not lose them. They show in Mantel
Settings, About, Performance, for Owners and Admins. The same page shows the server's side: how long the minute policy
tick takes (last and longest over 24 hours), the hub's fan-out time, and the size of the settings history
(`settings_history`: versions and bytes).

## How to take it

1. Release the version that carries the measuring to the house, and let each tablet load once.
2. Leave the tablets alone for an hour, so each has taken at least one quiet FPS sample.
3. Open Mantel Settings, About, Performance, and copy one row per wall tablet into the table below. Note the date and
   the Mantel version above it.
4. Repeat after each performance change, in a new table beneath, with the change named.

Download and first draw depend on the cache. For a cold start, clear the tablet's cache (or restart its browser) before
the reload you read them from, and say which you took.

## Baseline

The tablets never reloaded onto 0.1.86 by themselves (each reloads at a quiet moment, and none came in the hours between
the two releases), so there is no "before" from the house itself. The before and after below are the fictional house
in the headless check (a cold Home, gzipped as the images ship it), then the house's own tablets after 0.1.87.

| Home, cold, fictional house | 0.1.86 | 0.1.87 |
|---|---|---|
| Files | 111 | 103 |
| Bytes over the wire | 3.13 MB | 2.16 MB |
| JavaScript over the wire | 1.58 MB | 0.62 MB |
| JavaScript unpacked | 4.89 MB | 1.87 MB |
| Second load: files asked for again | 97 | 12 (pictures only) |

## After 0.1.87, the house (2026-10-29)

From the App's log, each tablet's first load of the new build, right after the release (11:52, before the files were in
its cache). Device, FPS and memory are on About, Performance; the log does not carry them.

| Tablet | Download | Files | First draw |
|---|---|---|---|
| Kitchen | 1.35 MB | 77 | 2486 ms |
| Living Room | 1.37 MB | 83 | 2147 ms |
| Loft | 0.48 MB | 52 | 2920 ms |
| Master Bedroom | 0.43 MB | 51 | 2194 ms |
| Master Bathroom | 1.37 MB | 83 | 2073 ms |

Download counts a file out of the cache by its encoded size, so a warm load still shows bytes.

Server, 12:50 the same day: minute tick 18.65 ms, longest 271.65 ms in the first hour (the tablets reloading); settings
history 133 versions, 1.1 MB.

**Decisions (Phase 7):** the minute tick is well under the 50 ms the plan set, so it was not rewritten; the settings
history is 1.1 MB, so it is not trimmed (Restore and Layout History keep every version). Look again if the tick's
usual time passes 50 ms or the history passes about 50 MB.

## After the Timeline (phase 19, 2026-11-03)

The House Timeline listens to every hub batch (`Hub.taps`) and writes in the background. Measured on the synthetic
5,000-entity house (`tests/test_timeline_perf.py -s`: 300 recorded entities, 500 changes a second for 60 seconds, a
batch every 50 ms, a flush every 2 seconds or at 50 rows), on this Mac:

| What | p50 | p95 | Max | Budget |
|---|---|---|---|---|
| The tap, per hub batch | 0.006 ms | 0.019 ms | 0.087 ms | p95 under 0.2 ms |
| A flush (one transaction) | | 0.76 ms | 1.59 ms | p95 under 15 ms |

The queue never held more than 49 rows and dropped none; 1,111 rows were written. The hub's fan-out is unchanged (the
tap runs after the sessions' own work and costs a set intersection). About → Performance shows the same numbers live
(the `timeline` block: tap and write p95, rows, queued, dropped, pictures). The house's own run is added here after the
first day on it.

**Decision:** within budget; nothing to change. Look again if the tap's p95 passes 1 ms or a flush's passes 50 ms.

## The performance pass (2026-12-01)

A matched before and after (`tools/headless/perf_matrix.py`, [Building and testing](Building-and-Testing.md)): `main` at
4fabea89 against the pass, each built as the image builds it and served over the same fictional house, three runs each,
taken in turn. Chromium at 1280 x 800, 1.5x, the CPU slowed 4x; WebKit at 1180 x 820, 2x, not slowed. "Typical" is Starter A
on a Home Grid; "busy" is Starter C with a Side Pane of eight sections, Pre-rendered Bright Glass, cameras and music, over
3,000 entities no screen shows. Medians; a cold start is a fresh browser profile, a warm one the same profile again.

| Scenario | Browser | Cache | Measure | Before | After |
|---|---|---|---|---|---|
| Busy, start | Chromium 4x | cold | first draw (Home's `rendered`) | 998 ms | 514 ms |
| | | | longest task / total blocking | 666 / 1,934 ms | 254 / 682 ms |
| | | | first tap (next tab) to its page ready | 451 ms | 359 ms |
| Busy, start | Chromium 4x | warm | first draw | 733 ms | 361 ms |
| | | | longest task / total blocking | 531 / 1,391 ms | 155 / 309 ms |
| Typical, start | Chromium 4x | cold | first draw | 884 ms | 498 ms |
| | | | longest task / total blocking | 619 / 1,392 ms | 243 / 825 ms |
| Typical, start | Chromium 4x | warm | first draw; longest task | 727; 521 ms | 346; 142 ms |
| Busy / typical, start | WebKit | cold | first draw | 298 / 271 ms | 215 / 200 ms |
| Busy / typical, start | WebKit | warm | first draw | 221 / 205 ms | 154 / 152 ms |
| Busy, warm start | Chromium | warm | requests that went to the network | 31 | 12 |
| Busy, at rest (10 s) | Chromium 4x | | main thread / script | 657 / 105 ms | 497 / 50 ms |
| Busy, swipes (10 gestures) | Chromium 4x | | longest frame per gesture, median / worst | 117 / 202 ms | 85 / 134 ms |
| | | | blocking over the ten | 874 ms | 364 ms |
| Busy, tab taps (14) | Chromium 4x | | blocking over the fourteen; worst frame gap | 510; 168 ms | 343; 127 ms |
| Typical, tab taps (14) | Chromium 4x | | blocking over the fourteen | 354 ms | 231 ms |
| Busy, Home Assistant bursts | Chromium 4x | | longest task | 122 ms | 79 ms |
| Busy, steady updates | Chromium 4x | | longest task; a state's change to drawn, p95 / p99 | 113; 67 / 129 ms | 88; 54 / 70 ms |
| Busy, at rest (60 s) | Chromium 4x | | main thread / script / layout | 3,636 / 739 / 186 ms | 2,938 / 334 / 68 ms |
| Busy, soak (15 cycles) | Chromium 4x | | Blink nodes / listeners kept, after a collection | +16,928 / +2,337 | +3,018 / +615 |
| | | | the same over cycles 5-15 | +8,878 / +1,214 | +149 / +92 |
| | | | JS heap at the end | 22.0 MB | 18.8 MB |

The table's first rows are the three commits up to 00f03b91 against `main`; the soak's are the pass's last commit. A soak
cycle is every tab, a swipe there and back, steady updates, and every few cycles a frozen and resumed page, a dropped
socket and the screensaver; the heap and node counts are read after a forced collection. The freshness percentiles are 160
changes each, sent at jittered times: sent on a fixed 500 ms beat they locked to the Side Pane's once-a-second check, and the
candidate, which starts sooner, looked slower at the tail for it.

Frames drawn at rest did not change (70-78 a second on both screens: the sky's drifting clouds, the Background's Animations,
which this pass leaves as they are). Bytes did not change (the fixture's camera stills are most of them). Every page of both
screens is pixel-identical before and after in both engines, at a fixed time, but for a camera's "seconds ago" label.

**What was slow, and what changed**

- **Walks of the whole house, again at every ask.** The Side Pane's sections asked for a domain's ids a dozen times a draw
  and its fit drew several times; the dishwasher, finding none (most houses), walked every sensor with two regular
  expressions each at every look, because its memo kept only a found one; the calendars once an event, the weather, the
  strategy's domain index outside a build, and the action blocks twice a look. About 1.1 s of the busy start's script at 4x.
  Each answer is now kept with the snapshot it walked ([Slow tablets](Slow-tablets.md), "What a card reads").
- **The Side Pane drew itself again every 15 s and at each half minute** (all its sections and their fit, about 130 ms at
  4x) when only the time had moved. It now keeps its drawing when every drawing the last fit tried comes out the same again,
  with the same sections, size, states and fonts.
- **Pages that were left, kept for good.** A sideways row wired its mouse drag's document listeners as it was built (before
  it is in the page, and again after its page had gone); the sky's re-aim timer looked every 15 s for a sky never connected,
  holding it; `hkCards.artJson` kept every caller's callback. Each held a whole page: about 1,100 nodes a soak cycle. The
  session now levels off once the views kept beside the page are made.
- **Shipped files asked for bare**: the sky's textures and the icon tables revalidated at every load, the icons two round
  trips in a row. They are asked for under the build's id now (`hkV`), and kept.

**Left for later, in order:** a tablet's first touch makes the timer ring's AudioContext inside its `pointerdown` (about
125 ms at 4x: the sound must be unlocked inside a gesture on WebKit; a change is the owner's call); a landing's one layout
and the glass's style reads per plate (`hk-glass.js` `collect`); the sky's drift drawing frames at rest (by design, its own
switch). The house's tablets were not measured with the pass: the Kitchen tablet's app has no DevTools, so its check is by hand.

## The follow-up (2026-12-01, evening)

What the pass left, in its order, and the first numbers from a real tablet: the Kitchen tablet (an Apolosign RK3576,
Android 16, Mantel for Android 0.1.19, its screen 900 x 1600 CSS px at Scale 80 %, Flat dark, a Side Pane band with a
camera and the calendar) on the house's own screen. The app has DevTools by an adb broadcast ([Slow tablets](Slow-tablets.md),
"Measuring"), so the before and after on the tablet are main's build and the follow-up's, the changed files answered
through DevTools in place of the app's own copies, taken in turn, the page at `?hk_saver=off`.

**The house as it ran (hotfix 0.1.171-main.4e7a86e89), on the tablet**

| Measure | Cold (cache cleared) | Warm |
|---|---|---|
| First draw (Home's `rendered`), median of 3 | 1,856 ms | 1,875 ms |
| Longest task / total blocking to 5 s after it | 395 / 1,091 ms | 407 / 963 ms |
| First tab tap (Weather) to its page ready | 844 ms | 874 ms |

- **The first tap's cost is the feed, not the sound.** The ring's AudioContext was 21 ms of a 61 ms `pointerdown`; the
  frame after it, 320 ms, was the hub applying a 1.38 MB snapshot of the whole house: a page seen for the first time
  widens the feed so its reads can be recorded (narrowing, `home.js`), and so does every page's first visit after a load.
- **Swipes** (10 Home <-> Pages flicks, 5 slow drags, real `adb input` touches, `screenrecord` alongside): the longest
  frame per flick 166 ms median, 306 worst, a third of the frames missed; drags 185 / 254 ms. Each is the landing's task
  (`hk-pageswipe.js` `end`, 106-277 ms) and the next page's preparation (`go`, ~100-170 ms); the video shows the same
  133 ms (flicks) and 166 ms (drags) stall at the landing.
- **At rest, Home with the Side Pane, 5 minutes:** frames drawn all the time (59 a second: the December snow, the
  Background's Animations), the app's process a core and the renderer half of one; and a 90-110 ms frame every 15 s:
  the pane's 15 s look found a new drawing whenever its camera's still had been refreshed (below).
- **The Cameras page beside Music** played its nine live streams while off the stage: the app at 212 % of a core against
  106 %, the renderer 93 % against 73 %. Once, leaving it, the app was killed by the GPU (`VK_ERROR_DEVICE_LOST` on the
  render thread; Android started it again in a second); the log has one more GPU loss on 2026-11-29.

**What changed** (each measured on the tablet, main's files against the follow-up's)

- **A live camera streams only on the screen** (`hk-view-host.js`): on Music, 9 streams -> 0, the app 212 % -> 101 % of
  a core, the renderer 96 % -> 36 %.
- **The Side Pane keeps its drawing across a still's refresh**, and a fit lays each draw out once: 75 s at rest, 14 fits
  (751 ms) -> 1 fit (29 ms) and 6 kept drawings (73 ms).
- **Flat keeps its last three treated pictures** (`hk-sky-mount.js`): the per-swipe recolor (827 ms over 8 swipes) gone;
  the main thread over the same 8 swipes 10.9 s -> 7.5 s.
- **The timer ring's sound, per engine** (the owner's choice): in the app the context is made when a ring starts; Chromium
  elsewhere in an idle moment after the first touch; WebKit inside the touch, as before. The first touch's `pointerdown`
  27 ms -> 4-10 ms on the tablet.
- **The soak's leftovers** (heap snapshots at cycles 5 and 15, strong retainers only): hk-glass's layers each left a
  scroll listener on their anchor, holding every layer and picture the anchor ever had; a picture's fade listener that
  never fired held the picture before it; `freePic` started a new chain of looks a second apart for each ask (35 timers
  pending at cycle 5, 80 at 15); `ST.LIVE` kept a WeakRef for every card ever made. On the busy fictional screen, cycles
  5-15: Blink nodes +155 -> -7, listeners +97 -> 0. `FLAT_ROOTS` stayed at 8 in a Flat soak; it is held weakly now so
  it cannot grow.
- **All of it together, on the tablet** (two runs each, main -> follow-up): 60 s at rest on Home, main thread 7.9 / 6.7 s
  -> 7.3 / 5.4 s, script 1.95 / 2.06 s -> 1.58 / 1.35 s, frames over 50 ms 21 / 24 -> 14 / 13; cold first draw (no cache at
  all) 3.50 / 3.55 s -> 3.31 / 3.21 s; first tap to its page 905 ms -> 878 / 842 ms.

**Two hours on the tablet** (the follow-up's hotfix, 22:00-23:40 with nobody in the kitchen: every 10 minutes a walk of
every tab and two flicks there and back, the screensaver every second cycle, Android's sleep and wake every third, the
rest left to the house's own Sleep Screen; read after a collection, at the end of each rest):

| Cycle (10 min) | 1 | 3 | 5 | 7 | 10 |
|---|---|---|---|---|---|
| Page heap | 35.9 MB | 35.1 MB | 35.4 MB | 35.4 MB | 35.9 MB |
| Blink nodes / listeners | 13,195 / 2,272 | 13,355 / 2,276 | 13,344 / 2,274 | 10,438 / 2,180 | 14,747 / 2,423 |
| The app's memory (PSS) | 221 MB | 205 MB | 211 MB | 217 MB | 218 MB |
| The WebView renderer's (PSS) | 261 MB | 267 MB | 283 MB | 284 MB | 293 MB |

The page levels off; the renderer's grew 22 MB in the first 50 minutes and 9 MB in the next 50 (its caches filling). At
23:41, on the next walk through the Cameras page, the tablet's hardware video decoder service
(`android.hardware.media.c2`, Rockchip's `libcodec2_rk_component.so`) crashed tearing a decoder down (a null pointer in
`C2RKMpiDec::~C2RKMpiDec`), and a second later the app's render thread lost the GPU (`VK_ERROR_DEVICE_LOST`) and Android
started it again. The same decoder service crashed at 11:59 that day; the three GPU losses (18:15, 20:23, 23:41) each
followed the Cameras page's live tiles. It is the tablet's vendor driver, reached by decoders made and dropped in a
burst.

**On the fictional house** (`perf_matrix.py`, the busy screen, main 495b07cd against the follow-up, two runs each; burst
and steady three more, as the first two disagreed; Chromium at 4x, WebKit not slowed):

| Scenario | Browser | Measure | Before | After |
|---|---|---|---|---|
| Start, cold | Chromium 4x | first draw; total blocking | 656; 945 ms | 611; 852 ms |
| | | first tap (next tab) to its page ready; its touch's event | 423; 284 ms | 251; 132 ms |
| Start, warm | Chromium 4x | first draw; total blocking | 415; 496 ms | 400; 441 ms |
| Start, cold / warm | WebKit | first draw | 246 / 157 ms | 224 / 156 ms |
| At rest (10 s) | Chromium 4x | main thread / script | 792 / 127 ms | 655 / 85 ms |
| Tab taps (14) | Chromium 4x | blocking; worst input to next paint | 557; 160 ms | 527; 64 ms |
| Swipes (10) | Chromium 4x | blocking; longest frame, median | 661; 104 ms | 612; 98 ms |
| Steady updates | Chromium 4x | main thread / script (3 runs) | 1,926 / 606 ms | 1,795 / 559 ms |
| Home Assistant bursts | Chromium 4x | main thread / script (3 runs) | 963 / 204 ms | 962 / 167 ms |
| Soak (15 cycles), cycles 5-15 | Chromium 4x | Blink nodes / listeners kept | +149 / +96 | -1 / 0 |

**Looked at and left as it is:** `hk-glass.js` `collect()` reads 340-500 elements on these screens (no time unthrottled);
at 4x its cost is the style recalc its first read forces after a change, which reading fewer elements would not save.

**Left for later:** a page's first visit widening the feed to the whole house (1.38 MB, ~300 ms on the tablet, at the first
tap on each page after a load): done the same night, below. The landing's own task (the Side Pane drawn again as Home comes back, ~45 ms on the tablet, and its forced layout). The
December snow draws 60 frames a second at rest (its own switch, the Background's Animations). The GPU loss after
the Cameras page (the tablet's video decoder, above): fewer decoders made and dropped at once there.

**At rest, the next day** (2026-12-02, app 0.1.25 on OpenGL, the hotfix with the snow stepped, Flat, no snow): the app and
its WebView use 0.03 of a core with the screen asleep and 0.10-0.18 awake, no frames drawn; the page's script is idle
95-97 % of the time (the hub's diffs, about one every 2 s, and the Side Pane's redraws are what runs). A 90-minute
watch (10:52-12:22, every 20 s, nobody waking the screen): 263 readings, the two together 0.11 of a core on average,
the WebView's main thread 2.6 %, never over 40 % (37 % at most, someone at the screen). A wake from the Sleep Screen
costs about 0.1 of a core for 5 s. The 0.85 of a core read as "no snow" during the snow measurements (House releases,
0.1.171-main.d2c15f8e1) was a spell of 1-2 minutes, seen three times that day, each within minutes of a reload and a
DevTools session, and not seen again in seven tries or in the watch: the snow's own cost there (0.41 as it was, 0.13
stepped) stands; the baseline under it was high.

## A page's first visit after a load (2026-12-01, night)

What the follow-up left first. A page not seen since the load widened the hub feed to the whole house so its reads could be
recorded (`home.js` narrowing): on the Kitchen tablet a 1.38 MB snapshot of ~6,400 states and ~320 ms of its main thread in
the hub's `onmessage`, then every update of the house until the page narrowed again a few seconds later, and a 150-190 KB
narrowed snapshot after that -- at the first tap on every page after every load, and again for each page a swipe made ready.

**What changed.** What each page read is kept on the device (`web/shim/page-reads.js`: localStorage, per screen and page,
under a fingerprint of the page's config -- a page built differently remembers nothing). A page remembered is asked for as a
page seen in this load is (`ensure`: its states added to the narrowed subscription, 800 ms at most), and narrowed again from
what its cards then read; only a page with nothing kept, or whose kept entities have left the house, widens. A read it did not
make before is a miss, kept as before (`onMiss` -> `keep`) and remembered. A narrowing that comes out the same no longer asks
the hub again. `?reads=0` remembers nothing (an A/B on a tablet with one build). The owner chose an on-device memory over a
server-kept one; a server subscription that sends only the states added (the 150-190 KB `ensure` still costs) is not done.

**On the fictional house** (`perf_matrix.py --only start,taps,taps-reload`, perf-busy, main 402f3e5e against the change,
three runs each; Chromium at 4x). `taps-reload` is new: every tab visited, the page loaded again in the same browser, then
the first visits measured -- a tablet's after a reload.

| Scenario | Measure | Before | After |
|---|---|---|---|
| Taps after a reload (7) | hub data in the first visits' windows | 1,245 KB | 61 KB |
| | total blocking; longest frame, median | 671; 80 ms | 532; 74 ms |
| | input to next paint, median (first visits) | 48 ms | 40 ms |
| Taps, fresh browser (nothing kept) | hub data in the first visits' windows | 1,245 KB | 1,225 KB |

The fresh-browser taps and the start (whose first tap comes before the page has narrowed) do the same work before and after;
their timings moved both ways within the runs' ranges. Not measured on the tablet (the owner's call, 2026-12-01).

## The night survey (2026-12-02)

What the passes before had not looked at: the time a person waits for the house, the server, the WebKit screens and what
the screens ask the server for all day. Read from Mantel's own records on the house (the action audit, the access log),
Home Assistant's history and a profile of the server; the Kitchen tablet's DevTools were out of reach (its wireless
debugging off, the owner's switch).

**A person's wait.** Since November 1 people sent 34 device commands through Mantel; Sleep Screen sent 23,000 (the tablets'
screens). So the wait a person feels is a screen waking as they walk in: Mantel's command to the screen leaves a median
90 ms after the kitchen's motion sensor changes in Home Assistant (31 wakes in a day, the slowest 0.48 s). Home Assistant
answers Mantel's calls in a median 25 ms (light, switch, button; p90 under 120 ms). The slow ones are what Mantel waits on
behind it: a lock 1.0 s (p90 5.8 s), a volume 0.6 s (p90 2.4 s; the slider does not wait), and **Play, 8.5 s for one
speaker and 10-16 s for a group** (186 plays since November). One Play rebuilt from Home Assistant's history (18 HomePods,
grouped already): Mantel's own steps to 1.1 s, the volume set one speaker after another to 2.3 s, Music Assistant's queue
loaded at 5.1 s, and the speakers playing at 12.8 s -- 7.7 s of AirPlay's start, Music Assistant's and the speakers'.

**What the screens asked for.** The Kitchen tablet, at rest on its Calendar page, fetched three people's 224 KB portraits
783 times a day (130 MB, 450 of them asleep): the page drew itself every minute (its signature carries the minute), each
drawing made new `<img>`s, and the portraits were sent `no-store`. A portrait asked for by its version is now kept an hour
(`person_picture.KEEP`; an hour, so a view grant taken away is honored within it), and the Calendar page writes its body
only when it changed. iPhones and the HomeViews asked for each of the three December snow sprites ~290 times a day (each a
304): the season's art was asked for bare; it is under the build's id now, as the sky's own textures have been since
2026-12-01. A notification's snapshot goes to the iPhone app whole (about 840 KB, 39 a day); the timeline keeps 640 px.
Left as it is: a smaller copy would change how a notification looks.

**The server.** Mantel Server on the LXC: 6 % of a core over 12 hours, 490-505 MB of its 1 GB, steady overnight. A 60 s
profile: the event loop idle 95 % of the time, and half of the rest four overlays (Vacuum Water, Laundry Done, TV Apps,
Dishwasher) reading and parsing the house's 21 KB settings document at every batch of the house's changes to see whether
it changed (0.3 ms each). They ask its version first now. After an HA restart on the house Mantel waited out its backoff
10 s after Home Assistant's own integration had reached it; that connection now ends the wait (`HaClient.retry_now`).

**Looked at and left.** A page's first visit after a load still asks for its narrowed states whole (150-190 KB) where only
the added ones are new; since a page's reads are remembered (above) that is once a page a day, and a change to the socket's
protocol is more than it saves. The Home tab "not answering" after Pages: the tab bar had folded to its one pill on a
scroll, and the tap opened it -- as designed.

**WebKit** (`perf_matrix.py --only start,taps,idle`, three runs each, main c823483e against tonight's changes; WebKit at
an iPad's 1180 x 820, not slowed). WebKit reports no long frames, so its numbers are the frames' gaps and the times:

| Screen | Start: drawn, warm / cold | First tap | Taps: longest gap between frames, p50 / worst | Frames missed |
|---|---|---|---|---|
| perf-busy | 158 / 211 ms | 31-84 ms | 88 / 136 ms | 3.7 % |
| perf-typical | 150 / 205 ms | 17 ms | 63 / 133 ms | 2.6 % |

Tonight's changes moved none of the matrix's numbers past their runs' ranges, in either engine (idle again five runs each,
the machine quiet: Chromium's busy screen 513 ms of tasks in 10 s against main's 552). A HomeView's or an iPhone's own
numbers are not in Mantel: WebKit reports no heap, and the HomeViews' Safari pages send no page health.

## A page's first visit on the Kitchen tablet (2026-12-03)

The check the remembered reads (above) had not had: the Kitchen tablet (Apolosign, 900 x 1600 at Scale 80) on the house's
own build (hotfix 0.1.171-main.108a0b94f), a reload and then one tap on every tab, remembered reads against `?reads=0`, three
reloads each, alternating. Measured over DevTools: the hub's bytes in the 3.5 s after a tap, the tap to the page's
`hk-view-ready`, and the longest frame. The house was in Leaving Mode, so Sleep Screen was set to Shadow for the run (and HK's
black kept out of the way) and put back after.

| Page | Hub data, remembered / widened | Tap to page ready, median | Longest frame, median |
|---|---|---|---|
| Weather | 217 / 1,345 KB | 308 / 575 ms | 336 / 423 ms |
| Calendar | 0 / 1,434 KB | 83 / 467 ms | 157 / 278 ms |
| Music | 30 / 1,371 KB | 83 / 482 ms | 168 / 276 ms |
| Cameras | 158 / 1,356 KB | 226 / 472 ms | 226 / 307 ms |
| Laundry | 318 / 1,356 KB | 317 / 570 ms | 295 / 326 ms |
| Security | 183 / 1,358 KB | 288 / 489 ms | 258 / 320 ms |
| Energy | 451 / 1,625 KB | 380 / 589 ms | 491 / 491 ms |

Seven first visits: 1.7 s of waiting for the pages against 3.6 s, and 1.4 MB of the feed against 9.8 MB. The touch's own
event was 56-144 ms either way. What a remembered first visit still costs is the `ensure` snapshot, the screen's whole
narrowed set again (Energy's: 313 states, 143 KB; the hourly forecast alone 8 KB), and what the page asks for itself: Energy
asks for 65 days of hourly maxima of the two HVAC run-time sensors (`dailyPeak`, 1,569 buckets each, 190 KB) whatever
period it opens on. Energy's longest frame, 491 ms both ways, is its own drawing, not the feed.

The same run checked the hotfix on the tablet: on the Calendar page the three portraits came from the cache
(`private, max-age=3600`), and over three minutes (three of its minute ticks) nothing was fetched and its body not written.

## Every page on the Kitchen tablet, the wake and Play (2026-12-03, evening)

The owner away ("look at everything"), the Kitchen tablet held awake (Sleep Screen on Shadow, put back after) and
measured over DevTools on the house's build; changes A/B'd by serving the changed files from a local build with the
house's build id, three rounds each, alternating.

**Every visit, not just the first.** Each page change narrows the feed again, and the server answers with the screen's
whole narrowed snapshot (about 184 KB, ~500 states, a page's few new among them): 3-18 ms to parse on the tablet and
50-150 ms for the cards it tells. Sending only the added states would save the bytes, not the time: left. The long
frames were the cards' own drawing, and two things inside it:

- **Dates and times.** Every hour a graph names went through `toLocaleTimeString` with hkLocale's tag and options: a new
  `Intl.DateTimeFormat` each call, 0.62 ms on the tablet (0.006 with one kept). `hourName` alone was the biggest self
  time in the idle task that makes the Energy page ready beside Security. hkLocale now keeps its tag and its formatters
  (bounded; the fields Date's own calls add when none is asked for added the same way, a test holding them to the
  calls' own text), and 35 calls go through it. Security's longest frame on a visit 376 -> 260 ms, Energy's 503 -> 435.
- **Flat's landscape tinted per page.** The Kitchen screen tints one landscape in each page's own color, seven across its
  tabs; the sky kept three treated pictures, so most page changes drew the picture, read it back and recolored every
  pixel again (183 ms measured in the page). The picture read back is kept with each pixel's brightness, and another
  color is one table lookup a pixel: each change's recolor 85-198 -> 16-31 ms, the light pages' longest frame about
  60 ms shorter (Music 160 -> 95, Cameras 150 -> 95).

Looked at and left: hk-stats told every card that had ever asked for statistics it was "still waiting" when it left the
page, so it drew itself whole when put back -- true, but the A/B moved nothing (the redraws there are the host telling
the held page's cards), so not changed. The tab bar's box reads (`markHere`) are the first to ask for a layout the
frame owes anyway; Weather's own frame is its cards' drawing.

**The wake.** HK's black lifted by Mantel's command (Home Assistant's black-screen switch, eight times): the curtain
starts its fade a median 191 ms after the call -- the command on the page in about 95 ms, then the design's two frames
and 60 ms hold, then its 450 ms fade. With the 90 ms from the kitchen's motion to Mantel's command (the night survey),
the screen starts to light about 280 ms after a person walks in. Not measured: the display powering on (Sleep Screen's
`dark_display: off`), which only Sleep Screen acting does.

**Play.** Music Assistant takes about 360 ms per speaker for a volume and does them one at a time whoever sends them:
fourteen idle speakers set to the volume they had (nothing heard) took 5.0 s one after another and 5.0 s all at once,
over its HTTP API and its WebSocket alike. Mantel sending them together would save nothing: not changed. The
speakers sit at 16 and the house's Play volume is 35, so skipping speakers already there would not either. What would
is in the AirPlay provider (the ma-airplay-groups add-on's side).

**What the app could still change (2026-12-04).** Its WebView draws on the GPU already (OpenGL, GPU rasterization and
compositing on; one raster thread). Drawing at 83 % (900 x 1600, as the app's Graphics sets it) against the full
1080 x 1920, alternating, 20 flicks each: the longest frame of a swipe 80/127 ms at full, 124/121 at 83 %; missed frames
5-7 % either way. A swipe's time is the page's own work on the main thread, not pixels: left at full. The WebView is
Chrome 140 (2025), never updated: the tablet has no Google account for the Play Store to update it with.

**Later the same day.** The owner's OK: WebView 158.0.8127.92 put on by adb (Google's package, checked to carry the same
signing certificate as the one the tablet came with; it updates no further without a Play account). Never roll a
paired tablet's WebView back: going back to 140 for a side-by-side lost the cookie store, so the tablet's credential, and
it had to be paired again. On 158 a swipe's longest frame was 88-100 ms on a fresh start and 131-165 ms after,
against 80 then 121-127 on 140 the night before: not time-matched, not better. App 0.1.26: a page made while the
display is off (Restart App, the app's start in the dark) is kept visible too -- before, it stayed `hidden` until a
wake, frozen a minute on. Tablet: no touch boost (the big cores' floor stays 408 MHz through a swipe, clocks wander
1.4-2.2 GHz; no thermal throttling, 50 C after runs); Android's fixed performance mode (`cmd power
set-fixed-performance-mode-enabled true`, the shell and so the app's own adb may set it) pins every core at its top
clock: alternating off/on, 2 x 20 flicks each, the blocked time a round about 12 % less and missed frames 5 % against 7 %;
not adopted. Google Play services and the Play Store hold ~500 MB and nearly no CPU; memory is not short (1.9 GB
available). At rest under the black the page costs ~0.12 core. A swipe's main-thread work is the landing: style
155-405 ms, layout 70-134, paint 54-130 a swipe, the shown page laid out again; the Flat tone that follows the ground
isn't it (pinned, no change).

**The swipe's landing and a touch boost (2026-12-04, the owner: "let's do both but start with the swipe landing").**
Read on the tablet by the page's long animation frames (no tracer: under one the landing came out cheap every time) and
by timing the layout reads themselves, 16 swipes a round between Home and the Pages screen, the screensaver off (it came
up 60 s into every earlier round, each ~70 s, which is why a round's first swipes were the quick ones). A swipe's frames
over 50 ms were ~270 ms of the main thread: the landing (`end`, 95-160 ms, 77-127 of it the page laid out for the
swipe's one `measure`, or the Side Pane's `_draw` on the way back to Home), the next page made ready (`go`, 50-125 ms:
the Weather page beside the Pages screen is taken out of the document when it is no neighbor, so its cards connect
again each time), the finger's lift (`onUp`, ~45 ms). Fixed (main): the tab bar's highlight slide read `offsetWidth`
(a whole layout, 28-32 ms, as the finger let go) and now reads a style; its landing marks moved from its host to its
pill (the bar's every element, More's and the rooms' lists with them, styled twice a landing); a new radar map waits
for its ResizeObserver (a read in `update` laid out the page it was put in, 35-77 ms). Alternating, 2 x 16 swipes:
235/245 ms of long frames a swipe against 270/278. App 0.1.27's touch boost (fixed performance mode while somebody is
at the screen, TouchBoost.kt; the clock's floor up ~0.1 s after a touch, down 3 s after the last): 193/214 against
263/263, worst frame median 143/161 against 161/164. Left: the landing's one layout, whole (the Side Pane's room is
`--hk-pane-*` on `<html>`, read by the pop-ups, the Home Grid and the screensaver: every element styled again as it
comes and goes), and a page beside the one shown made again from nothing each time it comes back beside it.

**The rest of the landing (2026-12-04, evening; the owner: "don't a few marginal changes add up to large gains
collectively?").** Same tablet, touch boost on, swipes between Home and the Pages screen, three changes measured
alternating against the build before them (16 swipes a round, the first two of each left out). The Side Pane's band
height was a custom property on `<html>`: any such change styled all ~1,640 elements again, 40-45 ms (timed alone:
an unused property on `<html>` or `<body>` cost the same). It is `hkSidePane.published()` now. The Weather page beyond
the Pages screen left the document each time Home was shown and came back with every card attached again (40-55 ms,
then its layout); it is parked now, a page two away kept in the slot unfed (`hk-pageswipe.js` `stow`). Long frames a
swipe: 147 / 200 / 206 ms before, 89 / 75 / 80 after. The tab bar then built its whole list again at every landing:
its key named the page, for an Edit Page row that is the same on every page; its tabs were new elements, and the
highlight's box was read from one, a layout of the page (8 ms of building, 22-26 ms of layout). Keyed by whether the
row shows: 118 / 81 ms before, 36 / 12 after -- most swipes now have no frame over 50 ms. What is left, under 50 ms a
frame: the finger's lift (~20 ms; the highlight's slide reads a style to start from), the landing on the Pages screen
(~25 ms: the address 6, the page on stage 5, its measure 3.5) and back on Home (Home fed the newest states, up to 28 ms;
on stage 12; the highlight 7). The Weather page parked off the screen pauses its own animated icon (its
IntersectionObserver): on Home at rest the page was 4 % of the main thread, as before.

**Taps, sheets and Back (2026-12-05, the owner: "go ahead" with the round after swipes).** Same tablet and way: each
tap on Home that opens a sheet (People, Security, the calendar's Today, the Home tile, the Timer, the Side Pane's
calendar) or a page (Weather, Meals to Calendar, Climate, Lights, Power to Energy, the camera to Cameras), then Back,
three times a round, the house's build against the new alternating, two rounds (the house's build against itself: 2 %
apart). A tap's long frames, summed over the twelve: 8,955 ms before, 7,935 after; Back after them 3,190 -> 2,639.
Climate 1,631 -> 1,246 ms, Lights 981 -> 777, Energy 1,337 -> 986, Weather 678 -> 578, the People sheet 164 -> 105; the
first visit after a load, Energy 1,490 -> 930, Climate 1,850 -> 1,565. What it was:

- **A state come or gone told every card.** A page change asks for its page's states; the snapshot that brought them
  was "anything may have changed", and every card on the screen and beside it worked out again what it shows (528
  told for one tap to Climate). Now an id come or gone is a change for the cards that read it, and only a card that
  looked over the whole house looks again (mantel-host.js `_shapeRev`, `walks`).
- **Every card drew twice as it was made**, bare at `setConfig` and with its states when fed; Lovelace's card helpers
  dropped the client too, so the Home sheet's blocks, made by its grids, did as well (~200 ms of opening it).
- **Flat's tokens one `setProperty` at a time** (74 ms for 60 cards against 17 by `cssText`), and set then taken back
  off every block inside another as it went in.
- **The look, three thousand times a page**: `hkSettings.rendering()` read the address at every call (15 us each); kept
  for the task now.
- **Mid-build reads**: the tab bar's highlight worked out from inside the page's `hk-view-ready` (107 ms of style for a
  half-made page), the Home Grid measured as it was put back (112), the Weather page's hero asking `document.fonts.ready`
  as it was put back (94), the Home sheet's column fitted again after each few cards (93).
- **Walks inside a card**: the People sheet's phone battery read every entity's state (88 ms); the TV sets found each
  set's remote by walking the registry (29 ms of the Side Pane's look whenever states came or went).
- **The zone's offset per hour of history**: 65 days of hourly HVAC run time floored hour by hour, each a
  `formatToParts`, 630 ms of the Climate page's first visit; kept a quarter hour of UTC at a time (every real offset
  is a whole number of quarter hours; checked against a fresh read at 582,156 instants in four zones).

**The Home sheet, after (same day; the owner: "then work on the home sheet. It should also probably dynamically size
itself to the screen it's on"):** it made the whole house's 28 sections, 6,470 px, with 575 of it showing. It makes now
only what is within a screen of its foot (an IntersectionObserver on a mark under the last section, two at a time), the
chips and the cameras in the tap and the favorites a frame later; and it is as tall as the window less the margin at its
sides (680 still on the 1280 x 800 wall tablet); held upright, 120 px are left above and below to tap out of it (the
owner: "The area around it needs to be big enough to tap out of it too"), 1,360 px on the Kitchen tablet. Long frames of an opening
~1,050 -> ~610 ms, its longest frame 240-264 -> 147-167, at more than twice the height; the first opening after a load
(the whole house asked for) 1,760 -> 1,400. Left: each page change still parses its whole narrowed snapshot (~180 KB); a side-scrolling row checks whether it
scrolls in the frame's first callback (`fitPan`, a layout the frame owed anyway).

**The round after (2026-12-05, the owner: "let's look into all of it!").** The forced layouts named in a page tap (a
row's `scrollWidth` 150-290 ms, the tab bar's highlight 20-40) were the frame's own layout read first: moved after it,
the frame's style and layout grew by as much (Slow tablets, "A forced layout moved is not a layout saved"), so they were
left as they were. What paid: a page made ready beside another kept (Climate's two neighbors were built again at every
visit to Climate: a revisit 739-782 -> 548-594 ms, Lights after Climate 793 -> 549); on Back to Home the Big Clock
measured once (it measured five times as it was put back, 45-86 ms) and the Side Pane's size kept (8-15 ms): twelve
Backs 2,019 -> 1,735 ms; a tile made from one template (0.98 -> 0.46 ms a tile); the dishwasher's kept search no
longer a whole-house look. The page's twelve taps, each page let go before it came round again, came out even (6,923
-> 6,907). A narrowed page's next set now comes as only what changed (`delta`: the states added, the ids let go):
on the house, sixteen page changes brought 84 KB of snapshots against 4,301 KB, the page's time on them 184 ms against
289. Scrolling Music, Calendar and Cameras: no frame over 50 ms in ten flicks each.

**Everything left on the list (2026-12-05, evening; the owner: "Let's do all of it. Please don't stop until it's all
completed and verified!").** The Home sheet keeps what it drew from one load to the next (under the registry's digest,
the settings' own digest and the build, with what its cards read): its first opening after a load 1,338 KB of states and
1,787 ms of long frames -> 27 KB and 904, drawn the same. Small, kept, each proven alone and none worse on the tablet's
twelve taps (6,728 -> 6,646 ms, first visits 10.26 -> 9.88 s, within the noise): each card class parses only its own CSS
(the base's and Flat's sheets shared), icons and plates copied from a template, Flat's read-back picture kept by its
address, the zone's offset a day at a time, kept neighbor pages fed one a task. Tried and taken back: the Weather hero's
glyph stepped by a timer (at rest 3 % before, 16-29 % stepped: today's fog moved its whole SVG, which the compositor
drew; this morning's 40 % did not come again). A WebKit and Chromium matrix of the fictional house against the morning's
tree (perf_matrix) found the day's state gate ~45 % worse at a warm start in Chromium: its `ownKeys` trap (removed) --
and with the chips' walks of every state at each telling kept once a snapshot, the whole day against the morning's tree
(2 runs each, Chromium at 4x CPU): a start's blocking time -44 % warm and -29 % cold on perf-typical, -16 % / -11 % on
perf-busy; taps -16 % / -6 %; swipes level; WebKit's starts and taps level. On the Kitchen tablet a reload's long frames in its first 15 s, four each, the house's build before and after the hotfix:
3,045 -> 2,986 ms (within the noise; the tablet's start is mostly its sky, its cameras and its first layout). An hour's soak on the house's build (a tab or a Home tap every 15 s, each opened sheet or page Back again; samples every
2 minutes): past the first 5 minutes the page's JS heap 40-43 MB (one 3 MB step at 50 min), the renderer 271-324 MB and
the app 264-373 MB, both trending down (-6 and -12 MB an hour) -- no growth from the pages now kept beside the one shown. HomeViews and iPads: none opened Mantel while this was measured (page health has only the Kitchen tablet since
15:25); WebKit's numbers here are the stand-in.

**WebKit, corrected.** The night survey said the HomeViews and iPhones send no page health: they do (home.js on every
device) -- only no heap. Since the morning's hotfix the owner's iPad and iPhone app drew their first
screen in 1.1-2.5 s on most loads, and 7.6-8.8 s over the tunnel just after the build changed (the new build's files
downloaded); the 31-35 s ones loaded in waves with 13-17 s gaps between, a page Safari had put in the background.

## At rest on the Kitchen tablet: what the house says (2026-12-05, night)

Two minutes at rest on Home (a CPU profile over DevTools, the socket's frames counted): 94 updates, 150 states changed,
nearly all of them five power sensors (the battery's runtime, its charge and output power, the main feed, one circuit)
every few seconds. 5.4 s of script in the two minutes, all of it working through those updates: the Side Pane's sync each
second 1.2 s, House Status working out every section again 0.66 s (its 224 states read for one line that moved), the
Pages screen waiting beside Home 0.32 s (45 ms of it measuring itself), the sky's look every 3 s 0.26 s (its picture's
color read back from the GPU each time). Fixed (Slow-tablets.md "What a card reads"):

| at rest, two minutes, three rounds alternated (the house's build vs the candidate's files, FILES off) | main | candidate |
|---|---|---|
| script | 4,890 / 4,906 ms | 3,365 / 3,338 ms (-31 %) |
| the Side Pane's sync | 1,139 / 1,064 | 343 / 366 |
| House Status's sections (hsRead) | 615 / 638 | 240 / 211 |
| the kit's drawing (draw) | 49 / 124 | 40 / 65 |

What is left: the host's publish and each card's told check (~1.8 s), the Pages screen's menu model at each telling, Show
When's conditions, the Side Pane's camera still every 10 s (by design). On the fictional house (perf_matrix, Chromium at
4x): idle on perf-busy -20 % of the task time (-46 % script); under its steady load (50 shown states a second, at random)
perf-typical -8 %, perf-busy +10 % with the ranges overlapping; taps level, WebKit level.

**Tried and taken out: a page waiting off the screen skipped** (content-visibility: hidden while it waits beside the one
shown). Hidden by hand on the tablet, opening a page from Home came out 11 % cheaper (6,161 -> 5,488 ms of long frames over
the twelve taps) and Back 10 % dearer: the new page's neighbors were laid out after the frames measured, not less. Done
properly -- the pages beside the page shown for a frame at a quiet moment, so a swipe finds them laid out -- the twelve
taps came out level and swipes 10 % dearer in the one round that ran before the tablet's debugging pairing dropped.

**Server-side card models** (the server working out what each card shows): not built. Once each part works again only when
what it read changes, the tablet's remaining work at rest is the bookkeeping of being told, not the working out, and the
house sends it what it reads. The one server-side knob left is the five power sensors' pace (the hub's coalescing per
entity, `overrides`, none set on the house): the owner's call, as it slows the Energy page's live numbers too.

## Motion

The numbers here are a screen's at rest, and an average: they cannot say whether a swipe is smooth. What a swipe does frame
by frame is in [Motion](Motion.md), measured with the finger down.
