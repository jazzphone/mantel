# Phase 39: the Dishwasher (plan, 2026-11-30)

**Status: agreed with the owner on 2026-11-30** ("Build it"): the house's dishwasher has no integration, so the power
pattern only, with room for one later; Mantel's own drawing on the block and sheet and the house's glyph on tiles and
chips; Clear After 4 hours by default, as Laundry's.

The ask: a Dishwasher accessory that works like Laundry (phase 22, docs/phase22/LAUNDRY.md): a Home Grid block, a detail
sheet, a room tile and a chip, set up under **Accessories → Dishwasher**, and a Done the server holds until someone clears
it. The owner added "Would love a glyph created for this as well!" and "the configuration could be under Dishwasher in the
accessories settings menu".

A house's dishwasher often has no integration, only a power monitor on its circuit. So Mantel reads what it is doing
from the **power pattern**, and an integration can take over later where one exists.

## What a dishwasher's power says

Read from a real house's circuit monitor, 12 runs over two weeks (a plain dishwasher, one sample every ~16 s):

| What | Watts | How long |
|---|---|---|
| Off | 0 | |
| Its panel awake, between steps | 7-25 | up to 3 min, inside a run |
| Pump (washing, rinsing, draining) | 50-60 | 1-7 min stretches, with 0 W gaps under 30 s |
| Heater | 900-1,000 | 4 heat blocks a run (2-16 min each) |
| After the last heat | 55, then 25 | ~6 min, then the run is over |

Every run was 67-88 min (median 70) and used 0.59-0.71 kWh. A few single samples of 77-350 W turn up alone at midday;
they are no run.

## The states

| State | When | Shown as |
|---|---|---|
| **Off** | under Running Above (default 35 W), or a run just ended and was cleared | "Off" |
| **Running: Washing** | a run, not heating | "Washing" |
| **Running: Heating** | a run, over Heating Above (default 400 W) | "Heating" |
| **Running: Drying** | a run past its usual last heat (the usual number of heat blocks done, or the time past runs ended theirs) | "Drying" |
| **Paused** | a run quiet for 5 min while well short of its usual length (under 70 %): a door opened mid-cycle | "Paused" (20 min, then Done) |
| **Done** | a run quiet for 5 min: held on the server until Clear, the next run or Clear After | "Done" with when it finished |
| **Water Leak** | the leak sensor on (ahead of everything; red) | "Water Leak" |
| **Unavailable** | the power sensor unavailable | "Unavailable" |

- **A run starts** when the watts stay over Running Above for 45 s (two samples), so a lone blip is none; it starts at
  the first sample over.
- **A run ends** when the watts stay under Running Above for 5 min; its end is the last sample over, so the time it took
  is right even though Done shows 5 min later. A run under 3 min is no run.
- **The leak sensor's "unknown" is dry.** It reports only when it gets wet (the owner, 2026-11-30); its "unavailable"
  blips are reconnects, shown only on the sheet as the sensor's own reading.

## Time left, learned

- **Usual length**: the median of the last 10 runs Mantel saw (at least 3 needed). Until then: "Running · 25 min" (time
  so far), no estimate.
- **While running**: "About 25 min left · Done around 7:43 PM". Past the usual length: "Finishing up".
- **Where the runs come from**: Mantel Server keeps each run it sees in its database (start, end, kWh, heat blocks,
  minutes in each phase). On the first start it reads the power sensor's recorder history (the days Home Assistant
  keeps, ~10) so it knows the usual length on day one.
- **Energy per run** from the circuit's kWh sensor where one is picked (its reading at the end minus the start), else
  the watts integrated. Shown as "0.62 kWh".

## Water

**Left out.** Flowprint's meter sees ~0.3 gal of a run's ~3-4 gal (a dishwasher's slow fills are under what it can
measure), so a number would be wrong by ten times. Accessories can pick Flowprint's sensors later if the meter learns
to see the fills.

## What it shows

Every state is designed: off, running (each phase), paused, Done, leak, unavailable, no runs yet.

- **The drawing (the glyph the owner asked for).** A dishwasher of Mantel's own, in the house glyphs' style, drawn large
  on the block and the sheet as the washer's front-loader is: the door open in a cutaway to the racks and the spray
  arm. Washing: the arm turns and water sprays. Heating: warm lines rise. Drying: steam drifts. A badge at its upper
  right as the washer's: white for Paused, mint for Done, red for a leak. Still where Motion or Animations is off.
  It is drawn by Mantel, not Apple's, so it ships (rule 5). The room tile and the chip use the house's still glyph
  (`hk:dishwasher`, Apple's `dishwasher.fill`, already in the house's glyph file; Material's `mdi:dishwasher` where a
  house has none), as every other tile does.
