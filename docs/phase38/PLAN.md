# Phase 38: the Water page with Flowprint

The owner's call (2026-11-29): "we probably should take a look on how we can improve Mantel's Water page with all this
new information... I'd love to see a mock up", then, of the mockup: "Your mock ups look great!", "make throughout the
day and where it went one long box like the other headers", and "Yes you can build it!". The mockup is the private
canvas "Mantel Water Page — with Flowprint" (four boards: the wall tablet, the phone, a fixture's sheet, the review).

[Flowprint](https://github.com/jazzphone/flowprint) is a Home Assistant integration that splits a whole-house flow
sensor's water into uses, groups them into fixtures a person names (a toilet, a shower, a faucet, the washer), and
watches for leaks. Mantel reads what it publishes; Mantel never decides fixtures itself.

## What Flowprint publishes (0.2.6), and Mantel reads

| Entity | Its state | Attributes the page reads (not recorded; liters, L/min, seconds, `unit` says so) |
|---|---|---|
| the Flowprint device's Water today (`translation_key` `water_today`, on the device with no `via_device`) | the house's water today | `hours` (24 of `{kind: liters}`), `fixtures` (today's, biggest first: `name`, `kind`, `liters`, `uses`, `fixture_id`), `usual_day_liters` |
| each kept fixture's Water today (`water_today`, a device under Flowprint's) | its water today | `fixture_id`, `kind`, `room`, `uses_today`, `week` (7 days of liters, today last), `usual` (`liters`, `duration_s`, `flow_lpm`, `hot`), `recent` (5: `start`, `duration_s`, `liters`) |
| Other's Water today (`other_water_today`) | the water in no kept fixture | the same, `kind` `other` |
| the five leak checks (`binary_sensor`, `translation_key` `leak_*`) | on while the check says so | `details`, `since`, `certain` |
| Fixtures to review (`to_review`) | how many candidates | `fixtures` |

The house's twin (`tools/headless/house_twin.py`) now serves the house's own registry rows, so a page that finds
entities by platform, translation key or device draws there as it does on the house.

The strategy finds them in the entity registry (`platform: flowprint`), never by walking the states (rule 13).

## The page

1. **Through the Day** (the header's long card, `hk-water-day-card`, SPAN2 beside the supply): with Flowprint, its
   hours stacked by kind (toilet, shower, faucet, appliance, small, other: each kind's color is content, rule 4), the
   day's figure and uses, "Usually N a day", and **Where It Went** beside the chart: today's fixtures, biggest first,
   each with its bar. Without Flowprint, the card is as it was. The scrub reads an hour out as before. Its title row's
   right says **N to Review** when Flowprint has candidates, and a tap opens the review.
2. **Main Water Supply** (`hk-water-supply-card`): as it was, plus **No Leaks** (or the leak) and the five checks as
   small capsules, from Flowprint's leak sensors.
3. **Fixtures by room**: a section per room (the fixture's `room`, in the house's room order), its pills the room's
   fixtures (the room's name off their names: "Toilet" under Master Bathroom), each saying **3.4 gal today** or **None
   Today** (the tile's new `secondary.mode: water`; the mockup's "5 Today · 8.0 gal" does not fit a pill's second line,
   the uses are on the sheet), its glyph and color by kind. A room's leak sensors join its fixtures' section (one
   Kitchen, not two); a fixture with no room and Other go in **Everything Else**, last. A tap opens the fixture's sheet.
   HomeView's water view leaves the fixture pills out (it takes every non-valve tile for a leak sensor).
   Where It Went names a bathroom's fixture by the room's first word ("Master Shower", `hkWater.brief`).
4. **Leak sensors**, as before. A leak sensor that has never reported (`unknown`) reads **Dry**: these report only
   when they see water (the owner: "Unknown is fine... they just don't update this status unless they detect water").

## The sheets (`sheets/hk-sheet-water.js`, a part of the detail sheets; `modules/hk-water.js` opens them)

- **A fixture's sheet** (standard width): its glyph and name, its room; today's water as the hero with the uses and the
  last one; This Week (seven bars, today's in full, a usual day dotted); its usual use (water, time, flow, hot or
  cold); its recent uses.
- **Review** (wide): the sure recommendations with **Accept All N** (`flowprint.accept_sure`), then one candidate at a
  time with its recommendation, confidence and reasons: **Accept** (`flowprint.accept_recommendation`), **Not a
  Fixture** (`flowprint.ignore_fixture`), **Skip**. It reads `flowprint.get_fixtures` (a service with a response:
  Mantel's gateway carries `return_response`, audited like any command).

## Checks

The jsc suites: the strategy's Water page with Flowprint (sections by room, the group, the tap, Everything Else; and
unchanged without it), the day card's Flowprint layout, the tile's water line, the leak map, HomeView leaving fixtures
out. No new browser check: the page is judged by hand on the house's own screens (`house_twin.py`) at 1280 x 800, an
iPad and a phone, in WebKit and Chromium.
