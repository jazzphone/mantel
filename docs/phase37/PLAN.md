# Phase 37: the Laundry page

The owner (2026-11-29): "I'd love to get a Laundry page working. Our current laundry card is great, so utilizing the similar
format/layout in the laundry card but also the layout of the other pages. It's gotta look great on the phone and homeview too. We
only have 1 combo unit... washes and dries, but it needs to support people with a washer and dryer." Then, on the first mockup:
"we need controls as well...more than just pause and stop. Can you layout the controls in a way that makes sense?", "Don't forget
the Power Button!", and on the second: "All of this looks great! Lets do it!" The phone is the Mantel iOS app's page; the HomeView
is both the Apple HomeView's Apps page (web) and its CarPlay app (mantel-ios).

- **Mockup:** https://claude.ai/artifact/PYHZDDLaMpkq69uBmurT6j (a design canvas, eight boards). Read a board with the Artifact
  tool's `read` and `path: project/<Board>.dc.html`: `Main` (wall tablet, the combo running), `Tablet-Ready` (setting up the next
  load), `Tablet-Pair` (a washer Done and a dryer running), `Phone`, `Phone-Ready`, `Phone-Pair`, `HomeView`, `CarPlay`. Its
  numbers are made up; its sizes, words and order are the design.
- **Built on** phase 22 (docs/phase22/LAUNDRY.md): the machines, their states, the drawing, Done held by the server, the block, the
  sheet, the tile, the chip. Phase 22 left "A Laundry page of its own" out; this is it.
- The building session is Opus 5.5 Medium; agents are Sonnet 5.5 at High effort unless a piece needs Opus.

## The page

A built-in page like Vacuums (`path: 'laundry'`, after Vacuums in the default order), listed and built only when the house has a
machine (`hkLaundry.machines(client)`; laundry is no Home Assistant kind). Its parts, top to bottom:

1. **The status row** (`hk-page-status-card`, `page: 'laundry'`): the glyph, "Washer & Dryer" or "2 Machines", and what matters
   now ("Drying · Done at 7:06 PM", "Washer Done · Dryer 52 min left", "Ready").
2. **Each machine**, one row of plates on Energy's columns (`--hk-energy-cols`: three on a tablet, two in the iPad band, one on a
   phone):
   - **The machine plate** (two columns): the drawing (hkLaundry.art), the label (kind · room), the state in the hero type, the
     time left and finish time, the cycle's steps, and the load's settings as a row of readings (locked while it runs: "Settings
     are set before a load starts"). **The Power key** (44 px, a white circle while on) at its top right.
   - **Beside it, by state.** Running: **Controls** (one column): Pause / Stop as the two keys (where the machine offers them and
     its Remote Control allows), then rows: Wrinkle Prevent, Drum Light (On / Off keys) and When It's Done (to Settings ->
     Notifications -> Laundry). Ready or Done: **Next Load** (the machine plate one column, Next Load two): Cycle (the common
     cycles as keys, "All N" to the rest), Temperature and Dry Level as segmented controls, Spin as a menu, Start (Now /
     Finish By… / Delay…), Options as on/off keys, then the machine's own estimate and the **Start** key (52 px); Start only where
     the machine allows a start from away (`may_start`: its Smart Control), dimmed with the reason otherwise.
   - **Two or more machines** (a washer and a dryer): each machine's plate is one column wide in a row of its own with its keys
     inside it (Pause, Stop, Clear, Wrinkle Prevent, a bell), the Tablet-Pair board; Next Load opens under the plate that is ready.
   - **When It's Done** says whether Laundry notifications are on and opens them. The mockup's "say it in the Kitchen" waits:
     Mantel's notifications don't speak on speakers yet.
3. **The history row**: **This Load** (while one runs: its kWh, the watts now, the power colored by step: hkLaundry.trace), **This
   Week** (seven days of bars, minutes washing under minutes drying, or a washer's and a dryer's; the loads and their hours) and
   **Last Loads** (the cycle, when, how long; **Run Again** puts its settings into Next Load where the machine is ready).

Every state is designed: running, paused, ready, Done (Clear), off (the Power key, dark), Needs Help, a leak (red, first), offline,
no history ("No loads in the past week").

## Controls (hk_core/laundry.py CONTROLS, built 2026-11-29)

- **Found on the machine's device** by each role's domain and words, or **picked** in Accessories -> Laundry (its new Controls
  group). The owner's Samsung's own cycle select says codes ("ad", "a8"); its helper `select.<machine>_cycle_name` has the names, so
  a select of codes or of one option (soil level: "normal") is no choice and isn't shown.
- **Live** any time: Power (`on_off`; `power` stays the watts sensor), Drum Light, Wrinkle Prevent. Turning the power off while it
  runs asks first ("Turn Off the Washer & Dryer? This stops the load.").
- **Settings** (cycle, temperature, spin, dry level, dry time, the options, delay / finish by) only while the machine waits for a
  load (`settable`: off or done).
- **Start** only where `may_start`: a start key, a ready machine, on, and its Smart Control on. The phase 22 rule "never a remote
  start" stands for machines that say nothing.
- Every change is one service call (`control_call` / `hkLaundry.controlCall`), sent the way every other card sends one (the
  gateway, its audit and roles on Mantel; Home Assistant inside HA). The iPhone reads the same rows from `/api/app/laundry`
  (`controls`, hk_core `panel`) and sends them through `/api/app/command`.

## Loads (hkLaundry.loads / week)

A week of the status's (and the step's) history as words (hk-stats.js `history`, text): a load is a stretch the machine ran, a
pause under five minutes inside it; its minutes washing and drying; its cycle from the cycle control's history. Per-load kWh is left
out (a week of raw watts is too much to fetch); This Load has the kWh of the load running.

## Where it's built

| Piece | Files | Who |
|---|---|---|
| Controls: hk_core, the page's copy, Accessories pickers, the app route | `hk_core/laundry.py`, `hk-laundry.js`, `hk-settings-accessories.js`, `apps/app_api.py` | lead (done) |
| The page registered (every table the Vacuums page is in) | strategy views/menu/settings/chips/sky/accents, hk_core settings tables, the tests that list pages | agent A |
| The page's cards and the strategy's builder | `web/hk/cards/hk-laundry-page.js` (new, lazy), `hk-strategy-pages.js` | agent B |
| The HomeView page | `web/hk/cards/hk-hv-laundry.js` (new, lazy), `HV_TAG.laundry` | agent C |
| CarPlay and the iPhone | `mantel-ios` (`CarPlayHome.swift`, the Laundry page) | agent D |
| Laundry notifications ("When It's Done") | `hk_core/notifications/rules.py` and the server's notifications | agent E |

Each agent works in its own worktree from this branch, commits there, and leaves merging to the lead. Checks: the main suite,
HK Frontend's jsc suites, `tools/headless/laundry_check.py`, and the house's own screens (`tools/headless/house_twin.py`) at 1280 x
800, an iPad and a phone in WebKit; the HomeView with `house_twin.py render apple-homeview --mobile --screen 544x544`. No new
browser check unless only a browser can show it (the checks have a budget).

## Not in this phase

- Per-load kWh and cost; a learned cycle length for a power-only machine.
- Starting a machine that doesn't say a start from away is allowed.
- DESIGN.md: updated only when the owner asks.