- **Home Grid block** at Small, Wide, Tall, Large and Extra Large, on square and tile cells. Small: the drawing and the
  state ("Washing", "35 min left"). Wide and Tall: plus the finish time and a progress bar (elapsed against the usual
  length) with its phases colored (wash blue, heat warm, dry mint). Large and Extra Large: plus this run's power trace
  colored by phase and its kWh. Done: when it finished and **Clear**. The headline upper left, nothing stretches.
- **Detail sheet** (Wide on a tablet, one column on a phone). Left: the drawing, the state in the hero type, time left
  and finish time, the progress bar, Clear. Right: this run's power by phase and its kWh; the readings (watts now, the
  leak sensor and its battery); the last runs (when, how long, kWh); the usual length and kWh.
- **Room tile** in its room (tall tile, the still glyph): "Washing · 25 min", lit while running or Done; a tap opens the
  sheet.
- **Chip**: "Dishwasher · 25 min left" while it runs, "Dishwasher · Done" while held.
- **Notifications** (Settings → Notifications → Dishwasher, as Laundry's): Is Done (on by default) and Water Leak.

## Setup: Accessories → Dishwasher

Its own row in Accessories, beside Laundry. Found by itself: a power sensor named for the dishwasher (or the power
sensor a dishwasher-named energy sensor is summed from: the house's `Dishwasher Circuit` kWh names its watts as its
source), the energy sensor, and a leak sensor named for it. Then by hand: Name, Room, Power, Energy, Leak Sensor,
Running Above (35 W), Heating Above (400 W), and Clear After (Until Cleared, 2, 4, 8, 12, 24 h; default 4 h, as
Laundry's: the owner's call). **Add a Dishwasher** for a second one (dish drawers), **Remove**, **Find Again**.
Stored as `features.dishwasher` and `features.dishwasher_clear`, checked by hk_core.

## Where it lives

The Done latch and the run history are the same need as Laundry's, so they are shared rather than copied:

| Piece | Where |
|---|---|
| **A power-only run detector** (start, end, pause, phases by watt bands, the usual length, time left): pure, fed samples, tested with the recorded traces | `hk_core/power_runs.py` (new). Laundry's power-only machines can use it later for their missing "time left" (phase 22's "Not in this phase") |
| The dishwasher's settings, finding it, its states and words | `hk_core/dishwasher.py` (new) |
| **Done, held**, shared: the latch, its table, the sensor it publishes, Clear, Clear After | `features/laundry.py`'s latch moved into `features/held_done.py` and used by both (Laundry's behavior unchanged, its tests kept) |
| The server's watch: samples to the detector, runs kept, `sensor.dishwasher` (Mantel's own: each dishwasher's state, phase, run start, estimate, usual length, kWh, last runs), `script.dishwasher_done_clear` | `features/dishwasher.py` (new), migration `dishwasher_runs` + `dishwasher_done` |
| The drawing, `look()`, the glyph | `web/hk/modules/hk-dishwasher.js` (new) |
| The block | `web/hk/cards/hk-dishwasher-card.js` (new), both catalogs, the editor, MCP's `grid_cards` |
| The sheet | `web/hk/sheets/hk-sheet-dishwasher.js` (new part of hk-detail.js) |
| Room tile, chip | beside Laundry's, in the tile and chip files |
| Accessories → Dishwasher | a settings part of its own (`tools/split_js.py settings --regroup`) |
| Notifications | `hk_core/notifications/dishwasher.py`, as Laundry's |

A card reads three states at most: Mantel's `sensor.dishwasher`, the power sensor (the watts now), the leak sensor. The
server does the watching; no card reads history while the block is on a screen (the sheet reads the runs from the
sensor's attributes, not the recorder).

**HK Frontend inside Home Assistant** has no server: there it shows Running or Off from the watts and the leak, no
phase, Done or time left.

## When an integration exists

The settings keep room for Status, Cycle Step and Time Left entities (as Laundry's machine does). Where they are picked,
they win: the states come from them through a table of dishwasher words (Home Connect, Miele, LG ThinQ, SmartThings,
Whirlpool, GE), and the power pattern only adds energy. Not built now: the owner's dishwasher has none.

## Checks

Unit tests first: the detector against the recorded traces (12 runs, the blips, a mid-run pause made from a real run),
the settings' checks, the latch shared by both. HK Frontend's jsc suites for `look()`. No new browser check: the block
rides the Home Grid audit and the sheet `sheet_review.py`; pictures at 1280 x 800, an iPad and a phone in WebKit and
Chromium, and the house's own screens (`house_twin.py`).

## Not in this phase

A Dishwasher page, the HomeView and CarPlay pages, the iPhone app; Flowprint's water; detecting the door (the circuit
shows nothing when it opens while off).
