# Changelog

## 0.1.171

**Added**
- **A Dishwasher accessory** (Accessories → Dishwasher), for a dishwasher with no integration of its own: Mantel reads what it is doing from its circuit's power (Washing, Heating, Drying), learns how long a run usually takes to say the time left, and holds Done until you press Clear, it runs again, or Clear After passes. It has a Home Grid block at every size, a sheet with this run's power and the last runs, a tile in its room, a chip, and its own animated drawing. A water leak under it shows first, in red.
- **The Dishwasher and the Laundry's Done in Home Assistant's dashboards:** Mantel Link copies Mantel's dishwasher sensor (its step, time left and Done) and the Laundry's held Done into Home Assistant, so HK Frontend's blocks and sheets there read the same as Mantel's screens, and their Clear key clears it in Mantel (`mantel.clear_done`). Needs Mantel Link 0.1.20 and HK Frontend 1.62.0.
- **A washer's, dryer's or dishwasher's tile on the room pages can be a Regular pill**, like the Home app's, as well as Tall (its accessory's Size; Accessories → Dishwasher → In Its Room for the dishwasher).

- **A Laundry page** (a built-in page, listed and ordered like Vacuums): each machine's card with its controls (power, start, cycle, temperature, spin, dry, options and timing, found on the machine or picked in Accessories), This Load, This Week and Last Loads. **Laundry notifications** (Is Done, Needs Help, Starts), and Laundry on an Apple HomeView.
- **A Water page with Flowprint:** the day by kind, Where It Went, fixtures by room, leak checks, Running Now, and Teach Flowprint for the uses it hasn't placed yet.
- **The family calendar:** people by keyword with their Home Assistant pictures, Week in columns, People and 4 Days views, chores and glyphs, and family blocks (Meals, Countdowns, Chores). Show On Main Calendar per keyword. Chores can be ticked off from a wall tablet.
- **Upright wall tablets** (1080 x 1920): a calendar-forward screen, the band at the top or the bottom, and the controls where a hand reaches. Music's player with its search and Plays on, Security's keypad, Energy's range bar and the tab bar's Back all sit at the foot. Home Grid goes up to seven rows. Wider upright screens take the iPad's page layouts.
- **Cameras page:** a summary row, names and detection badges on the tiles, and a camera's light and lock in its sheet.
- **The iPhone and CarPlay app's routes:** cameras, TV remotes, calendar, weather, timers, people, timeline, alerts, vacuums, laundry and vacuum history, energy's week and month, Flowprint's fixtures and Device Care's low batteries.
- **Sleep Screen powers a Mantel for Android tablet's display itself**, with no Home Assistant device for it.
- **Remove Tablet signs its devices out**, and Wall Tablets' Signed In, Not on a Tablet gets Sign Out All.
- **The Timeline can be placed in the Menu** (Top of Menu, Categories, Not in Menu).

**Changed**
- Music: the Library buttons come first; where the music comes from names the sending speaker; an AirPlay group plays as one session, and a library pick is one request for all its rooms.
- HomeView: Lights and Climate show a glance on top with Home pills; Power's levels are long sliders; a scrolled page keeps its place.
- The band's Now Playing has a bigger cover; the band's clock stays within its room at any Scale; the Clock block can be placed as you like it.
- Flat looks: Landscapes and Photos fade as a page swipes; speaker pills keep a hairline edge.

**Fixed**
- A page no longer moves after it lands from a swipe (Energy's bar, Security's keypad, Home and its band, Weather, No Header pages).
- Live TV's looks keep the sound with the picture.
- The clock faces fit a portrait screen; the Calendar fits again after a swipe back.
- Registry overlays no longer cause a registry change every five minutes; a new entity no longer stalls the Timeline.
