# Changelog

All notable changes to Mantel are listed here. Versions follow [semantic versioning](https://semver.org); the Home Assistant App, the Docker images and the Python package share one version number.

## Unreleased

**Added**
- **Notifications that fill an Apple HomeView:** each notification has AirPlay Screens on its page in Settings → Notifications, a switch for each paired screen, all off at first. When it goes off it takes the whole screen: a camera's shows a photo at once and then plays live with sound (LIVE comes up with it), 30 seconds in all, over its words (another camera that goes off meanwhile joins it, up to four at once, and each leaves 30 seconds after it last went off while the rest grow into its place), any other shows for 10 seconds, and smoke, carbon monoxide, a leak or the alarm (while Important) turns the screen red with an alarm sound for a minute. The notification's own rules count here too: how often, only when home, Mute 1 Hour, and Do Not Disturb unless it is Important. A screen playing music or Live TV is left alone, except by an emergency. Test on These Screens shows it on them alone, with no phone or other screen hearing of it.
- **Camera Sound**, in Live TV → AirPlay Screens: how loud a camera is when its notification fills an Apple HomeView, Off, Low, Medium or Full. Low to begin with: on several screens at once, full was loud. A HomeView's own volume stays as it is, and so do the chime, an emergency's alarm and Live TV.
- **Walk-in slides on an Apple HomeView:** the weather, the days until what's next, or today's Energy Rings, for 15 seconds as you walk into a room that was empty, then the HomeView's own face again. Each screen has its own in Live TV → AirPlay Screens → Walk-In Slides, off at first: which slides, the room's sensor, how often, how long and between what hours. The slides take turns across the whole house, so the next room you walk into shows another one. Nothing shows over music, Live TV, a camera or a notification, or during Do Not Disturb, and closing a slide stops them there for an hour.
- **An assistant can set up notifications and walk-in slides:** nine new tools list, add, change, remove and test them, choose the AirPlay screens each one fills, and say what each screen shows and why it was left alone. Each change is planned first and answers how to undo it.

**Fixed**
- **A washer-dryer is Done once a load.** One that weighs the load, senses the dirt or cleans its filter between its steps (Samsung's) read as finished at each of them: a "Washer is done" in the middle of the wash and another before the drying, and its card said Done. A washer that says it is active now counts as running whatever its step is called, and one that drops off the network in the middle of a load is offline, not done. A washer with a word for finished is Done only when it says it, so a load started and stopped again isn't.
- **What Mantel AirPlays to an Apple HomeView no longer shows as music.** Live TV, a camera, a notification or a walk-in slide on a HomeView read as "Safari" playing on the music players, the screensaver, the rooms and Music Is Playing rules. Music and AirPlay from your own devices show as before. Needs Music Assistant connected to Mantel.
- **AirPlay Screens lists the HomeViews and Apple TVs on your network** in Docker and on the LXC, so one is paired without typing its address. The service that looks for them had nowhere to write its list; it now has a small volume of its own, `mantel-found`, which Mantel only reads.
- **Home Assistant's Spook no longer reports `input_number.tablet_room_idle_default` as gone:** Mantel lets go of the idle return's old house-wide helper once at start-up (a version in the settings history), so a link that ends never hands it back to HK Frontend.

## 0.1.172 - 2026-12-10

**Added**
- **A Mantel for Android tablet's ESPHome details in Mantel Settings:** its Advanced page has In Home Assistant, with the tablet's address, port and encryption key and Copy the Key, for adding it to Home Assistant's ESPHome integration. Needs Mantel for Android 0.1.20.
- **A Photo background from Mantel Photos:** Settings → Background → Photo can be one of an album's photos, or Follow the Screensaver: the photo the screensaver was showing when the screen woke.
- **Show When: The Dishwasher Is Running**, a Home Grid rule condition, so a House Status block can show the Dishwasher block while it runs.
- **The Apple TV app shows a camera live** when its video comes through Mantel.

**Changed**
- **Screens start sooner and do much less at rest, most on a slow wall tablet.** A screen with a Side Pane draws its first page sooner and its longest stall at start is about a third as long, because the pane, the dishwasher, the calendars and the room blocks no longer look through every entity in the house each time they are asked. Each card works again only when something it shows has changed, the pages beside the one shown are kept ready, a swipe lands with less layout, and the Home sheet makes only what is near the screen. On a slow wall tablet the work at rest is about a third lower. The sky's pictures and the icons are kept between loads instead of being asked for again each time. Nothing looks or moves differently.
- **Moving skies and Flat's seasonal snow cost less:** in Chrome and Android a moving sky is drawn again only once it has moved about a pixel, and the snow falls in 20 steps a second.
- **A Mantel for Android tablet is ready before the finger:** the page asks the app to run at full speed when someone is about to use the screen. Needs Mantel for Android 0.1.28.
- **Live cameras stream only while they are on the screen**, and let go a few seconds after they leave it; on Android they start and close one at a time.
- **go2rtc's WebRTC listens on UDP only** (port 8555/udp): its TCP listener could crash go2rtc when many streams started and stopped at once.
- **Mantel reconnects to Home Assistant sooner** after Home Assistant restarts.
- **The Home sheet held upright** leaves room above and below it to tap out of it.

**Fixed**
- **Live TV played to an Apple HomeView over AirPlay no longer stops when Home Assistant's registries change** (a helper added, an integration reloaded): Mantel paused for about two seconds at each change, long enough for the HomeView to give up. It is now about a tenth of a second.
- **Wall Tablets' Scheduled Restart, Alerts and Restart All work.** They waited on a switch Mantel's Features page has no row for, so on a Mantel that never imported it from Home Assistant they showed on and did nothing. The Scheduled Restart now also restarts a Mantel for Android tablet that has no ESPHome device in Home Assistant, through the app itself: its cache cleared, then the app restarted.
- **A wall tablet no longer holds on to the pages it has left.** Moving between pages by the tab bar kept each page it left in memory, with a timer of the sky's still running for some, for as long as the screen ran; a long session now levels off.
- **A Swipe block turns its page from anywhere on it,** including a list that scrolls up and down (House Status's rows, the Music block's covers).
- **Side Pane:** Up Next stays where it was scrolled, and a volume change while the music briefly gives no answer sets the whole group, not only its leader.
- **Screensaver:** a forecast no longer covers a music slide already showing, and Follow the Screensaver finds a photo after a music slide.
- **A live camera's tile shows its still until the video starts,** not a gray play button.
- **The timer ring no longer slows the first touch after a page loads.**
- **The Calendar page no longer downloads people's portraits again every minute.**

## 0.1.171 - 2026-12-01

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

## 0.1.170 - 2026-11-25

**Changed**
- **New designs for every Home Grid block**, all drawn from one kit: Home and Room (from Wide up, the top of Apple's Home app, with glass buttons over the picture), People (a cluster of faces), Calendar (the month on Large, the month and the day on Extra Large), On Now, Recent, House Status, Laundry, Doors & Locks, Weather, Clock (Extra Extra Large with the calendar), Thermostat Extra Large, and Battery and Energy Rings. Card Design is no longer a setting.
- **Live TV shows each channel's show** with its art at every size, and the channel's logo as a small mark on the picture.
- **The Pages screen scrolls up and down**, keeps the sky it blurs, and lines widgets up with the icons. **Everything** on a screen with no menu opens the Pages screen.
- **The Music sheet is wider and taller.**
- **The tab bar matches its screen's glass**: on a Clear, Tinted or Frosted screen, a Same as Screen bar wears the same surface as the cards (it was blurred, near-black, or a solid gray). Clear is now a Tab Bar Glass choice of its own, and every glass bar marks the page you're on with a white pill.
- **The regular glass tab bar looks like Bright Glass inside**: a lighter, brighter inside and a solid white highlight on the page you're on, with its own blur and soft edge.
- **A Small, Wide or Tall thermostat in Auto lets you pick Heat or Cool**, as Large does: tap a temperature to pick it (a dot appears under it), and the arrows change only that one. They used to move both together.
- **Every card's text now has the same soft glow behind it**, so words read the same over the sky or a background whatever the card. Before, some cards had it and others didn't. Dark words on a white tile or button never have it, and Flat has none. **Text Glow** (Appearance → Advanced, on by default; a screen can choose its own) turns it off.

**Fixed**
- **Now Playing's Background works again** (Blurred Album or Card).
- **An Apple TV that still says paused behind a TV that is off counts as asleep.**
- **The Side Pane stays with its page through a fast swipe**, and no bare sky flashes between Home and the Pages screen.
- **The Intercom sheet's talk side keeps its place** in every state.
- **Tab Bar Dim's "Dim Same as the Glass" switch stays off when you turn it off**, so its slider appears. It sprang back on.
- **A Bright Glass tab bar on a Clear Glass screen no longer blurs live** when Bars & Side Pane is Pre-rendered: it wears the pre-rendered picture like the rest of the bars, so falling leaves and rain no longer move behind it.
- **The glow behind card text no longer shows a hard-edged band** under names, states and labels. The glow is now tighter, so it fits inside each line of text instead of being cut off at its edge.
- **A pop-up menu in Settings on an iPad closes once you pick.** After a choice that redraws the page (a wall tablet's Renderer, say), the menu used to stay on screen: a pick in it did nothing, and the next tap anywhere only closed it, so a switch tapped then didn't change. An open menu also keeps working while a Wall Tablets page refreshes under it.
- **An Intercom message plays in step in every room, even when rooms have different volumes.** Rooms at different Intercom volumes used to play as separate groups, a few seconds apart. They now play as one group, each at its own volume.
- **An Intercom message over music from Siri, the Music app or a HomeView plays in step.** Each room playing that music used to start the message on its own, seconds apart. Those rooms now join the message's group, like idle rooms. With ma-airplay-groups 0.3.16 or later, the music no longer jumps to the announcement volume before the message.

**Added**
- **Live TV on an Apple HomeView or another AirPlay screen**: pair it under Live TV → AirPlay Screens, then **Play On** in the player sends the channel there. A paused show ends once nobody is watching its stream.
- **Live TV plays in Apple's own player in Safari** (iPhone, iPad, HomeView: full screen, picture in picture); other browsers keep the low-delay player. A channel opens from its address.
- **For the Mantel iPhone app**: its widgets read Mantel (accessories, Energy and Power, Energy Rings, Laundry, Live TV, a reading's graph), and the phone can play as a Music Assistant speaker for CarPlay and a HomeView.
- **Opens On** (Settings → Pages Screen): a screen can open on its Pages screen instead of Home. That page is then the screen's Home: Back, the idle return and every way Home land there.
- **Apple HomeView**: Mantel in a HomeView's Safari is laid out like a large iPhone, kept clear of Safari's buttons, with a Square grid's bottom corners following the display's and the Apps page's icons three across.
- **Sheets side by side on a short screen** (a HomeView, a phone on its side): the main control on the left, everything else beside it, with Now Playing and the speaker picker laid out the same way.
- **Home and Room: a Background option**, Apple's soft wallpapers or None.
- **Camera: Live or Snapshots**, and Cameras as a mosaic.
- **Side Pane Section Headings** for the screensaver's pane, apart from the Dashboard's.
- **Tab Bar Dim** (Appearance → Advanced): Same as the Glass by default, or a slider up to 60 % to darken the tab bar in any style.

## 0.1.169 - 2026-11-21

**Changed**
- **Appearance, Background and the Screensaver are simpler to find your way around.** A screen's page now has the same Look & Feel rows as the sidebar (Appearance, Background, Menu & Navigation, Side Pane, Now Playing, Screensaver), and each row says **Same as All Screens** or **Just This Screen**. Appearance opens with a Look, then Style: Glass (Clear, Blurred or Bright), Frosted, Tinted or Flat, then Color, Tiles, Motion and Advanced. Background is one page in every style, and Flat can now use the Live Sky or a Wallpaper too. A photo's treatments are on one Adjust Photo page. A screen's screensaver follows All Screens row by row, with its switch at the top.
- **The TV block and sheet are redesigned**: the remote comes first, and the open app's own icon is the picture (most TV apps send no artwork).
- **HelperPod**, the HomePod timer reader, is named as such in Connections and pairs with the 6-digit code it shows.

**Added**
- **Bars & Side Pane** (Appearance → Advanced): in Clear Glass, or Blurred and Bright glass drawn Each Card, the tab bar, a docked menu and the Side Pane can use Pre-rendered's picture of the background instead of blurring it live. It's lighter on a wall tablet, and the cards stay as they are.
- **Pair This Tablet With a Code** on the sign-in page, for a kiosk browser with no address bar (Kiosk Satellite).
- **Music AirPlayed to several HomePods from another device** shows as one group with its cover, and its progress bar comes from the song found for the cover.
- **Mantel for Android**: a wall tablet's AirPlay name can be changed in Wall Tablets.
- **Room card pop-ups** have the same Sheet appearance options as Home cards. Both offer Light, Dark, or Same as Screen when Flat is selected.
- **Flat can switch between Light and Dark automatically** at sunrise and sunset. An optional Night Mode entity can control it instead. Auto also gives custom background colors darker nighttime shades.
- **Seasonal Effects** adds autumn leaves, winter snowflakes and spring petals to dashboard backgrounds, including photos and landscapes. It can run with Seasonal Decorations off.

**Fixed**
- **Falling autumn leaves stay on Home**, including when Apps and Weather use Live Sky.
- **Apple TV remote volume buttons** fit in a compact row below the remote. The **Intercom** places room selection beside the talk button whenever the sheet is wide enough.
- **The tab bar blends its pre-rendered backgrounds during a swipe** once both pages have been seen. On a first visit, it fades to the new blur when ready. The icons ease into the destination accent as the highlight moves.
- **A Room block's temperature** is the area's own sensor (Home Assistant's Settings → Areas), then its thermostats and other temperature sensors, never a diagnostic chip such as a leak sensor's.
- **The Laundry block lost its power reading** on a screen showing only what its cards use: it now keeps the laundry circuit's watts.
- **Pre-rendered glass**: a paged block or a sideways row inside a Home Grid now uses the picture on every device, instead of blurring live everywhere but Android.
- **Repairs counted Mantel's own Home Assistant account** as an administrator who can't save HK settings. It no longer does.
- **The screensaver beside the Side Pane**: the Christmas tree stands in front of the window again, and the slide corner fades in where it stays, never dropping to the bottom.
- **Wall Tablets**: the When Nobody's Using It timeline is one bar, square where its parts meet, and a Mantel for Android tablet's last command no longer appears as a row of its own.
- **The Cameras page lost its cameras after a while** (and any page that lists the house's things could lose some): a settings change built the screen again from only the states its cards were reading by then, so the Cameras page listed just the cameras something else on the screen showed -- often only the first. The screen is now built again from the whole house.

## 0.1.168 - 2026-11-15

**Fixed**
- **The Side Pane's calendar could stay on "Reading the calendars…"**: a read that got no answer (or failed) was asked again only at the pane's next draw, and a quiet pane is drawn only when something it shows changes. It now asks again by itself after 30 seconds until the events come.
- **In Flat a page swipe didn't fade the background**: each page's own ground (its accent's tint, or a chosen color) was painted for the next page with the colors of the page you were on, so the fade went from one color to the same color and the new one cut in as it landed. The next page's ground now fades in with the finger, as in the other looks.
- **In Flat a swipe to the Pages screen could show a blurred background that popped away as it landed**: the swipe could draw the Pages screen's blur from an answer it got before the screen turned Flat or had drawn. Flat now has no blur there at all -- not in a swipe, not behind the Rooms folder, not behind an open folder.
- **In Flat Light each speaker's glyph sat in a gray square** in the Music page's Speakers panel: Light still painted the well the panel dropped when it went the AirPlay way. The glyphs stand bare now, as in every other look.
- **The screensaver wears no Appearance**: under Flat it put Flat's ground behind everything and changed its own options -- photos weren't drawn (a Flat Light screen showed white words on a light ground), the clock was Classic on black, the forecast had no sky and nothing faded. It is now the same in every look; Motion still decides what moves on it.

## 0.1.167 - 2026-11-15

**Added**
- **A new version of Mantel for Android, uploaded in Mantel Settings and sent to the tablets one test tablet first** (Wall Tablets → Mantel for Android Updates): download the APK from the app's GitHub releases and upload it. Mantel checks it's the same app, newer than the tablets' and signed by the same key, so a wrong file is refused before any tablet tries it. The chosen test tablet installs it at once; once its app is back on the new version, every other tablet updates (one that's off takes it within an hour of coming back). Each tablet shows Updated or Failed with the reason -- the download, or Android's own -- and a tablet not back on the new version within 10 minutes has failed. A failed test goes no further. Stop takes the offer back. Needs Mantel for Android 0.1.16 for Android's reasons; an older app's failure shows as not coming back in time.
- **Notifications on the Apple TVs** (phase 31, docs/phase31/PLAN.md): a notification can show in the corner of every Apple TV, as a picture Mantel draws for it -- its glyph, its words, its room and time, in one of three looks (Color, the default; Black; Glass), or the doorbell's own snapshot. HomeKit shows it, through a camera Mantel Link adds to Home Assistant's HomeKit Bridge (Mantel Settings → Apple TV → Add to HomeKit, then the code scanned in the Home app). Drawn with the home's own SF Pro and SF Symbols from Your Files, else Inter (bundled, SIL Open Font License) and Mantel's own glyphs; a light color is darkened until white type reads on it. Off until turned on, and each notification only when its own Apple TV switch is (Notifications → the notification → Apple TV). Needs Mantel Link with the same release. Two new dependencies: `resvg_py` (draws the picture) and `fonttools`.

**Changed**
- **Settings look and work like iOS 26's Settings** (phase 32): rounder cards, taller rows, Title Case group headers, capsule controls; on an iPad a sidebar in groups (Screens, Look & Feel, Home, Devices, Alerts & Activity, Household and more) with the page you're on as a gray pill, and a setup checklist in one place. Every page was reworked in the same shape -- a screen's page, Background, the Screensaver, the Pages' own pages, Wall Tablets (the same groups for every kiosk app), Timeline, Intercom, About, Backups, Your Files, Connections -- with one- or two-sentence footers, a value that follows All Screens shown as that value in gray, and red actions alone at the end. People, Roles, Me and a wall tablet's What It Can Do share one Access page: what a role allows by area, the grants that add or take away, and their rooms. A switch slides once instead of redrawing the page three times, and Accessories draws in about a third of the time on a large house.

**Fixed**
- **The confirm and choose pop-ups (Turn Off on the Power page, Play On and the like) were dark in Flat Light, with dark words on them**: they follow the theme now -- white with dark words and Apple's blue and red in Light; Dark and the Glass looks keep the alert gray.
- **A long song title in a Large or Extra Large Now Playing block slid over the cover** as it drifted: it now disappears at the gap beside the cover. Every look did it; Flat showed it most.
- **The Side Pane stayed dark in Flat Light**, and its clock, temperature and calendar were dark ink on it. It is now light in Flat Light (the docked menu's ivory) and dark in Flat Dark; with a song's cover behind it, it is a dark media surface in both, as the Music page's Now Playing is.
- **A HomePod's leftover AirPlay session showed as paused music** on every screen after Music Assistant restarted mid-song. A paused, untitled AirPlay session with no artist is no longer music.
- **Two next-alarm sensors for each HomePod in Home Assistant**: with HomePod Helper 2.1.1 publishing each HomePod's alarms over MQTT itself, Mantel publishes none and withdraws its own, so the Helper's sensor keeps the plain name.
- **A notification on a sensor whose state is words could only go off when it Changes**: a mailbox's status ("Mail Likely Delivered"), an enum sensor or a select had no way to say which value. Goes Off When now offers Changes To each value the accessory is known to take (its options, else its state now) and Changes To Another Value…, a box to type one exactly as Home Assistant shows it; a typed one is kept among the choices.
- **Settings' switches jumped back for seconds**: a feature's change (a notification's Important or Wakes the Screen, Stays On Screen, Do Not Disturb, any option of Notifications or Energy) is saved by reloading the feature on the server, a few seconds on a large house, and the page redrew its old copy meanwhile, so a switch flipped back and then over again with the answer. The change now shows at once and the save goes on behind it; a refused one reads the page again. The same on a tablet's Mantel for Android controls (Kiosk Mode, Keep Awake and the rest jumped straight back, and the whole group left the page after every change) and on the Apple TV page, whose list now names each category (Doors, Leaks) rather than "Each one's name", grouped as Notifications has them.
- **A restart of Mantel took every wall tablet off its screensaver**: as each page reconnected, Mantel told it every screen's screensaver and black-screen state, and a Mantel just started holds "off" for all of them without having heard from any page -- so every tablet showing its screensaver went to its dashboard (and one on HK's own black would have lit). A connecting page is now told only what Mantel has heard or set since it started.
- **A HomePod timer rang on its HomePod alone**, though General → Timers → Also Play In says its speakers play every timer. While a HomePod timer rings, those speakers ring too now, every 20 s for Ring For, as for Mantel's own timers -- never the speaker in the HomePod's own room (it rings there by itself), and no tablet makes a sound. Stopping it on the HomePod, with Siri or with Stop on a screen stops them.
- **Pre-rendered glass drew a box over the Home Grid on an Android tablet**: Android's WebView drew the glass picture (a background pinned to the screen) past the cards' cut-outs in a block of the grid, so the gaps between blocks showed the blurred picture where the wallpaper belongs. On Android the picture is now placed by hand, a plain background cut to the cards like the rest.
- **The Laundry and Vacuum drawings and the Power page's moving light ignored the screen's Animations switch**: they stood still only for the system's Reduce Motion or Flat. Now Sky / Background → Animations off stills them too, as it does a fan's spinning glyph -- on a slow wall tablet any motion costs (on the Kitchen's, each frame drawn is about 85 ms of its processors, so one turning drum kept 1.7 cores busy).
- **A screen with the weather on its screensaver or Side Pane took every update in the house**: the weather's readings looked for an air-quality sensor by reading every sensor, and a screen keeps every state it has read. The Kitchen's screen kept all 4,566 entities, and each power meter's tick redrew the page (about 47 ms of a slow tablet's time, twice a second). The look no longer counts as the screen's need (`hkShell.unrecorded`); the sensor it finds still does. The Kitchen's screen keeps 315 entities, and takes 7 updates in 30 s instead of 60.
- **A moving wallpaper drew every frame anyway**: its motion steps a few times a second, but as an animation of a number it was the page's own, and Chromium ran it every frame -- 60 frames a second drawn, each glass card blurred again, for 4 to 10 that moved it. The animation is paused now and a timer sets it at each of its steps, so a frame is drawn only when the picture moves: it looks and stops as before. The Kitchen's page at rest went from 0.96 cores to 0.80.
- **Two room tiles on one screen sorted the house on every update**: a room tile asks which accessories its room has by having the room page's builder sort the whole house, and the answer was kept for one room at a time, so two tiles took turns throwing the other's away. Each room's answer is kept now, until the registry or the settings change (on the Kitchen's tablet, about a quarter of a second of every four page swipes).
- **A page swipe's landing does a little less**: the swipe read the window's size between its writes as it placed the pages beside the one shown (on Android's WebView that lays the page out first), the Side Pane measured the tab bar's height again at every page change, and the tab bar wrote More's and the rooms' lists anew whenever the page's width changed (Home with its Side Pane, the next page without), 62 buttons with their icons. The window's size is the one the cards keep, the bar's height is measured again only when it or the window changes, and a list the same as before is left alone. On the Kitchen's tablet the longest landing frames went from about 415 ms to 395; the rest is the page's own style and layout, worked out more than once in a landing (each module reads after another has written).
- **Pre-rendered glass on an Android tablet frosted the whole screen**, not only the cards: its picture hung on each glass layer as a fixed child, which Android's WebView doesn't clip to the layer's shape. The picture is the layer's own fixed background now (Kiosk Satellite's tablets too).
- **A screen whose chips look for their accessories themselves kept every binary sensor in the house**: before Mantel has told a screen what each Status Chip counts (or when it can't), the chip row finds them by reading every entity's device class, and those reads counted as the screen's need, so a generated screen took every update of every sensor (on a copy of a house: 1,332 states held, 797 now). The search no longer counts; what the chips count still does.
- **A screen with a room tile took every update in the house**: a page keeps only the states its screen reads, but a room tile asked for its room's accessories by having the room page's builder sort every entity in the house by room, and every one of those reads counted. The Loft's screen kept all 4,602 entities and copied them on every update, about three and a half a second. Neither the sort nor what it asked for and the page lacked counts as the screen's need now (a page that has narrowed asks again for a state it misses, and the sort missed every entity it no longer held); the room's own accessories still count. The Loft's screen keeps 288 entities.
- **A wall tablet does less while its screen is dark**: the page stays live with the display off now, and it redrew the page shown and the Side Pane for every Home Assistant update behind the black (about a quarter of a core all night on the Loft). Under any black the page and the Side Pane follow the house every ten seconds, and the black lifting brings them up to date at once. On the Loft the app and its WebView went from about 0.25 of a core to 0.15 while dark.
- **A page that was frozen for a while reconnects at once**: a page Chromium froze (hidden for a minute) worked through what had piled up on its socket when it came back, then found the socket dead and reconnected, about 2.5 s on a wall tablet before Mantel's newest word reached it. A page resumed after 20 s or more lets that socket go and opens a fresh one straight away.
- **The Cameras page's live cameras stay asleep under the black**: the tablet's screen switching back on while the black was still up woke them behind it (one flag stood for both the black and the screen being off).
- **The Side Pane's camera costs a wall tablet far less**: its still loaded every ten seconds even with the screen black or the screensaver up, downloaded each picture two or three times (Mantel sends camera pictures "no-store", so the hidden load and the shown picture each fetched it), and a Direct camera (Protect's snapshot, or a camera's own snapshot URL) sent its whole frame -- 1600 x 1200 to a 480 x 270 tile. Now it rests while nobody can see it and takes a fresh one as the screen comes back, downloads each still once, and Mantel shrinks a Direct camera's still to the size asked (covering it, never enlarging), as go2rtc's frame and Home Assistant already did.
- **The tab bar, the menu and the Side Pane stop measuring the window on every page change**: the window's size is read once until it changes (hkCards.winSize), and the menu's content edge isn't measured where the page's own body is the panel. On the Loft their page-change work fell from about 140 ms of each 2.3 s swipe to about 26; the browser's own layout and drawing are now most of what a landing costs.
- **A wall tablet spends far less time on Home Assistant's updates**: on every update, Laundry, the TV sets, the room tiles, the Home block and the scenes chip counted every entity in the house, and every card asked the window's width (the phone check, the safe area), which on Android's WebView lays the page out first. The count is taken once per update and the width comes from a media query or the last resize: on the Loft, applying the updates during swipes took 111 ms of every 2.3 s instead of 279. The tab bar also measures its tabs once, not at every swipe and landing.
- **A page swipe's landing does less work**: the docked bar, the tab bar and a Calendar page put beside the next one each measured the page straight after another part had changed it, a full layout each time. Measured once per landing now, with every reading before a write: about half the forced layout of a landing in a headless browser at a tablet's speed. On the Loft, quick swipes in a row turned 29 of 30 before and after; the rest of its long frames are the Home page's own drawing.
- **A HomePod timer that went off looked restarted**: while a HomePod rings, the Home app shows its timer back at its full length, and Mantel moved the Home Assistant timer to it. Now a ringing HomePod timer keeps its end (its Home Assistant timer finishes on time), and every screen shows Time's Up for it, "Ringing on the Kitchen HomePod.", with Stop (no sound from the screens, no +1 Min); its card and sheet say Done with Stop. Needs the HomePod timer reader of 2026-11-13 (its `ringing` and `id`).
- **HomePod timers logged an error at every start**: the first look at the reader came before Mantel's web session was ready.
- **A moving wallpaper no longer costs a page its GPU memory**: the drift, sway, breath or turn of a drawn wallpaper was a moving layer, and everything over it in the sky (its grain and scrim) and the page above each needed a full-screen layer of its own. In the car, Home took 183 MB of tiles with Shards drifting and 74 MB still, and when the car ran short Chromium left the glass's cut-outs undrawn (a frosted box over the empty cell beside the cards, and around the Weather card) and at worst whole cards and the tab bar. The motion is now a number the picture's transform is worked out from, drawn into the sky's own layer a few times a second: it looks and stops as before, Home takes 83 MB, and on the Loft the page's frame rate and processor use are unchanged.
- **The Intercom sheet changed size**: it was the one detail sheet as tall as its content, so it grew and shrank between Message and Live and came out a different height on a wall tablet, an iPad and a desktop. It now has the height every sheet has (680 px on a tablet): the talk button on the left, the rooms panel the sheet's full height on the right, its rooms scrolling inside it under To and the groups. A phone still stacks them.
- **Pre-rendered glass changed twice at a page change**: with a moving wallpaper, the page's remembered picture went on and a fresh one faded in 0.1-0.3 s later. A remembered picture under 10 s old now stays until the next repaint on the usual 2 s rhythm; an older one, or a changed sky, is painted again at once.
- **A page swipe sometimes sprang back on a wall tablet**: Android places a moving finger a little past where it stops, and the lift then reports it back where it is -- a few px the other way in the last moment, which read as a flick back, so a full swipe went back to the page it left (about one in four on the Loft). That last step back is no longer counted when the swipe's speed is measured; a real flick back still is.
- **Pre-rendered glass flickered on the tab bar at every page change**: it took the last page's picture off as the address changed, while that page was still on screen for another 0.1-0.2 s, then put on the next page's remembered picture, then snapped to a fresh one. The glass now follows the sky on screen, as Shared Layer's blur does: the last page's picture until the sky cuts, the next page's in that same frame, and a fresh paint fades in, the sliding tab bar too. A sky coming back to a page it had settled on before says so, and a page change ends a repaint's fade still drawing the last page.
- **Pre-rendered glass showed the last page's blur on the next one**: at a page change the cards, the tab bar and a Side Pane kept the page just left's picture until the new page's was painted, then faded across (on the Loft: Home's warm glass on Security's cards for up to 350 ms and on its tab bar for 0.7 s, Security's on the Side Pane coming back to Home). Now a picture is worn only while the address, the sky and the picture all name the same page; until then the glass blurs live, as Shared Layer does, and the page's own picture goes on everywhere in one frame.
- **A screen subscribed to the whole house when it showed a laundry tile or chip**: Laundry's search for the washer and dryer read every entity, and a screen keeps every state it has read, so it took every update of every entity in the house (the Loft: 4,518, about 5 a second). The search no longer counts as the screen's need (`hkShell.unrecorded`); what it finds is kept as before.
- **A wall tablet woke onto black after its connection dropped**: when a page subscribes to the screens' feed, Mantel now tells it every screen's black and photos, on or off. Only the "on"s were sent before, but a page that reconnects keeps its last states, so a wake's "black off" lost with a dropped socket never came again, and the screen stayed lit onto HK's black until the next sleep (the Loft, a minute and a half).

**Changed**
- **A moving wallpaper costs a wall tablet far less**: the whole picture's drift, sway or turn now steps a few times a second (4 / 6 / 10 for Slow / Medium / Fast) rather than every frame. It reads the same (a step moves it under a pixel), but each frame it moved, every glass card over it blurred it again: a wall tablet's page at rest went from 1.6 cores to 0.9. A motion theme's own layers keep every frame.
- **Mantel for Android is a Kiosk App** in a wall tablet's Setup: picked by itself for a tablet that runs it (its Home Assistant device says so), driven by Sleep Screen like Kiosk Satellite, without Kiosk Satellite's own screensaver check or Direct Connection.

**Added**
- **All Tablets for Mantel for Android**: Wall Tablets has the settings every tablet running the app is sent -- Kiosk Mode, Keep Awake, Keep Screen On, Adaptive Brightness, Scale, Renderer, Resolution and AirPlay -- each left to the tablets until chosen. A tablet's own page can still choose its own (This Tablet's Own lists them, with a way back to All Tablets'). Mantel sends each app what differs within a minute of its status. And Check for Updates on All Tablets asks every app at once.
- **Graphics for a wall tablet running Mantel for Android**: Mantel Settings → the tablet → Graphics sets the tablet's renderer (Android's default or OpenGL, which draws a page swipe in about half the time on the slowest tablet measured and which Android forgets at every restart: the app sets it again) and its resolution (the panel's own, 83 % or 67 %, stretched to the screen with the layout kept). The app does it through its own adb, paired once with the code Android shows under Wireless debugging → Pair device with pairing code.
- **Sky Drawn by the App** (phase 29): a wall tablet running Mantel for Android can have the app draw its sky -- every sky, busy or calm, moving or still, a drawn wallpaper -- under a see-through page at 30 frames a second: about half the work for the tablet while the sky moves. The page keeps a sky the app can't play, and the sky while anything else on the page moves every frame. On such a tablet the glass, the tab bar, the menu, the Side Pane and the sheets always wear a still frost picture of the sky. Per tablet, off until turned on: Mantel Settings → Wall Tablets → the tablet → Mantel for Android → Sky Drawn by the App (Mantel for Android 0.1.11 or later).
- **AirPlay to a wall tablet** (phase 30, docs/phase30/PLAN.md; needs Mantel for Android with AirPlay): Mantel Settings → Wall Tablets → the tablet → Mantel for Android → **AirPlay** (and the app's `switch.<tablet>_airplay` in Home Assistant), off on every tablet until switched on. The tablet is then an AirPlay receiver under its own name: an iPhone, iPad or Mac mirrors its screen to it (over the page, full screen, until the sender stops), sends it a video (YouTube's AirPlay button; not protected video) or plays sound to it, each of the three a switch. A mirror or a video wakes the screen and keeps it on: Sleep Screen leaves the tablet alone as it does when another app is in front (the app's `sensor.<tablet>_airplay_state`: Idle, Mirroring, Playing Video, Playing Audio). The tablet can't be grouped with HomePods (AirPlay 2's grouping needs ports an app can't open).
- **Screen Rotation for Mantel for Android** (Mantel Settings → Wall Tablets → the tablet → Mantel for Android, and the app's own `screen_rotation` in Home Assistant): Automatic, or Android's 0°/90°/180°/270°, set by the app at every start. Android 16 ignores an app's own landscape on a tablet, and a wall tablet's sensor gives auto-rotate nothing to turn by: the Loft came back from an app update in portrait. The app needs Android's "Modify system settings", given once at the tablet (it opens that screen when it's missing).
- **HomePod timers** (phase 28, docs/phase28/HOMEPOD-TIMERS.md): a timer set with Siri on a HomePod shows on the Timer slide, the Timers page and its sheet beside Mantel's own, with the same last minute and settings, the HomePod's glyph and where it rings; Pause, Resume and Cancel reach the HomePod. Mantel reads them from the **HomePod timer reader** (a macOS virtual machine that reads the Home app), set up in Mantel Settings → Connections → HomePod Timer Reader, and mirrors each as a Home Assistant timer (`timer.hk_homepod_<n>`), so cards and automations see an ordinary timer. A HomePod rings its own: Mantel never does. While the reader is broken or silent for two minutes the screens say "HomePod timers unavailable" (never "no timers"), and after ten an alert goes out (`homepod.lost`). Settings → Pages → Timers shows the reader and matches each Home app room to a room here. The HomePods' alarms are listed under Running on the Timers page (time, label, HomePod and room, repeat, a switch; Edit → Delete asks first), and reach Home Assistant through Mantel Link: a timestamp sensor per HomePod with its next alarm.
- **The Home block's sheet can have its own look**: Home Grid → the Home block → **Sheet**: Same as Screen (the default), Flat, Glass, Frosted or Tinted, the screen looks of those names worn by that sheet alone. Flat is the lightest for a wall tablet: an opaque sheet, every card in it Flat, nothing blurred and nothing moving, in the screen's Flat theme. Glass, Frosted and Tinted blur the sheet and nothing else (not the status chips, not a card on the screen's shared blur), each card in its look's own plate. A Flat screen's sheet stays Flat. A block saved with the first form's Solid is Flat.
- **Pair a tablet app with a code** (phase 26, docs/phase26/ANDROID-APP.md): Mantel Settings → All Screens → Wall Tablets → the tablet → **Pair a Tablet App…** makes a one-time code (8 letters and digits, 10 minutes). On the tablet, Mantel for Android's setup (or `/device/claim` in any browser) takes it, on the home network only, and that browser becomes the tablet: nobody's password is typed on it. Audited as the person who made the code.
- **Mantel for Android's updates**: an enrolled tablet's app reads `/apps/android/latest.json` and its APK from Mantel's data folder (`android/`), on the home network.
- **What's on a tablet's screen, in Mantel Settings**: Wall Tablets → the tablet → What's on the Screen takes a picture of a Mantel for Android tablet's screen when asked (home network, Owners and Admins, audited, kept in memory only).
- **A tablet running Mantel for Android, managed from Mantel Settings** (Wall Tablets → the tablet → Mantel for Android, on the home network): its status, Screen, Brightness, Black Curtain, Kiosk Mode, Reload, Clear Cache, Restart, Check for an Update and its menu PIN. Mantel reaches the app through the page the tablet has open (no port on the tablet, no password of its own); each change is audited and needs house commands on. Its Direct Connection group is left out for such a tablet.
- **Mantel for Android counts as the kiosk app**: Sleep Screen and the tablet alerts take its package in front as the kiosk's, as they do Kiosk Satellite's.

**Changed**
- **The last old module path is gone**: `mantel_server.connect_proof` is `mantel_server.network.connect_proof` only (0.1.166 moved it). A Mantel Connect receiver set up before 0.1.166 carries its own copy and keeps working.

## 0.1.166 - 2026-11-11

**Changed**
- **The old module paths are gone**, as 0.1.165 said: code that imports a moved module by its place before the packages (`mantel_server.accounts`) imports it at its new one (`mantel_server.identity.accounts`). `mantel_server.connect_proof` is the one still answered, until 0.1.167: Mantel Connect's receiver proof moved into `network/` (its setup script starts `python -m mantel_server.network.connect_proof`; a receiver staged before this release keeps working until it is staged again).
- **HK's three biggest settings files in parts** (phase 25): the HK Settings module (`window.hkSettings`), the settings page's screen pages and the Music Library card, each shipped with its parts in one file as the others are. Nothing they do changes.

## 0.1.165 - 2026-11-11

**Changed**
- **The announcer's command**: Mantel on the network by zeroconf (compose.announce.yaml) now starts as `python -m mantel_server.network.announce`; a host that runs avahi from Mantel's service file uses that name (`docker compose exec mantel-server python -m mantel_server.network.announce --avahi --file /data/announce.json`). The Docker files in this release say so already.
- **Mantel's server in packages** (phase 25, docs/phase25/PLAN.md): the server's 116 flat modules are 27, the rest in `identity/`, `ha/`, `cameras/`, `apps/`, `network/`, `storage/`, `pages/`, `linked/`, `music/`, `features/`, `accessories/` and `intercom/`. Nothing it does changes. Code that imports a moved module by its old path (`mantel_server.accounts`) still works until 0.1.166.

**Fixed**
- **A quiet log when a tablet goes away**: a page that closed or slept in the middle of a message left full tracebacks in Mantel's log at every release (160 after 0.1.163). It is one line at debug level now.

## 0.1.164 - 2026-11-11

**Fixed**
- **Screens draw as fast as before on a wall tablet**: 0.1.163 split HK's big files into parts, each fetched a round trip after its file, and on a tablet that held the first draw back (the loft tablet's Home: 0.8 s before, 1.6 s in 0.1.163). Each file now ships with its parts in it, one request: Home 0.85 s, the screensaver 0.73 s (0.88 s before). The detail sheets no longer download with the page.

## 0.1.163 - 2026-11-11

**Added**
- **Swipe, a Home Grid card whose pages are other cards**: each page any card, with all that card's own settings, in the block's size (Small to Extra Large), six at most, swiped between with the page dots every paged block has. Made for Show When too: on a HomeView, "A TV Is On and Music Is Playing in Tablet's Room" shows a Swipe of TV and Now Playing, with the TV alone and the music alone as the next two rules. In the editor: Change Card… → Swipe, then each page's card and settings, Move Up, Remove and Add Page. A viewer who may not see a page's accessory gets that page without it; the assistant can write one (grid_cards).
- **TV, a Home Grid block and a sheet for each room's TV and its Apple TV, as one** (docs/phase23/TV.md): what's on, play and pause, the volume (a slider where the TV takes a level, − and + where it only steps), the TV's inputs, the apps, and a remote with arrow keys that drives whatever is on screen (Apple TV | TV, already set). Any TV or Apple TV tile opens the sheet. The block comes in Small to Extra Large, which puts the arrows on the block; Automatic is the wall tablet's room. Apps are the ones opened most in the house, or your Favorites (Accessories → TVs → TV Apps), with each app's App Store icon looked up once by the house's server (itunes.apple.com and *.mzstatic.com; Look Up App Icons turns it off). Each room's TV pairs with the Apple TV in its room; Accessories → TVs changes the player, the input it's on (learned when the two come on together), where volume goes and the inputs nobody uses. Show When gains **A TV Is On** (a TV, Tablet's Room or any). The assistant can write the block and the condition.
- **Laundry**: washers, dryers and washer-dryers of any brand, set up under HK Settings → Accessories → Laundry. Mantel finds them on their devices (Samsung, LG, Bosch and Siemens, Miele, Whirlpool, GE, Electrolux, Haier and others: a status sensor, its cycle step, its finish time or time left, its progress, door and remote control, and a leak sensor in the same room), or each part can be picked by hand, including a machine with no integration that a power sensor or a running sensor watches. Each machine is a Washer, a Dryer or a Washer & Dryer. **The Laundry block** on a Home Grid (Small, Wide, Tall, Large, Extra Large, on square and tile cells) draws the machine, animated by what it does, with what it is doing, how long, when it's done and the cycle's steps; two machines share the block. **Its sheet** is the Wide sheet on a tablet: the machine and its time on the left, the steps, its readings and Pause, Resume and Stop on the right, dimmed with the reason when the machine won't take them (never a remote start). Each machine is a tall tile with the house glyph in its room on the generated pages, and a **Laundry chip** shows while one runs or waits to be unloaded. **Done is held** until someone presses Clear, the door opens, the machine runs again or Clear After hours pass (2 to 24, or Until Cleared). On Mantel only: with Home Assistant alone, a machine is Done while it says so. docs/phase22/LAUNDRY.md.
- **Alert, a card for Show When**: one thing that needs a look, in a block's own place while its rule holds, with the block's own card back when the rule clears (first match still wins). It has a headline, a line of its own with how long ("Open for 23 min", from when the accessory came into that state), a camera's still (tapping it opens the camera), and one action that does what the accessory's tile does. A garage door or a lock opens its own controls, which ask first. Small, Wide, Tall (stacked), Large (the picture and the action the block's width) and Extra Large, on square and tile cells. A camera that isn't available drops its picture, and the words and the action stay. In the editor (Change Card… → Alert) and the card list's preview, and the assistant can write one (grid_cards gives an example). docs/phase11/ALERT.md has the garage and laundry rules.

**Changed**
- **A TV's apps show their icons before anyone opens them**: Mantel's server looks each app the Apple TV lists up by its name in the App Store (one name every 3 seconds, the closest match only, never one from a category no TV app is in, so Dusk doesn't wear a drinks app's icon), and when the app first opens its real App Store id decides: a guess that named another app is replaced by the right icon. Apple's own apps (Music, Photos, Settings...) show the house's glyphs. Off with Look Up App Icons.
- **Laundry and Vacuum blocks, reworked**: what a machine is doing reads first, upper left, with the drawing beside it and room between them. Each step of the Laundry cycle has its own color (wash blue, rinse light blue, spin purple, dry warm). Extra Large adds the cycle's settings ("Cold · Extra High Spin · Normal Soil"), and Large and Extra Large show **this load's power**: live watts, the kWh the load has used, and a graph of its watts since it started, colored by step. Mantel finds the power on a laundry circuit's energy monitor when the machine reports none of its own (a power sensor named for the laundry, or the one a laundry-named energy sensor is summed from); Accessories → Laundry can pick another. The blocks no longer show Remote Control; the sheet still does. The Vacuum block's rooms are the Vacuum sheet's pills, the list fades where more rooms scroll, the robot is centered in its space, and Tall's keys match the other blocks'
- **One way to pick a speaker in Home Grid**: Now Playing's **Speaker** and Show When's **Music Is Playing** list the house's music rooms and groups (Mantel Settings → Music), as the Music block's Plays On does, never every media player in Home Assistant. Music Is Playing can watch **Tablet's Room**, the room the wall tablet's music calls home (a stereo pair counts either HomePod), so one rule -- Music Is Playing in Tablet's Room → Now Playing, Automatic -- works on every tablet's screen; on a page that is no tablet's it never holds. A Now Playing set to a room or group follows the music playing there, its song, time, volume and buttons all from one player: one set to an Apple TV showed the room's song with the TV's empty time and volume. A saved speaker that is no music speaker reads "(Not a Music Speaker)" in the editor and Now Playing shows the screen's music. The assistant can write both (grid_cards).
- **Show When takes up to ten rules** in a Home Grid block, not four. Each rule still has up to three conditions that must all hold, rules are checked in order with the first that holds winning, and the block shows its own card when none does; layouts saved with four or fewer rules, and older blocks saved with Otherwise Show, work as they did. In the editor each rule's header says where it stands (Rule 3 of 10), **Move Rule Down** sits beside Move Rule Up, past four rules **Preview** is a menu naming each rule's card, and Add Rule says when the block is full. Mantel's assistant tools take ten (grid_cards' `rules_max`).
- **HomePod pairs are two-tone**, as Apple's Home app draws them: `hk:homepod-pair`, `hk:homepod-mini-pair` and `hk:homepod-and-homepod-mini` have a bright top and a dim body like the single HomePods, sit among a speaker's suggested icons in its gear, and draw at 48 px on a tile. A home sees them after building its glyph file again (tools/sf_symbols).
- **Copy Settings From copies a screen's Home Grid** and its accessory names. Two new choices sit in What to Copy, both unticked at first. **Home Grid Layout** copies the Home Style and the whole layout: every block, sheet and Show When rule, as the grid editor's Copy Layout To… does. A screen with no layout leaves the other screen's stored layout alone. **Accessory Names on This Screen** gives the screen exactly the names the other screen sets for its own accessories (Name → This Screen Only), which are kept with each accessory, not with the screen, so no copy carried them before. The row under each says what it would bring (10 blocks, 8 accessories). Add Screen's Copy Settings From has both too.

**Fixed**
- **A flick that catches a page still settling and pushes on goes on, on a phone too**: caught early and pushed on a little slower than a flick, the page went back to the one it came from, against the finger. It now stays on the page it was going to (a fast flick still goes a page further).
- **TV app icons arrive whole**: an icon over 16 kB was kept cut off after its first piece, so a large App Store icon could draw broken; every icon kept so far is fetched again.
- **Copy Settings From no longer says "Copied" when the save was refused**: it stays on the page with the reason.
- **Now Playing's Wide block keeps its volume inside the block**: the big player's spacing (12 px over the song, 16 px inside the volume's row) put the slider 6 px off the foot of a square-cell block, cut off in the card list's preview. The song now sits just under the speaker line, the keys on the cover's middle and the slider over the cover's foot, every target still 12 px clear of the next.
- **Everything that says where music plays draws the speaker with the glyph its tile wears** (its gear's Icon), not a HomePod for every room: the speaker line over a player's title, the Music page's Playing On, Plays On and Speakers key, Now Playing's speaker button, the screensaver's music card, a speaker's own sheet, the speaker picker and Intercom's rooms. A home whose speakers are HomePod minis saw minis on the tiles and full-size HomePods everywhere else. Without the house's glyph file the HomePod pairs stand in as Material's speaker-multiple.
- **An Icons Only tab bar keeps the highlight behind the page you're on when its tabs are narrow**: a car's 804 px window gave ten tabs 63 px each, a pixel short of the 64 a tab with a name needs, so the bar showed the current page only as a darker icon (on a gray accent, hardly different). Without names the capsule now shows as long as it comes out at least as wide as it is tall.

**Internal**
- Code health (phase 24): the big web files cut into shells and parts by `tools/split_js.py` (proved moves; a page waits for a file's parts before it uses it), `music.py` into sibling modules and the settings model (`hk_core/settings/model.py`) into a package, the settings' first-paint defaults into a file of their own that every page loads first, every long line broken by `tools/rewrap.py`, and the size and width rules (rule 8) checked on every push: no file is over its size limit now. Nothing a person sees changes.

## 0.1.162 - 2026-11-10

**Added**
- **Settings → Accessories → Helpers**: every Home Assistant helper in one place -- toggles, buttons, numbers, lists, counters, dates and times, text and schedules -- shown or not, by kind, with a search. A helper's page turns its tile on (Show in Mantel), chooses its room (Home Assistant's area, changed there too) and says where the tile will be: in its room on Home, its room's page and Room blocks, or, with no room, only at the end of the automatic Home and on no Home Grid. Helpers no longer sit among Switches & Outlets, and Added Accessories now says plainly where a roomless tile goes.
- **A Solar Window in Home Grid's Show When**: a rule that holds from one point of the day until the next, each a time (the home's time zone) or sunrise or sunset with an offset in minutes -- the outdoor lights' controls from 15 minutes before sunset until 10 PM, or from an hour before sunrise until half an hour after it. Sunrise and sunset are Home Assistant's own (`sun.sun`), the block changes at each edge without a reload, and a window can run past midnight and across a daylight saving change. Without the sun, the rule doesn't hold and the block shows its next rule or its own card. Mantel's MCP checks it (grid_set) and describes it (grid_cards).

**Changed**
- **Mantel serves every Material Design icon** (all 7,447, where it served the 662 its own pages used): an accessory or scene wearing any other icon in Home Assistant -- a Relax scene's `mdi:bed-clock` -- drew blank, and the detail sheet's Icon search now finds every Material icon by name or keyword, as Home Assistant's own picker does.
- **The Suggested Scene block's glyph sits bare in its upper-left corner**, white on the scene's sky, no circle, at every size (Small already did): Wide lays the glyph at the top and the words at the foot, the play key at the lower right. A Material icon that has an Apple twin in the house's glyphs is drawn as Apple's. Running a scene shows a check on the play key for a moment (Small: on its glyph).
- **Flat shows the song's cover, very dim, wherever the other looks blur it**: behind the Now Playing blocks, the Now Playing page and bar, the Side Pane's Now Playing, the screensaver's music and the Speakers / Volume / Queue / Browse panel -- sharp (Flat blurs nothing), on near black under the same wash, where it showed a fixed gradient, a flat color or nothing.
- **A Time of Day rule changes at its edge**, not up to half a minute after it.
- **Every Volume tab has the whole group's slider first** (the music's rooms together, then each room's own) wherever two rooms or more play -- the Music page's Speakers, the screensaver's, the Side Pane's and a Now Playing block's; only a Small Now Playing block had it.
- **The Intercom's rooms are the Music page's speaker rows**: each speaker's well, its name over what is true of it (Plays with Office, Quiet hours, Unavailable, After you finish, You're here), the tick at the end, one to a line (two where there is room) -- the whole name fits, where two narrow columns cut most of them short on a phone.; **its groups** (Whole House, the floors, your presets) **are one row that scrolls sideways**, as the Music page's presets, not rows of their own over the rooms.
- **A screensaver widget opens its page when tapped**: the weather the Weather page, the date the Calendar, music the Music page, a timer the Timers page, and so on; one about a single thing (a sensor, a person, a camera) opens its details. Each widget's When Tapped can say Nothing instead (the Screensaver editor).
- **The screensaver's Music widget says where it plays as the players do** ("Master Bedroom + 10", where it said "EVERYWHERE"), and **goes away once the music stops** (a paused or stopped speaker kept it up).
- **A Small Room block shows its room's own glyph** (Kitchen's fork and knife, the Loft's bookshelf -- the area's icon in Home Assistant) where its room page names none, not always the sofa. Hallway's and Attic's icons are now among the ones Mantel serves.
- **A Large Now Playing block's cover sits as far from the block's top as from its side**, the controls at its foot; a long song title stays on one line and drifts slowly when it does not fit, instead of wrapping and pushing the cover against the top.
- **The speaker line says "Master Bedroom + 10"** when three or more rooms play together (two still read as two names), and is a little bigger on the media blocks, an easier target.

**Fixed**
- **The Calendar's floating bar no longer bounces on a phone**: on a short week, folding made the page end above where it was scrolled for a moment (as the bar was measured, before its spacer), iOS put the scroll back near the top, the bar opened, the scroll carried on and it folded again -- over and over. The page is never shorter now, not even mid-fold (found by running the Mantel app itself on an iPhone Duo Simulator); **the + for a new event is a circle on a phone** (it was New Event's padding round a lone +).
- **On the Flat look a tile's glyph no longer jumps when pressed** (the glyph circle of a centered tile, Room, Lamps and Intercom block, a wide tile's glyph and temperature, the TV Guide's channel icon, a person's map pin, a chart's callout), and **a Reduce Motion screen keeps those glyphs centered**: they were placed by a transform that a press on Flat, and Reduce Motion, took away.
- **The iPhone Duo's front screen keeps its tiles two across**: the status column down its right left about 330 px for the page, under the two tiles a phone's grids need, so every grid below Scenes went one tile to a row across the whole width; a phone's tiles may now be as narrow as 150 px.
- **An iPhone turned upright puts its tab bar back at the bottom**: turned from sideways in the Mantel app, it kept the sideways Side Strip down the right (the clock and battery at its top, the Favorites one to a row beside it) -- a rotation's safe areas come after its resize, and the old ones were kept until the next.
- **A Big Number thermostat's number stays put when tapped** on the Flat look (it dropped half its height while the finger was down, and the arrows' row with it).
- **A volume slider moves only once your finger goes sideways**: scrolling a Volume tab's list, the Music page, a speaker's sheet or the Side Pane no longer catches a slider on the way and changes a speaker's volume (the rule the room controls' sliders already kept).
- **A long room name ends in "…" inside its pill** (the Vacuums page, a vacuum's sheet and every pill grid): it ran out of both ends of the pill, into the next one.
- **The vacuum's sheet uses the Vacuums page's room pills**: the same height, look and centered names (they were taller, darker and their names sat at the left).
- **The Music page's Your Playlists shows on a wall tablet without a reload**: it was drawn last in the page's redraw, so anything that stopped the redraw before it left the section missing; it now draws on its own as the list arrives.

## 0.1.161 - 2026-11-10

**Changed**
- **A vacuum's sheet lists only the rooms that vacuum can clean** (its room map in Home Assistant, through Mantel's Clean Areas), two to a row in the wide sheet.
- **The vacuum's sheet lists its rooms one to a row, scrolling**, sized to the sheet: on a tablet the sheet is wide -- the vacuum, what it is doing and its commands on the left, the rooms down the right with Start Cleaning over them; on a phone Rooms to Clean opens the same list, filling the sheet.
- **The Large Vacuum block draws the vacuum**, as Tall and Extra Large do: the animated drawing, what it is doing and its battery on the left, the rooms a list down the right that scrolls, Clean and Dock under it.
- **The vacuum's sheet draws the animated vacuum** in place of its glyph in a circle, and **offers its rooms again** under Mantel (Rooms to Clean, the Vacuums page's picker): it looked only for Home Assistant's own clean_area.
- **The timer wheels take a finger anywhere in their column**: a swipe that starts on "hr", "min" or "sec", or between two wheels, spins the wheel.
- **The water heater has a Big Number look**: where the Climate page shows its thermostats as Big Number, the water heater is one too -- its setpoint the number, its own modes held under it.
- **A thermostat's Big Number sheet puts the number in a card of its own**, as tall as the controls beside it, the number and arrows no longer hanging below them.
- **The Vacuum card's Clean, Locate and Dock glyphs sit in the middle of their keys** in HK Frontend (they sat low under Home Assistant).
- **The Small Timers block centers "Start a Timer" and its +** when no timer runs (they sat at the left, where a running timer moves out of the + button's way).
- **The screensaver's Forecast no longer shows a black box over its weather** when a Holiday slide is in the show (its styles reached the high and low line), **and the New Year board shows its countdown and words** again (its letters were hidden with the Forecast).
- **Security Extra Large shows the Entries you chose**, in their order (it listed the house's locks instead), and its list's rows no longer draw a frosted band behind them on the Blur look.
- **Security says when every door and window is closed**: the doors-and-windows toast reads "Doors & windows closed" (a tap opens Doors & Windows), and a list row may be 55 px where that lets one more row in.

## 0.1.160 - 2026-11-09

**Changed**
- **A vacuum's water tank that ran dry stays on its card until cleared.** A mop vacuum reports it for under a second and carries on, so no screen could show it; the always-on server now catches it, keeps it across restarts and shares it with every screen. The vacuum is drawn with the red water badge and "Water tank empty", and a Clear key (the Vacuums page's card; a pill on the Extra Large, Tall and Wide blocks) clears it for everyone; it clears itself after 24 hours. Small and Large say it in their line. Vacuums → Water Tank Reminder (on) and Clear After (12, 24, 48 hours, Until Cleared); works with any vacuum that reports it as an operational error sensor or in its attributes.
- **The vacuum, drawn**: Apple's robot vacuum in place of the battery percentage on the Extra Large, Tall and Wide Vacuum blocks and on each vacuum's card on the Vacuums page, animated by what it is doing: on its dock, charging, cleaning (the side brush spins, its path draws itself), returning, paused, the water tank empty, stuck. The battery moves to the line under the state. Wide's keys take more of the width; the Vacuums page's cards have one row of 56 px keys (Clean or Pause, Locate, Dock).
- **Live TV Wide, Tall and Large fill the block**: the channels are a grid of the block's whole room, each picture cropped to its tile, with no bands at the sides or foot.
- **Security, armed**: the keypad's display alone lights white (the keys no longer sit on a white edge); Wide's alarm tile is a cell wide, as Compact's.
- **The Small Timers block's ring is bigger**: it runs from the block's left inset to the + button.

- Doors & Locks: when the rows don't all fit, the list scrolls inside the block instead of ending in "+N more" (every door, window and garage door reachable; rows stay 56 px, open ones first, the headline fixed in the upper left, a soft fade at the foot while more is below).
- **On Now and House Status have real finger targets.** Every kind and section is a 56 px line (44 on a tablet block drawn at 0.8) in one list that touches as a list does, bigger discs, 15 / 600 names. On Now shows the kinds that are on first, its Small block is the count over one big line for its first kind (no 2 x 2 of pictures), and All Off is the standard pill (Wide and Extra Large in the headline's column, Large beside the count, Tall under the lines). House Status's list scrolls inside the block, its headline fixed, a fade at the foot while there is more, instead of "+N more" (owner, 2026-11-09: "really hard to touch ... especially on the small card"; "maybe have a vertical scroll within the card").

## 0.1.159 - 2026-11-09

**Changed**
- **Now Playing's Browse and speaker buttons are the standard pills** (40 px capsules, a 56 px touch), as Up Next's Browse; a short Large block (a tile cell) keeps its playlists under them.
- **Doors & Locks Wide fits two rows** on a tile cell: every row that fits is a door, open ones first, and "+N more" sits under the headline.
- **The Doors & Locks block is one calm list at every size.** The rows are those of On Now and House Status: a glyph in its circle (orange when open), the name, the state at the right, hairlines between, no plate behind a row. The headline is the open kind's glyph over "1 Open" and what is open, or a green check over "All Closed"; Extra Large and Wide put it beside the list, Large and Tall above it, Small shows it alone.
- **The Suggested Scene block shows the scene for now as the hero, with what comes later.** Its own glyph (silverware for dinner, a moon for night, a sun for morning) in a circle, "Up Next · Evening" over the scene's name and when it begins, and a white Run Now key; under it a "Later" list of the next scenes with their times, each a tap that runs it. Extra Large is new: the hero at the left, three later scenes at the right. Large and Tall show two (as many as fit); Wide gains a play key; Small stays as it was.
- **House Status starts at the top at every size.** The headline ("1 Window Open", or "All Good" with its green check) now starts at the block's top inset, top left on Extra Large on the first line's level, and its sentence under it; "+N more" sits at the foot of that column on the last line's level. The lists start at the top too.
- **The Room and Scenes blocks keep Large's tiles at Extra Large and Full Width**: three tiles across at Extra Large and six at Full Width, up to two rows, from the top-left (the Room under its name and status) -- not two columns and not a short row in the middle. A room with more than fit says "+N more" at the heading's right, which opens it; Scenes says "N More" in its last tile as before. The Scenes block has no Time Windows option and no Suggested column.
- **The Large Live TV block fills with channels.** Six channel tiles, two across and three down, in one designed size (16 : 10) that fits the block; fewer channels start top left and keep that size. Tall, Wide, Small and Extra Large are unchanged.
- **The Now Playing block with nothing playing, at Large and Extra Large:** the last thing played with a white Play key, Browse and the speaker as two full buttons (a word and a gray line each), and your playlists. Large lays the playlists in a row of covers; Extra Large puts them on the right as rows that scroll, as Up Next does. Once music plays, the block is the player again.
- **HomeView Security, every size, as mockups 14b and 14d.** The alarm is Apple's siren light (off while disarmed), "Armed" or "Disarmed" and one line that counts what needs a look ("1 unlocked · 1 open"), in the block's upper left; armed, it lights white, and on Wide and Compact it fills its column. Large, Tall, Wide and Compact list the locks and garage doors as one calm list (no tile behind each row); Wide and Compact put the list and the Doors & Windows toast at the right. Security's colors follow DESIGN.md: teal for armed and for what needs a look, no orange, blue or green; the keypad's readout is gray while disarmed. The screensaver draws the siren light too.
- **Security's lock list is one list, not a plate per row** (mockup 4b). Beside the keypad on Extra Large, and on Large, each lock and garage door is a row like On Now's: a glyph in its circle, the name, the state at the right, a hairline between rows. A secured lock's circle is dim with a teal glyph; one that is unlocked or open turns orange, with its state in orange. The open-window strip at the foot stays as it is.
- **Running timers are one piece each.** The Timers block shows each timer's name, its ring with the time left inside it, and Pause (or Resume) and a red Stop right under the ring: three across on Extra Large, two on Large, one on Tall ("+N more" under it), two on Wide with the keys beside each ring, and on Small the ring alone. The ring is no longer the pause key.
- **The Timers block always has a way to add a timer, and the roller on Large.** Every running size has a plain orange + at its top right (a 52 px disc in a 56 px touch target) that opens the New Timer sheet with the wheels; Pause and Stop are 52 px discs with 14 px between them in 56 px targets. Wide shows one timer with its keys and the + (a second timer's keys have no room beside it; "+N more" says so). Large with nothing running has "Start a Timer" in the upper left, four preset rings (5m, 10m, 15m, 30m) and the New Timer card's wheels, a name where the room allows, and Start; Extra Large with one or two running keeps the wheels beside the timers where they fit. Wide with nothing running no longer draws its words over the rings.
- **Running timers are readable from across the room**: each timer's name is 17 px semibold in the first ink, and the time inside the ring is a quarter of the ring in a medium weight. On Wide, Pause and Stop line up with the name's top and the ring's foot.

**Fixed**
- **The Small On Now block says "Off" (and "Idle" for speakers) for a kind with nothing on**, as the Wide block does, instead of "0".
- **The Vacuum block's "All rooms" row is a 56 px touch target** on Tall, as the block's other keys are, instead of 44 px.
- **A Compact Security block can be added again**: in the Home Grid editor, choosing Security at Compact (3 x 1) said it didn't fit and Add did nothing, though a 3 x 1 place was free -- the new block was checked as Compact without Security's HomeView presentation, which only Compact allows, so it was refused. A new Compact Security now starts as HomeView.

## 0.1.158 - 2026-11-09

**Changed**
- **The Vacuum block's ring shows what matters.** While it cleans: the cleaning progress; otherwise the battery, with the state under it. A vacuum that reports neither shows its state in words, never a dash. On Tall, Clean and Dock now fill the width of the "All rooms" row together (Dock stays round, 8 px clear).
- **The On Now block loses its heading at every size.** The count (or "All Off") now starts at the block's top inset, top left on Extra Large, and the lists start there too. **The Small block shows more:** the total, then a 2 x 2 of each kind's circle with its count beside it (lights, speakers, fans, plugs); the circles are pictures, the block's one tap still opens the On Now sheet.

**Fixed**
- **Glyphs sit in the center of their circles** on On Now and House Status: the circle's icon was drawn as a block inside a line box and sat 1 to 3 px low; it is now centered exactly, and the audit checks every circle's glyph to within half a pixel.
- **The card picker's previews match the screen on square cells**: an Accessory Group (and any block that lays out tiles on the cell's inset) drew its tiles one over another in a column in the picker though it laid them side by side on the screen; the preview's cell now has the grid's own insets. The preview's sample accessories are named lights first, never one named only by its device's address.
- **The Wide Now Playing block's album art sits on the block's middle**, not low: the song's column beside it is taller than the art, and the art was centered on that.
- **An empty Small Music block keeps its inset**: "Recently Played" no longer runs past the block's edge before anything has played.
- **A segmented control with many choices splits into two rows** when they don't fit, instead of drawing one choice over the next -- a block's six sizes in the editor on a phone read Small, Wide, Compact over Tall, Large, X-Large. "X-Large" no longer breaks at its hyphen.
- **The Small Timers block with nothing running** says "Start a Timer" over an orange + that opens the New Timer sheet, as the bigger sizes do. The "Start a timer" button no longer runs off the block's edge, and "None running" no longer uses the countdown's light type.

## 0.1.157 - 2026-11-09

**Changed**
- **Who's Home can show a map at Extra Large**: turn on Show Map in the block's options and the left side becomes a map of where everyone is -- each person with a location as their picture on it, the house marked, zoomed to fit everyone (the neighborhood when all are home) -- with everyone listed on the right: Home, then Away with the place and how far. It's off by default, since anyone who can see the screen sees where everyone is.
- **Live TV's Extra Large size is two columns**: the channel that is on fills the left -- its picture, its number and name ("4.1 · Channel 4") and the show's name over a dark foot with how far through it is -- and the other channels are rows on the right under a "Channels" heading (number on the picture, the show over its channel, a small progress bar). A tap on the picture plays full screen; a tap on a row tunes it. The list scrolls with a soft fade when there are more channels than fit. The left is the channel the block chooses, else the last one you played from it, else the first.
- **The Music block's Extra Large size in two columns**: the last thing played is large on the left (its cover, name and artist) with a white Play key and a round Browse key at the foot, and the rest of what was played is a scrolling list of 56 px rows on the right under "Also Played"; a tap on a row plays it. The playlists face (Presets) lists its other playlists the same way.
- **Timers set on wheels, and Extra Large makes one**: the New Timer sheet (the Timers page's Create a Timer, and the + on every Timers block) sets the length on three wheels -- hours, minutes and seconds, as the Clock app does -- where the number keypad was. Flick a wheel and it settles on a number, tap a number to jump to it, or use the arrow keys; Start says what it will start ("Start 1 hr 17 min 2 sec") and the end time shows under the wheels. The wheels open on the last timer you started. An Extra Large Timers block with nothing running makes a timer right in the block: the six presets under "Start a Timer" on the left, the wheels, a name and Start on the right. Wide, Tall and Large say "Start a Timer" as one line centered over their preset rings. The + on a Timers block opens the same New Timer sheet as the Timers page.
- **The Now Playing block's Extra Large size lists Up Next**: Large's player -- the album art with the speaker line and the song beside it, the progress, back / play / next and the volume -- sits on the left, and Up Next fills the right. It scrolls through the songs after this one, and a tap on a song plays it. Browse is a button at the right of the Up Next heading with a full-size touch area, so play / pause stays centered between back and next.
- **Up Next scrolls in every player that lists it**: the screensaver's music slide and its pane, the Now Playing page, the Side Pane's music card and the Side Pane's Full player list every song in the queue (up to 40), not just the rows that fit. The list scrolls by finger inside the room it had -- the heading stays, the cover and controls don't move -- with a soft fade at the foot while more are below and no scrollbar. On the screensaver a drag scrolls the list instead of tapping a row; a tap still opens the Queue.
- **The speaker line and the play row's ends**: in every music player the line over the title is the speaker button -- the speaker, where it plays (the rooms grouped with it after "+") and a chevron; a tap opens Speakers. The play row is Browse at its left end, back, play, next, and Up Next at its right (where the queue isn't already listed under it); the small Speakers key is gone and nothing sits under the volume. The Music page's "Playing on ... Change" pill gives way to the same line.
- **The Music page's player joins the shared controls**: the same room around play / pause, play the largest key, the whole volume row a touch area (it was the 30 px track), and the phone's mini player with even margins round its cover.
- **One set of player controls everywhere, with room around Play**: the screensaver's music slide, the Now Playing page, the Side Pane's player and the Now Playing blocks now share one controls strip -- the progress, the keys and the volume -- with clear space above and below the keys and no two touch areas overlapping. A tap just under play / pause no longer turns the volume (the screensaver counted a touch up to 28 px from the volume's line as the volume, ahead of the keys). The Now Playing block's Wide and Tall have their volume back; where the progress and the volume can't both be full size, the volume keeps its slider and the progress is a thin line in its place. The gap beside the album art matches its margin to the edge, and the music slide's margins are even left and right.
- **The last colored capital labels are gone**: Battery's and Energy Rings' figures (Solar, Using, Grid, Full By; Energy, Cost, Solar, Water) and the Thermostat's Heat, Cool, Cool To and Heat To read in Title Case in the gray, a small colored dot where the color means something. **Scenes' last row starts in the left column**, as Rooms' and Groups' do. **Timers** no longer prints "Timers" or "Timer" as a title -- a timer you named shows its name in the gray heading style. **The Calendar's empty day** keeps the weekday and the date at the top-left, as a busy day has them.

**Added**
- **A room in a sheet**: set a Room block's **When Tapped** to **Detail Sheet** and tapping it (Small's tile, the room's name or **+N more** too) opens the room over the screen, laid out as its page: the status line, cameras, scenes, then Climate, Lights, Speakers & TVs and the rest, four of the page's pills across on a tablet and two on a phone. Tap a light to turn it on or off; an accessory's own sheet opened from it has **Back** to the room. Before this, Detail Sheet on a Room block still went to the page. A screen with no page for the room now opens the sheet instead of doing nothing.

**Fixed**
- **The snow past the Holiday slide's window falls**: the screensaver laid the slide out every few seconds, and each time the snow and the other effects started again in new places, so they jumped about instead of falling. They now keep falling, each flake drifting at its own pace.

## 0.1.156 - 2026-11-08

**Changed**
- **Everything takes another row where one fits** (square cells: Wide two rows, Large and Extra Large four), now that its heading is gone; **a group's last row starts in the left column** (Rooms and Accessory Groups, full tiles and half pills), the group still centered in the block.
- **Block headings match, and the ones that only named the block are gone**: every heading is the Weather page's section title -- the same gray, Title Case, the same size, on the block's top edge -- and a label for one part of a block (Mode, Rooms, This Week, Tomorrow) sits right on the thing it labels. Battery, Water, Doors & Windows, Everything, House Status, Live TV and Now Playing no longer print their own names; Calendar, Music, On Now, Who's Home, Power, Room, Security, Timeline, To-do, Vacuum, Weather, Suggested Scene and the Thermostat keep theirs in the one style.

**Added**
- **Which Timers**: Settings → Timers lists every timer in the house, on or ignored, with a switch. Turn on one that Home Assistant or an automation runs, or turn off one you don't want to hear about.

**Fixed**
- **Timer settings now take effect**: the server read them from the wrong place, so Sound, Rings For, where it plays and the rest stayed at their defaults on Mantel 0.1.155.
- **Tapping the alarm's state on a HomeView-style Security block opens the alarm**: its keypad, or Home, Away and Off when it takes no code, as Classic's Home, Away and Disarm already did (it opened the Security overview). "+N more" and a group still open the overview, and a block's own custom sheet still wins.

## 0.1.155 - 2026-11-08

**Added**
- **Timers ring**: when a timer ends, the tablet and the HomePod in its room ring, and Time's Up shows **Stop**, **+1 Min** and **Restart** on the slide, or in a pop-up over a page in use. Choose the sound, how long it rings, where it plays and whether a dark tablet wakes in Settings → Timers, or pick another room for one timer with **Rings In**. Speakers need the Intercom's address, not the Intercom. See [the Screensaver guide](docs/guide/Screensaver.md#when-a-timer-ends).
- **Timers you set are real Home Assistant timers, with no limit of four**: Mantel creates each one when you press Start, and deletes it when it ends or you cancel it. It notices a real end across a restart of Mantel or Home Assistant. No helpers are needed. HK Frontend inside Home Assistant keeps its four quick timers.
- **Wall tablets can see and start timers you set**: they belong to no room, so a tablet's role left them out. House Timers and automations' timers stay out.
- **The Timers slide on the screensaver**: while a timer you set is running, a slide with the timer ending first on a big ring and the others as small rings beside it comes every other slide (or as often as the others). A timer's last minute holds it on every tablet that isn't dark. House Timers and timers that automations use never show. See [the Screensaver guide](docs/guide/Screensaver.md#the-timer-slide).

**Fixed**
- **Back on a Screensaver settings page no longer opens the screensaver full screen**: beside the preview, the page's Back button could step the preview back instead and show its screensaver in the whole window. It now always goes back a page.
- **A screen back from the background is live at once**: a page shown again (the iPhone and iPad app back to the front, a tablet waking), focused or back online whose connection had closed waited out its reconnect back-off -- 2 s, up to 30 s after a few refusals -- and every press meanwhile did nothing. It now reconnects straight away, and a silent connection the page's check lets go is replaced at once.
- **A press between connections is held, not lost**: tapped while the page reconnects, it waits up to 5 s for the new connection and is sent on it. A house whose commands were turned off meanwhile still refuses it in the page, sending nothing.
- **The iPhone and iPad app shows a screen once it is drawn**: the page tells the app when its first screen is up with the house's states in, so an open no longer shows tiles with no names that do nothing (the app keeps its picture of the last screen until then; the app's side is in TestFlight 0.1.154).

**Changed**
- **Security's doors and windows strip is flat again and comes to Wide**: the strip that says what is open is a flat orange line as wide as the rows ("3 open · Office Window, …"), not a button like them; Wide shows "3 open" under the alarm's words, its rows keeping their size.
- **Security, drawn again**: Extra Large keeps the keypad and beside it a LOCKS & DOORS heading, each lock and garage door a row with its name whole and its state at the right, and at the foot, on the arm keys' line, a notice with an orange badge when doors or windows are open. Large (both looks) is the same list under the alarm, with Classic's Home, Away and Disarm on the same edges, and HomeView's Large and Tall end in the same notice. Rows are a finger's 44 px on the tablet's screen; what doesn't fit is "+N more" in the heading, and anything not secured and the garage doors stay in view first. A locked lock's glyph is teal, one not secured is white with its glyph and state in orange. Security no longer has a Height choice.
- **Half pills in a group lose their well on HomeView-style screens**: an Accessory Group's or Room's half-height tiles take Tiny's look -- the glyph bare and sized to the pill, a sensor's reading in its place -- as the screen's Tile Style chooses; Home style keeps the Home app's pill.

## 0.1.154 - 2026-11-08

**Added**
- **The Holiday slide**: a fifth screensaver slide counting the days to the next holiday. Christmas, Halloween, Thanksgiving and New Year's each have a painted scene: a 90s living room with the count on the TV, a haunted house with it carved in a tombstone, a dining room with it chalked on a board, a rooftop party with a split-flap board. Their effects run live: chasing tree lights, snow and leaves past the windows, bats, candles and fireworks. Every other holiday, birthday and date of your own stands outdoors on the sky's landscape. It comes among the photos or over a clock, as Weather and Home Energy do, and only once a holiday is near. The slide corner adds the time, the date, the weather and House Status. Holiday Options sets which holiday (Next Up, Take Turns or One Holiday), how many days before, the effects, the holidays it counts, your own dates, the scenes, and the row along the bottom. It is off by default; the Holiday Whimsy Look turns it on.
- **The tiles in a block sit closer to its edge, with rounder corners** (HomeView's square cells): a group of accessories, Scenes, Security's keypad and locks, Live TV's channels and the Recent picture sit 13 px in -- the grid's gap -- with 21 px corners concentric with the block's 34 (they were 18 in, 16 px corners); headings and words stay where they were.
- **Tiny, an Accessory in half a cell**: two share a cell, top and bottom, or one sits alone. On a HomeView-style screen it is HomeView's tile laid sideways at half height -- the glyph bare and large, the name over its state centered beside it, the block's own corners (a name takes two lines on square cells, one under page dots); on Home style, the Accessory Group's half pill. The editor and Edit mode place, move and make room for it by halves.
- **A temperature or humidity sensor shows its reading** ("71°", "49%") where the glyph would be on a Centered tile, its room under its name.
- **A Wide Accessory is a slider** for a light, a fan or a shade: the whole tile, as Control Center's -- drag across it to set the level, its fill in the thing's own color, its level at the right; a tap is still the tile's own.
- **Music's Extra Large leads with the last played**: its cover large at the top with Play beside it, and every playlist five across under it, scrolling sideways. In Playlists, Large, Extra Large and Small now lead with the playlist last played (anywhere: Music Assistant's own record), a choice of one (a decade) as itself.
- **An Accessory Group in Small**: two half-height pills (or one tile with Height: Full).
- **Security's HomeView Extra Large keeps its keypad**, its locks and garage doors beside it as HomeView tiles or pills (Height: Half by default, Full when chosen -- both now take), or the ones chosen under Entries. Entries offers the locks and garage doors (not every blind) and Choose starts from what Automatic shows; each chosen one is drawn, and the entries no longer go blank when the block changes shape (as in the editor's preview).

**Changed**
- **Half-height pills fill their block to equal margins**, and a block's title sits on the same inset as its sides.
- **Short wide tiles keep their words clear of the foot** (a Room's Wide tiles on square cells, for one).

**Fixed**
- **Pre-rendered glass no longer flickers as a swipe lands**: a page just landed on kept the last page's blur behind its cards for a few frames, until the sky caught up (Calendar's cards went Weather's purple for a moment). It now keeps its own picture, or blurs live, until then.
- **The Pages screen lands sharp and at its full size from Home**: its icons could land blurred, then small and to the left for a second, then jump to their places.
- **A swipe over a row that scrolls sideways turns the page when the row can't go that way** (Music's rows at their start or end, on the wall tablets): the row scrolls as before, and a swipe past its end is the page's. On an iPad the rows keep every swipe, as before.
- **A swipe over a list that scrolls up and down turns the page** on a wall tablet: Security's Recent Activity, Calendar's day list and hours, Energy's, Music's speakers and the grid's panels take only up-and-down swipes now (they could take a sideways one).
- **Accessory Groups no longer redraw in one column on the way back Home**: a group updated while another page showed laid itself out for the wrong cell shape (Kitchen's pills in one column), and showed it for a moment on return.

## 0.1.153 - 2026-11-08

**Added**
- **Security's Height option** on Large and Extra Large: the locks and garage doors as HomeView tiles (Full) or half-height pills (Half). Beside the keypad, Half is the default, the pills starting level with the keypad's readout and the open doors and windows line level with Home, Away and Disarm.

**Changed**
- **A block shows a title only when you gave it one** ("Kitchen", "Routines"); Accessories and Scenes no longer say "Accessories" and "Scenes", and "N More" is their last tile.
- **The Rooms and More sheet on a tablet spans the window**, with room around it to tap out: a house's rooms in as few rows as the width allows.
- **A block with nothing to show says its name and where to set it up** (it was a small key at the block's top).
- **The iPhone and Mac apps live in their own repositories** (mantel-ios, mantel-mac).

**Fixed**
- **An Accessory Group that pages shows one row of dots**, its tiles under its title.
- **Half-height pills keep their second row**: a Wide block of four shows all four.
- **Security's locks lay out the same in the editor and on the tablet**, their names whole on two lines where needed.
- **Pre-rendered glass pictures are smaller and quicker to make on the Android tablets** (lossless WebP where the browser writes it).
- **No more flash of the last page's blur behind the cards after a swipe** (Pre-rendered glass, Bright or Blur). As a drag began, the page being left was repainted in the next page's sky, and the page landed on wore the page it left for a frame or two before its own; coming back, the first page wore the wrong blur until it was repainted. Each page now keeps its own picture for the whole swipe, and the fresh one fades in once it lands.
- **Pre-rendered glass repaints faster on the wall tablets.** On a page whose sky moves, the glass is repainted every 2 seconds to follow the clouds; each repaint now takes about a third less of an Android tablet's time (the blur is applied by the canvas itself, and the picture is kept as lossless WebP, with the same result), and none starts until 1.5 seconds after the last touch, so quick flicks run clear of them.

## 0.1.152 - 2026-11-08

**Changed**
- **Nothing in a block stretches any more.** Tiles, rows, keys and pills keep their designed size at each block size; a bigger block shows more of them, centered with equal margins, instead of bigger ones (as HomeView does). Room, Accessories and Scenes keep one tile size per block size, with the last row centered and "More" for the rest; Scenes and Accessories have a heading.
- **On Now and House Status, redesigned together:** a headline that answers the glance ("8 On", "1 Window Open", "All Good") over the categories as lines, each with its glyph lit in its color and where it is on. New option: a category opens a sheet or goes to its page.
- **Recent, rebuilt:** glyphs in each kind's color, who and where, camera pictures (the latest as the hero), the morning summary as glyphs, and finished empty states.
- **Now Playing** follows the screensaver's Music slide: the song, progress and keys one centered group beside the cover; Tall's cover centered; Speakers, Browse and the volume in the player's sheet on the smaller sizes.
- **Timers with none running** read as a block of their own: "Start a timer" and the quick lengths as rings.
- **The Vacuum's Wide and Tall pick rooms** in a "Rooms to Clean" sheet and name them on the block; Large and Extra Large rooms scroll.
- **The Thermostat's modes** moved off the top of Tall into one "Mode" key at its foot (Wide too); a range is set as one reading.
- **Weather Extra Large** spreads its readings and tightens its days; **Live TV tiles** show what is on behind each channel, dimmed; **Security Extra Large** leads with the keypad, its locks and garage as larger tiles and the open doors and windows in one line.
- **Calendar with nothing scheduled, Doors & Windows, Who's Home** read as finished blocks in every state; small controls moved to their sheets where a block had too many.
- **Everything** can scroll in its block or open its page (a new option). The Home Grid editor's previews draw in the screen's Tile Style.

**Fixed**
- **Swiping between pages is lighter on the wall tablets in Pre-rendered glass.** While a page moved, its glass and the glass of the page coming in blurred live instead of wearing their picture, and a page reached by a swipe went on blurring live for as long as it was up. The picture now stays still under the moving pages, and each page keeps it after it lands (measured: half the drawing work in a drag, a third less in the settle, and a quarter of it on the page it lands on).

- **Quick flicks between pages all take.** A run of fast flicks lost pages: the page beyond wasn't ready, so a flick landed on its title and refused touches while it was built, and a flick that caught the last one's settle early only finished that page. Each flick now goes one page, the next page is made ready while the last one moves, and a swipe can start on the Side Pane.

**Added**
- **Each wall tablet reports how its swipes are drawn.** Once a minute after swiping, Mantel's log says how many frames a second the tablet drew while a page or a block moved, how many came late and the worst one, with its glass style and screen.

## 0.1.151 - 2026-11-08

**Added**
- **Every Home Grid block in more sizes.** New: Accessory Tall (the light's, fan's, shade's or speaker's level as a capsule you drag), Accessories and Scenes Tall, Room Small and Tall, Thermostat Wide, Calendar Wide, To-do Wide, Timers Tall, Large and Extra Large, Who's Home Tall, Large and Extra Large, Camera Tall, Vacuum Tall, Power Tall, Everything Tall, Security Tall, Action Wide, Recent Small and Tall, Now Playing Extra Large, Suggested Scene Small and Tall.
- **A block answers a tap by where it lands.** On Now's Lights open the lights that are on, its Fans the fans, a row its thing; Wide's chips open their kind and keep Off as its own key.
- **When Tapped on Vacuum and Everything, and Color on an Accessory**, as the other blocks have them.

**Changed**
- **Blocks and detail sheets use their space, with equal margins all round** (the review at the wall tablets' 1280 × 800): no holes in a group of tiles, lists that fill their block, one Wide tile layout for Accessory, Scene, Action and Intercom, Security Small as a centered tile, Battery and the clocks sized to their blocks, the wide thermostat, water heater and Weather sheets filling their height, Intercom's sheet centered. HomeView's look is recorded in DESIGN.md.

**Fixed**
- **The Home Grid's clock no longer runs under the weather** on a narrower grid.
- **The Calendar event sheet's colors fit at 1280 × 800**, and the Person sheet's day axis starts at its bar.
- **The screensaver's forecast along the bottom shows its hours and days again.** The weather Band showed only the temperature: its columns shared a class name with the screensaver's own forecast slide, whose rules hid them.

## 0.1.150 - 2026-11-07

**Added**
- **A Custom Detail Sheet on any Home Grid block.** Edit a block, then Detail Sheet → When Tapped → Custom Detail Sheet: a title, an icon, a tile style (Same as Screen, Home or Tall), and the accessories you choose, in your order, each with its own name, icon, color, tile style and line under its name in that sheet only. Add several at once, duplicate an entry, copy another block's sheet, or duplicate the whole block. A one-button block (an accessory, a scene, an action) opens its sheet without toggling; other blocks open it from anywhere but their own controls, or from a button in their corner. Back from an accessory returns to the sheet where you left it. Someone who may not see an accessory never sees it in a sheet.
- **Security in HomeView's style.** Security's Presentation can be HomeView: Small, Wide, a new Compact (3 × 1), Large and Extra Large show the alarm with your locks and garage doors as accessory tiles, white where one isn't secured, with "N more" when they don't fit. Tap the alarm for the Security overview, or an entry for its own sheet. Classic Security, keypads included, is unchanged.

**Fixed**
- **Near-square Centered tiles take the square cell's glyph**, so a Large Accessories block's tiles are no longer drawn with the smaller one.
- **Half pill rows are centered** in Accessories and Scenes blocks.
- **Wide and Extra Large Music covers fill the block's height.**

## 0.1.149 - 2026-11-07

**Fixed**
- **Cameras keep playing through a Home Assistant restart.** A Protect camera Mantel has directly now plays from Protect under every one of Home Assistant’s channels for it (the tiles use the low-resolution one), not only the best channel, so its video no longer goes through Home Assistant.
- **Pre-rendered glass shows the new page’s background after a page change.** A repaint asked just as the page changed could draw the last page’s sky onto the new page’s cards and keep it for that page; it now waits until the new page’s sky is up.

## 0.1.148 - 2026-11-07

**Added**
- **A linked HK Frontend gets SF Pro and the glyph file from Mantel.** Files uploaded only to Mantel are sent to Home Assistant’s HK Frontend, checked, and put in its Your Files folder; a copy put there by hand is never replaced.
- **Pre-rendered Bright Glass on the tab bar, the docked menu and the Side Pane.** In Pre-rendered mode they now wear the shared picture of the sky, as Blur’s do, instead of blurring live; sheets and menus over the page still blur live.
- **Up Next in the Side Pane’s Full player.** Under its buttons, the queue fills the room the cover leaves, each song with its cover; a tap opens the Queue.
- **Icons for Centered tiles.** Under Appearance, Tile Style has Icons: Automatic (white on Bright Glass, in color otherwise), Color or White, for All Screens or one screen.
- **Big Number thermostats on the Climate page.** The Climate page’s settings have Thermostats → Style: Dial or Big Number, HomeView’s. A thermostat’s sheet follows it, with its modes and fan beside the number. Water heaters keep their dial.

**Fixed**
- **Pre-rendered glass follows a moving wallpaper.** The glass’s picture of the sky now repaints every 2 seconds while a wallpaper’s motion runs, and at once when its Motion changes, instead of keeping its first picture for 30 seconds.
- **The Side Pane player’s Speakers and Browse buttons are no longer cut off.** A pointer over them dims them, as the Full player’s do, instead of drawing a circle past the pane’s edge.
- **Up Next in the Side Pane shows each song’s cover** in place of its number.
- **The Full player’s cover shadow stays inside the pane**, no longer cut off either side of the cover.
- **No blue box on the music panel’s tabs.** Tapping Speakers, Volume, Queue or Browse on an iPad no longer flashes WebKit’s tap highlight.
- **A water heater’s mode names stay whole.** Five modes share the row without breaking “Demand” across two lines.
- **Music slide corners align by their visible edges.** The time, date and weather share one left edge, with or without a Side Pane, including on the Now Playing page.
- **The volume row stays within the progress bar’s edges** on the screensaver slide, music pane and Now Playing page.
- **Selecting HK Landscapes replaces the Photos preview.** The editor keeps a photo while its appearance changes only if it belongs to the selected collection; switching back to Photos replaces the landscape too.

## 0.1.147 - 2026-11-07

**Added**
- **A Now Playing page.** The screensaver’s interactive music slide is also a full-screen page, with time, date, weather and home status in the corners. Choose Now Playing under Swipe Right on Home to open it with a swipe; beside a Side Pane, Up Next appears beside the cover.
- **House Status, a Home Grid block.** It shows the screen's status chips in HomeView's look: Climate, Timers, Power, Lights, Security and the rest, each with its reading and, at larger sizes, where and what. Each section opens its own page. "+N more" and the Small size open a House Status sheet with all of them, in two columns of panels on a tablet and in rows on a phone. It follows the screen's Status Chips (which chips, their order, Always or When Active) even when the chip row is hidden. Alerts come first, and a sensor that hasn't reported shows no reading rather than zero. Add it from Info in the Home Grid editor.

**Fixed**
- **Long room names on the Intercom sheet end in "…"** instead of being cut off, such as "Primary Suite …". The whole name is still what VoiceOver reads.
- **Home and Pages settle with one tab-bar movement.** A Home-only Side Pane no longer makes a full tab bar widen or rearrange its tabs after a page swipe lands, including when Pages is opened first.
- **Quick tab taps pick up the moving highlight where it is.** Choosing another tab during its animation no longer jumps the highlight toward the previous destination before changing direction, including at the end tabs where the highlight has different margins.
- **The tab highlight follows swipes into More's pages**, and back to the visible tabs.
- **A page swipe no longer stalls as it lands.** The tab bar, the menu, the Side Pane, the Now Playing bar, the Calendar and the sky each reacted to the landing by measuring the page between each other's changes; they now do it once, in the frame. On a slowed (4x) CPU, landing from the Pages screen on Home went from about 220 ms of blocked main thread to 80 ms, and a Bright Glass landing from 120-165 ms to 80-90 ms.
- **Moving between Bright Glass and its Blur (Home Only) no longer redraws every card** on the page and the two pages waiting beside it.
- **The Side Pane and the tab highlight finish a swipe in step with the page**, rather than a frame ahead of it.
- **The Side Pane keeps its blur while it fades** in a swipe between Home and the Pages screen. Faded as a whole, it showed the page behind it sharp through a flat tint (Chromium; the wall tablets).

**Changed**
- **Every music player has the same bare controls.** The screensaver's music slide, the Side Pane's player, the Home Grid's Now Playing blocks, the Now Playing card, the Play Music page and the speaker sheet lose the circles behind their buttons, and the icons are bigger instead. Speakers and Browse sit lighter at the ends of the row, lined up with the progress bar. A button whose panel is open still lights up.
- **The progress bar and the volume sit the same distance from play/pause** in every player. Before, the volume sat closer to it than the progress bar did.
- **Progress and volume bars are white, as on the screensaver,** instead of purple: white on a quiet track over the cover, and the look's own ink on a plain card. The Side Pane's volume now fills up to its level, and the speaker sheet has a small and a large speaker either side of its volume.
- **Up Next beside the cover.** When the screensaver's music slide sits beside a pane, the next songs are listed under the song, as many as fit beside the cover; a tap opens the queue.

## 0.1.146 - 2026-11-07

**Added**
- **A Status section for the Side Pane.** Like a custom status chip, it shows an entity with your own glyph, color, name and label (for example, Mail: Likely Delivered). It appears only while its Show When rule holds (the entity is, is not, is above or is below a value) and disappears again when the rule stops holding. Add it under Side Pane → Dashboard Sections or Screensaver Sections. It comes in Tiny, Less and More, and a tap opens the entity's sheet, or does nothing.

**Fixed**
- **A Home Grid block that swipes moves as a whole block.** Each page keeps its own corners, rim and shadow as it slides, and is cut off only in the gutter beside the block. Before, the block's outline stayed put while its pages slid through it, cut off at its edges, with the background showing between them. This applies in every look, Bright Glass included.
- **A stereo pair is one speaker on the generated dashboards.** Two speakers made one room in Music settings show as one tile under the pair's name, on Home, the room's page and a Home Grid room block, and the room's status counts one speaker. Before, both halves showed, as "Left HomePod" and "Right HomePod".
- **Speakers and Browse open again on the screensaver's music slide.** The panel no longer closes the moment it opens: lifting the finger from the button no longer counts as a second tap.
- **Speakers and Browse turn over smoothly.** The Now Playing block, the screensaver and the Side Pane run both halves of the turn on one schedule, and the panel is painted before it moves. The block no longer reappears flat for a moment while the panel turns in.
- **The Side Pane's player panel no longer gets clipped as it opens and closes.** The player and the panel cross-fade, with the song's row riding between the player's cover and the top of the pane.

**Changed**
- **The Full-size music player spreads its buttons.** Speakers and Browse sit at the ends of the progress bar with the transport between, as on the More player.

## 0.1.145 - 2026-11-06

**Changed**
- **Album-art backgrounds keep their proportions.** The Side Pane and shared music popup use a centered crop of the artwork, with no stretching across tall or wide surfaces.
- **Music beside a Side Pane uses the available space more evenly.** Artwork sits beside a vertically centered block of track details, with progress and playback controls underneath and a clear gap below the corner widgets.
- **The Side Pane's More player has roomier controls and an adaptive Up Next list.** Upcoming tracks fill spare height without displacing other sections; tapping the preview opens the full queue.
- **Full-screen music controls align with the bottom of the album cover.** Up Next stays below that edge, and showing or hiding it keeps the main player in place.

## 0.1.144 - 2026-11-06

**Fixed**
- **Side Pane previews have explicit As Saved, Show and Hide choices.** Show can preview a pane even when it is saved off or its sections are currently inactive; the saved screen configuration is unchanged.
- **Music can be previewed in a quiet house.** With nothing playing, the Music slide shows sample artwork, track information, progress, volume and Up Next. Sample controls cannot start playback or change a speaker.
- **Changing a clock face's options no longer covers or briefly removes the face.** Clock backgrounds stay below the composed face, Prism's Outline remains visible, and the new face families fit the room beside a Side Pane.
- **The World face uses accurate, bundled coastline geometry**, with proper clipping around the globe's horizon and no external map service.

## 0.1.143 - 2026-11-06

**Fixed**
- **Screensaver design previews are centered and fully visible.** Gallery cards now scale the whole preview to their actual size without stretching or cutting off its right and bottom edges. Saved designs and the catalog resize together, and rotating a tablet or resizing the window keeps the gallery or customization editor visible.

## 0.1.142 - 2026-11-06

**Added**
- **Saved screensaver designs.** Browse designs by swiping, keep up to twelve named designs, duplicate or remove one, and customize its face, background, widgets and options. **All Screens** supplies the shared designs and saved default; saving on an individual screen makes an independent copy. Hold a quiet part of a running screensaver to choose a design on that device.
- **Ten new clock faces:** Solar Dial, Prism, World, Hotel, Terminal, Atelier, Meridian, Markets, Daily Brief and Modular.
- **The screensaver editor works on a phone**, with its actual preview above the widget and settings panels. All existing screensaver modes and 44 widgets remain available.

**Fixed**
- **Dashboard swipes continue through card updates and inner scrolling areas**, including Calendar, Live TV and Music. The page stays with the finger, and the navigation and Side Pane use its release curve. The player bar now carries through the Pages screen when enabled on every page.
- **Screensaver previews hold the selected slide** through settings changes and show an explicit Side Pane control. Missing playback or energy data is explained. Photo, slide and timing changes on the ordinary settings page stay with the selected saved design.

- **The Proxmox LXC's `update` removes old versions' images.** Each release left about 1.2 GB of images behind, and after some fifteen releases the container's disk was too full for `update` to run (it wants 20% free). Once the new version is healthy, `update` removes older `mantel-server`, `mantel-transcode` and `mantel-caddy` images by tag, keeps the running version, the one before it and the rollback images, and says what it freed. A removal that fails never fails the update.

## 0.1.141 - 2026-11-06

**Changed**
- **A sideways swipe goes on past the tab bar's last tab** to the pages under **More**, in More's order (room pages still have none), and each screen's **Swipe Right on Home** (Settings → the screen → Menu → Gestures) can put one of its pages before Home, such as Music for the player full screen.

## 0.1.140 - 2026-11-05

**Fixed**
- **Siri and Shortcuts' Volume Up and Down set every room of a group.** With music playing on several rooms, they moved only the first speaker. Needs the next TestFlight build.
- **The iPhone and iPad app's Music slider shows a group's volume as its rooms' average,** as the web's sliders do; it showed the first speaker's. Needs the next TestFlight build.
- **Every room an Intercom message is sent to is called or really reached.** Just before sending, Mantel checks with Music Assistant that each group still holds the rooms it is to play in; a room it wouldn't reach gets its own call. (In 0.1.134 a message to nine rooms played in two while the log said it had gone out.)
- **The Intercom keeps why a room didn't play.** Each broadcast with a room that failed Live or the message, or was left out, gets an `intercom.failures` row in the audit log beside its own: the rooms and the reason, never what was said. Mantel's own log starts again at every update.

## 0.1.139 - 2026-11-05

**Fixed**
- **A camera's pop-up lists what the Timeline saw.** Under the picture, **Recent** said "Nothing recorded for this camera yet" for cameras whose people, animals and rings were on the Timeline page. The Home page's tile shows a camera's low-resolution channel, and the Timeline keeps its events under another of the camera's entities, so the two never matched. Recent now lists every event of that camera, and says it has none only when there are none. On a phone, its first event no longer starts under the pop-up's edge.

## 0.1.138 - 2026-11-05

**Fixed**
- **The screensaver's volume works on a group.** With music playing on more than one room, its slider moved only the first speaker and sprang back. It now shows the rooms' average and sets every one, as the Side Pane's does.

## 0.1.137 - 2026-11-05

**Changed**
- **The Intercom has a new look.** A big round talk button, like the Lock's, with the rooms it talks to beside it (under it on a phone): how many are picked, **Clear All**, your groups, then each room with a check. The button turns red while you record, shows the time and fills its ring toward the limit; in Live it turns green. After a message is sent, the button is back at once: "Sent to 2 rooms" with **Play** and **Send Again** stays under it for a few seconds.

**Fixed**
- **The Side Pane's volume works on a group.** With music playing on more than one room (a preset such as Everywhere, or rooms grouped), the slider moved only the room leading the group, then sprang back. It now sets every room, as the player and the music panel do, and shows their average level.
- **The music panel's Browse shows each playlist's cover.** The flipped-over music panel (Speakers, Volume, Queue, Browse) now shows each playlist with its cover, as the Music block does, and a playlist without one gets its glyph on a tile the same size. Names run to two lines instead of being cut off ("Your Essentials", not "Your Essent…").
- **The music panel's background is blurred.** It was the cover shrunk to 32 pixels and stretched, so large shapes and lettering on the cover still showed through. It's now blurred properly, on the screensaver's music pane too. Bright Glass had nothing to do with it.

## 0.1.136 - 2026-11-05

**Fixed**
- **Two speakers of one room played a message one after the other.** The Office's two HomePods, still grouped from music, each got the message in turn, 12 seconds apart. Picking any room in a group left from music now borrows that group, so the room's speakers play together.
- **Rooms borrowed from a group left from music played on their own.** A speaker in a group says it can't group with anything, so the borrowed Kitchen and Guest Bedroom each played alone. Borrowed rooms at the same volume now play as one.
- **Tap to Record missed your first words.** The page started the microphone only when you tapped, and it took about a second to start. Where the browser already allows the microphone, it's now ready as the Intercom opens, so recording starts the moment you tap. Nothing is recorded or sent until you tap, and the microphone turns off when you close the Intercom. On an iPad, its microphone light shows while the Intercom is open.

## 0.1.135 - 2026-11-05

**Fixed**
- **The Intercom reached only two rooms of a group left from music.** In 0.1.134, borrowing a leftover group still counted it as one group, so a message to its rooms played only in its leader's room (and any room outside it), while the sheet said "Sent to 9 rooms" and still showed "Plays with …". Every picked room now gets the message.

## 0.1.134 - 2026-11-05

**Added**
- **Now Playing can have the card background.** A Now Playing block has a new **Background** option: **Blurred Album** (the default, as before) or **Card**, which gives it the same background as every other block in the screen's look, with dark text on a light look.
- **Every card in a block with rules has its settings.** Choose a block that switches cards, such as Music with Now Playing while music plays, and the Home Grid editor opens on the card that's showing. **Settings For** picks which of the block's cards you're setting: its own or any rule's. Each one gets all the Content and Appearance options it has as a block of its own, and the preview shows the card you pick. Each rule also has a button that opens its card's settings (**Edit Now Playing Settings**, say). Before, the editor showed only the block's own card, with a rule's options tucked inside the rule and no Appearance options for it.

**Changed**
- **A group left from music no longer limits the Intercom.** After music stops, its speakers stay grouped. Pick one of those rooms alone and only that room hears the message: Mantel briefly takes the other speakers out of the group and puts them back, in their order, when the message is over. Pick rooms both inside and outside the group, and they all play in step on one clock. This happens only when every speaker in the group is idle; a group that's playing or paused still plays only together.

**Fixed**
- **Now Playing no longer flickers in Safari.** Rectangles of the blurred album behind the player flashed lighter and darker every second as the time and progress bar moved, and when the pointer crossed the controls. The blur now sits on a layer of its own and is drawn once. The docked music bar gets the same fix in Safari only, so a wall tablet's scrolling stays as smooth as it was.
- On Home Grid's Now Playing blocks, the Speakers glyph sat up to 2 px low in its circle (Small, Wide and Tall). It's centered now.
- **"Sent to" counts the rooms that heard it.** A message to nine rooms through a group said "Sent to 2 rooms".
- **The music players showed "Now Playing" during a Live talk's replay.** When Live didn't work in a room, the room reappeared on the music players before its message played.
- **Part of a recording could be dropped** when Wi-Fi delivered a few seconds of audio at once. Mantel now accepts up to 4 seconds arriving together.

## 0.1.133 - 2026-11-05

**Fixed**
- **Live to speakers still grouped from music played nothing.** After music stops, its speakers stay grouped. Live now plays straight away on a group like that when it's idle and every speaker in it is picked. If it has to wait until you finish, the message now plays then; before, the last check dropped it and nothing played.

## 0.1.132 - 2026-11-05

**Changed**
- **Rooms hear Live in step.** Idle rooms at the same volume now play Live as one group on one clock, as a Message does, and starting one adds nothing to Live's delay. The rooms that hear the message when you finish play in step too. If a group doesn't come together, each room plays on its own as before. If its leader fails, every room in the group gets the whole message when you finish, so nothing you said is lost.

**Fixed**
- After a temporary group fails, a speaker still leading another speaker is no longer called on its own, because the message would have reached that other speaker too.

## 0.1.131 - 2026-11-05

**Changed**
- **Rooms hear a Message in step.** Idle rooms used to start a fraction of a second to a second apart, each on its own AirPlay session. Now Mantel groups them for the message, plays it once on the group's one clock, and puts every speaker back. If the group doesn't come together, or its leader doesn't answer, each room plays on its own as before, so a message is never lost. Live still plays per room.

## 0.1.130 - 2026-11-05

**Changed**
- **The music players ignore the Intercom.** While a room plays a message, the Music card, Side Pane, slide-up player, screensaver and iOS app no longer show it as playing "Announcement" or flash the last song. A room playing music keeps its song and cover on screen while the message plays over it. This doesn't depend on **Ignore Announcements**: a message is never music.

## 0.1.129 - 2026-11-05

**Added**
- **Touch and hold empty space to edit a page.** Hold an empty part of a page (between the tiles, or below them) for half a second and it goes into Edit mode, the way the iPhone's Home Screen does. It works wherever **Edit Page** is offered (Owners and Admins, never on a wall tablet). Holding a tile still does what a tap does.
- The **Timeline** page has a background of its own, a copper gradient beside the Timers page's orange, instead of the Live Sky.

**Changed**
- The **Timeline**'s **Day** button opens a little month like the Calendar page's, in place of the browser's own date picker. Days after today can't be picked.
- The iPhone and iPad app keeps Mantel's scripts, styles and fonts on the device between opens, so opening it after iOS has closed it no longer downloads them all again. You still sign in to the page each time the app starts, as before; **Clear Cache**, **Sign Out** and **Forget This Mantel** remove them. Needs the next TestFlight build.

**Fixed**
- The page beside the one you are on no longer shows: on Home with the Side Pane, the Pages screen showed through the pane, and the Calendar could sit over the right side of the Pages screen. Pages waiting beside this one now wait out of sight, and are laid out again when the page's size changes, so the Calendar no longer jumps half a second after it lands.
- Swiping to a page with another look no longer switches looks as it lands: coming from the Pages screen (Bright Glass, Home Only), the Calendar wears its own Blur glass all the way in. Its background fades in with your finger too, rather than only after you let go.

## 0.1.128 - 2026-11-05

**Changed**
- **The Intercom has a volume of its own.** A room on Automatic plays at the Intercom's **Volume** (Settings → Intercom, 40% to start), whatever its speaker was left at; a room can still have its own. Before, Automatic followed the speaker, so a HomePod left at 2% played your message in a whisper after a loud chime. Each speaker goes back to its own volume afterward.
- **A Message sends as soon as you stop recording**: tap, talk, tap. Play and Send Again are there afterward. With no room picked, it waits for you to pick one.
- **Live is push to talk**: hold the microphone while you talk and let go when you're done. A tap too short to say anything says "Hold the button while you talk".

**Fixed**
- Live lost its first two seconds: what you said while Mantel asked Music Assistant about the rooms came in a burst that was dropped.

## 0.1.127 - 2026-11-05

**Fixed**
- **An Intercom message to several rooms played in one room only.** A Music Assistant sync group of the speakers (such as "HomePods") made Mantel think its first speaker led all the others, so the message went to that speaker alone and the sheet said "Plays with … +N" for a room playing nothing. Every room picked now plays it.

## 0.1.126 - 2026-11-04

**Fixed**
- **The Intercom said "Microphone blocked" with the microphone allowed** (Safari on a Mac, the wall tablets, the app). Its audio processor was loaded in a way Mantel's page security refuses; it is now a file Mantel serves.
- **The doorbell's live talk** loads its audio processor the same way, so on Mantel it can talk live again instead of falling back to a recorded clip.
- **The Intercom sheet's room buttons:** a room that leads a playing group says one room and a count ("Plays with Guest Bedroom +4") inside its button, instead of a long list that ran over its neighbors and let the sheet slide sideways on a wall tablet.
- **The iPhone and iPad app** allows the microphone on the house address it opened (from the next TestFlight build).
- Swiping between pages shows the page you are going to, every time: a page not visited yet came in as its title on the sky and every page did on a tablet flagged as slow. The page on either side is made ready at a quiet moment and waits beside this one.
- A new swipe while a page was still settling no longer strands it off screen. It was blank for five seconds with touches ignored, and rapid flicks could leave it there until you changed page. A finger on a moving page now simply catches it.
- Letting go of a page carries on at the speed your finger was going, from where it was, instead of leaping away on one fixed curve; a flick back goes back, however far the page had gone. Home Grid views, blocks that swipe their pages and the side menu let go the same way.
- Reduce Motion: the two pages cross-fade, instead of the old one fading to the sky and the new one fading up after it.
- Swiping is steadier on slower tablets: nothing is put on the page or measured under the finger any more, and a Home Grid's views no longer restyle everything inside them on each move.

## 0.1.125 - 2026-11-04

**Added**
- **The Intercom on the Home page.** Add an **Intercom** chip (it shows the first room you picked, "Living Room +1") in All Screens → **Status Chips**, or an **Intercom** pill in a screen's **Scenes**, each under **More**. A tap opens the Intercom; a page that shows neither loads none of its code.

**Changed**
- **The Intercom's block and sheet, redesigned** to match the other blocks and sheets. Small and Wide look like their neighbors in both the standard and HomeView looks and use their whole space. The sheet groups its targets (Whole House, floors, presets) above the rooms, every button one width, no duplicates (a preset with the same rooms as the whole house or a floor isn't listed twice), and says in words why a room is left out ("Plays with Office", "Quiet hours").
- The Intercom says why it can't record: the microphone is blocked (and where to allow it), there's no microphone, another app is using it, or the browser couldn't start.

**Fixed**
- A screen with Automatic off can add the **Timeline** page to its menu (Pages on This Screen) and as a pill in its Scenes row, under **More**.

## 0.1.124 - 2026-11-04

**Added**
- **The screensaver's Date, your way.** In the screensaver editor, the Date piece takes two lines (the weekday over the date, lined up with its corner, or centered), a short or numbered month, the year or not, a short weekday or none, a light or bold weight, and all capitals. As it comes it reads as before. See [Screensaver](docs/guide/Screensaver.md).

**Fixed**
- After Home Assistant restarted, Mantel could stop answering for minutes (every screen and Mantel Settings frozen) when it reconnected while Home Assistant was still starting: each of the thousands of first states made it work out the notification categories again over every device. It now does that a few times for the whole burst.

## 0.1.123 - 2026-11-04

**Added**
- **The Intercom: talk into rooms.** Speak a message into one room, several or the whole house through the speakers Music Assistant plays on, from the Home Grid block **Intercom** or its sheet, on a wall tablet, a phone's or iPad's browser (over https://) and, from the next TestFlight build, the iPhone and iPad app. It's one-way, a message at a time; Live (talking as you speak) stays off for now. A wall tablet in a room with no speaker can play it itself. Mantel Settings → **Intercom** turns it on (off by default) and each room (every room off until you turn it on); it also needs Allow Control of the House. See [Intercom](docs/guide/Intercom.md).
- The Intercom's stream port, for Music Assistant to fetch the message: 8767 on Docker and the Proxmox LXC (compose.yaml publishes it; the LXC's `update` picks it up, no `.env` change), 8101 in the Home Assistant App (its Network section). The server takes `--stream-port`.
- Proxmox LXC: `update` accepts `MANTEL_UPDATE_REF=<commit or tag>` for one update to that target, without pinning the container to it (`MANTEL_UPDATE_REF=v0.1.121 update`). Without it, `update` follows the newest release (or `mantel.ref`) as before.

**Changed**
- Who may see what, tightened: the server's statistics (`GET /api/stats`) are for Owners and Admins only; a person who doesn't manage the house sees only the areas with something they may view; another person's sessions and apps can't be managed from a wall tablet; an assistant can test an alert channel only from the home network.
- Mantel won't start if one of its routes isn't declared in its route table (a programming error, caught by the tests; you won't see it in a release).
- Docker and the LXC: the arm64 images are built natively on arm64 runners, not under emulation, so a release reaches you sooner. The images are the same; nothing changes for you.

## 0.1.122 - 2026-11-04

**Added**
- **The House Timeline: what happened at the house.** One scrolling, searchable record of doors and locks, arrivals and departures, the alarm, the garage, the doorbell, what the cameras saw (person, vehicle, animal, package, with two pictures from that moment), leaks and smoke, and Mantel's own alerts. It says who did what and from where ("Back Door unlocked · Emma · Hallway tablet"), or "By hand or an automation". Noise is rolled up (a detection is one row, motion one row per 10 minutes, a sensor that keeps changing one row), and what changed while Mantel was off is written at its real time. Open **Timeline** from the Home menu. It starts empty today: there's no fill-in from Home Assistant's history. See [Timeline](docs/guide/Timeline.md).
- **Who sees what** follows the roles you already have: Owners, Admins and Adults open it (an Owner can give it to a Child); each row needs that door, lock, person or camera to be the viewer's; names only for signed-in Owners, Admins and Adults; Mantel's alerts and refused commands for Owners and Admins only. A wall tablet with nobody signed in shows the last 12 hours of doors, locks, the garage, the alarm, the doorbell and detections, with no names, no pictures and no search.
- **Keep My Arrivals Private** in Me: your arrivals and departures aren't recorded at all, and the ones already recorded are deleted (Mantel asks first). Children don't have the switch. A removed person's rows lose their name.
- **The morning summary** at 7:00 (from 9 PM; both settings): the house version to the alert channels that turn on **Morning Summary** in the new **House** group (no names, no arrivals, no pictures; off for a new channel), and a personal version to the Mantel apps for people who turn on **Morning Summary** in Me. A quiet night is one line.
- A Home Grid block, **Recent** (Wide, Large, Extra Large): the last rows, and the night's summary from 5 to 11 AM. A camera's sheet shows its own **Recent** strip under the picture.
- **Mantel Settings → Timeline** (Owners and Admins; the Owner changes it): what's recorded (windows are off for a new house), a sensor added by hand, retention (7, 30, 90 days or a year; 30 by default), the pictures' budget (500 MB) and how many per detection, the wall tablets' view, the summary's time and Send Test, and Clear Timeline.
- **Include Timeline Pictures** in Settings → Backups (off by default; the rows are always in a backup). About → Performance shows the Timeline's numbers. Two assistant tools, `timeline_find` and `timeline_digest`, read it as you, never its pictures.

**Changed**
- A wall tablet's session can no longer manage another person's sessions and apps, and an assistant tests an alert channel from home only.
- `GET /api/areas` lists only the areas with something you may see, and `GET /api/stats` is for Owners and Admins.

**Fixed**
- Screensaver: with the time behind the photo's people, the people stay over the time when the minute changes (they dropped behind it and faded back).

**Note**
- Pictures are snapshots: UniFi Protect's public API has no clip export.

## 0.1.121 - 2026-11-03

**Added**
- **Features turn on by themselves when your house has what they need**, once: Music when Mantel is connected to Music Assistant, Clean Areas when a vacuum has a room map, Energy when Home Assistant's Energy settings have a grid meter or devices, and Live TV when an HDHomeRun on your home network answers and Mantel can play it. Mantel has to see the need on two looks 2 minutes apart, and it never turns on a feature a person turned off, including one turned off before this version (it reads the settings history). It sends nothing to the house. You're told under the feature in Mantel Settings → Advanced → Features ("Turned on by Mantel on Nov 4: …"), by the new Info alert **Mantel Turned On a Feature**, and in the settings history and the Audit Log. **Turn Features On Automatically**, at the top of Advanced → Features, stops it. See [Features](docs/guide/Features.md).
- Advanced → Features says what a feature that's off still needs, for example a tuner Home Assistant knows without an address.

**Changed**
- Live TV's first start with Mantel's own go2rtc and a saved tuner turns it on by the same rule: the tuner has to answer, on two looks.
- Live TV reads a tuner Mantel found itself at the home-network address it checked, and doesn't follow redirects. A tuner address you typed is read as before.

**Note**
- Going back to an earlier version after this one turns every feature off until you update again: the earlier version doesn't know the feature settings' new `auto` part.

## 0.1.120 - 2026-11-03

**Added**
- Screensaver: a piece's words can be aligned (**Align** on its page: Auto, Left, Center, Right). Auto lines them up with the piece's side of the screen, so a card on the right ends every line on the right margin, and Now Playing puts its art at that edge. Home Status' card can leave out its **Title** (HOME).

**Fixed**
- Screensaver: Home Status' card with no backdrop puts its words on the margin, as every other card does (they sat a little inside it).
- Screensaver: with the time behind the photo's people, the people over the time fade with their photo. The outgoing ones stayed solid while the rest of the screen changed, then vanished; the incoming ones popped in at the start.
- Screensaver: a whole portrait photo zoomed in (Portrait Photos → Zoom) stays in the middle of the screen. It grew from its faces, so one with them to a side sat off center; it still zooms toward them where it runs past the screen, never showing its edge.
- Screensaver: the slide corner stays clear of each slide's own words: it drops below Big Weather's top lines, the Weather slide's and Home Energy's.
- Docker and the LXC: **Live TV's sound and picture start in sync.** A channel's sound starts up to a second before its picture, and that head start played late: the sound trailed the picture by about a second at first and caught up over 10 to 15 seconds, still a little behind. Both now start together (the first 1.2 seconds are dropped, adding about 0.05 seconds before the picture shows).

## 0.1.119 - 2026-11-02

**Added**
- Screensaver: **the slides' own settings**, in the editor's Slides section. **The Slide Corner**: its time's size (100 to 250 %) and whether it adds the time, the date, the weather and House Status. **Music Full Screen**: whether it shows the room, the album, the progress, the buttons, the volume and Up Next. A change shows at once on the slide **See It** shows.
- Screensaver: the **Today** face's weather can be turned off (**Weather**, beside **What's Playing**, under Face in the editor). A Weather or Music piece is hidden as "shown by the Today face" only while the face shows it.
- Mantel Settings → Advanced → **Features**: every feature with an on/off switch, what it needs and where its settings are. Each feature's own page keeps its Add and Remove (Music's page has Remove too now).
- Docker and the LXC: **Live TV falls back to the CPU when the GPU can't transcode.** The first channel played after Mantel starts is checked on the GPU (about 3 seconds); if the GPU fails and the CPU plays the channel, Live TV uses the CPU until Mantel restarts, and Live TV's status says why (`gpu_failed`). Before, the player retried forever with no picture.
- Music: **Group Leaders** (Mantel Settings → Pages → Music). When rooms play together, one of them leads and the others play in step with it. Choose the rooms that lead (best first) and the **Announcement Rooms** Home Assistant speaks to. Music Assistant plays an announcement to a group's leader in every room of the group, so an announcement room leads only when no other room picked can.
- Proxmox LXC: the install uses the GPU for Live TV only when it's Intel (QuickSync, the only GPU the image has a driver for); an AMD or NVIDIA GPU leaves Live TV on the CPU, with a note saying so.

**Fixed**
- Screensaver: the time stays where Position and Align put it. Measured once as its face first drew, it could sit off center (and push a top corner's piece to the bottom) once the face showed another song or other figures; it's put back on its place by what it shows at every draw.
- Screensaver editor: nothing on the screen overlaps. A piece another one shows stacks past what is already in its place instead of over it, a band shown by the face draws no second box over the corners, and a dotted place's words stay inside it. A dragged piece lands on the place it covers, not only the one under the pointer.
- Docker and the LXC: **Live TV plays.** A channel broadcast in 5.1 surround (most of them) stopped the transcoder at once, because go2rtc's Opus audio for browsers can't carry 5.1; the player retried every two seconds with no picture. The sound is mixed down to stereo now (`packaging/compose/go2rtc/go2rtc.yaml`).
- Sign in with Home Assistant: when Home Assistant refuses (a user that can only sign in from the local network, or an inactive one), the page says Home Assistant's own reason instead of only that it couldn't confirm who you are.
- Docker and the LXC: Mantel's address (`/`) opens the screens, not the developer's page (`/dev`), which the image no longer carries. The Home Assistant App never had it.
- Music: **a pick of rooms is no longer led by whichever room came first.** The rooms arrive in A to Z or tap order, so on 2026-11-02 all eleven HomePods were led by a bedroom's HomePod, the first A to Z, and the announcements Home Assistant sends that HomePod played in every room. A room already playing keeps leading; otherwise the Group Leaders setting decides. A group an announcement room leads is regrouped under another room at the next play.
- Mantel's screens point to where a feature's settings are: its page under Pages (Live TV, Energy, Music; Vacuums for Clean Areas), not a Features section the settings no longer have.
- **Swipe Between Pages, on the wall tablets:** with music playing, the Now Playing bar coming up on a page (the Calendar, say) no longer stops the swipes: they go on under it, as they do under the tab bar. Before, every swipe after it was refused, and on the Calendar each one turned the month instead.
- A swipe on the Calendar turns the page, not the Calendar's month too (its own month swipe still works where Swipe Between Pages is off).
- The Now Playing bar comes up the same way each time you swipe onto a page that shows it, not only the first time.
- Short, quick flicks turn the page every time: the flick's speed was measured low (the lift counted as a stop, and moves a busy tablet handed over far apart counted as none), so a short flick sometimes sprang back.
- A swipe whose starting point a card draws again mid-swipe (the Calendar, as the Now Playing bar makes room) still turns the page; it was lost, mostly in Safari.
- Smoother swipes between Home and the Pages screen on a screen with the Side Pane: the tab bar's place no longer restyles the whole screen on every frame, and the bar's tabs are measured once a swipe, not each frame.

## 0.1.118 - 2026-11-02

**Fixed**
- Mantel's screens and Mantel Settings no longer send you to "HK Settings": an empty Live TV or Music card, an accessory's sheet, the radar map, the room order in Edit mode, an empty Energy page and a refused alarm command now say **Mantel Settings** (where those pages are, under the same names). The YAML Reference's note about Existing Dashboards, which Mantel's Add Screen doesn't have, is left out.

## 0.1.117 - 2026-11-02

**Added**
- **Mantel Link by Mantel's address**, with no name, DNS or proxy in between: `https://<Mantel's address>:8766`, Mantel Connect's own port, with Mantel's own certificate. Pairing (protocol v3) hands Mantel Link Mantel's certificate authority inside Mantel's proof, and the credential sealed under the pairing code, so a look-alike can neither swap the authority nor read the credential; Mantel Link then trusts that authority alone. Mantel's name with a public certificate works as before. Mantel Settings → Connections → Mantel in Home Assistant shows the address with a pairing code. Needs Mantel Connect's port (`compose.connect.yaml`, the LXC install's question) and Mantel Link 0.1.12; HK Frontend linked to the same address uses Mantel Link's.
- Proxmox LXC: **Home Assistant finds Mantel by itself** (Mantel Link's **Discovered: Mantel**): the install turns the network announcer on (`compose.announce.yaml`), and `update` does once for a container installed before it (`MANTEL_ANNOUNCER=off` in `.env` keeps it off). The announcement carries the link address when Mantel Connect's port is on, and a discovered Mantel is linked there, still confirmed with a pairing code.
- **Features on and off on Mantel itself:** each feature's page in Mantel Settings (Pages → Live TV, Energy or Music; Security for the Alarm PIN; Vacuums for Clean Areas; Notifications) has **Add** (and, once added, **Remove** at the foot of its page), saved in Mantel's own settings. They pointed to Home Assistant's HK Frontend before, so a Mantel on Docker or the LXC couldn't turn on Energy, Clean Areas or Notifications at all. Removing one keeps its settings, for adding it again.

**Changed**
- Restoring a backup shows its progress: the upload's percentage, then **Checking the Backup…**, then what it holds (people, screens, wall tablets, photos, files), before you restore it and once it is restored; on First start too. A backup that never reaches Mantel (a proxy's upload limit) says so and where to raise it.
- Docker and the LXC: Caddy takes a backup of up to 4 GB on the two restore paths (12 MB elsewhere, as before), so a backup with photos restores at `https://<address>`; the guide's Nginx Proxy Manager settings now allow it too (`client_max_body_size 4g`).

**Fixed**
- Docker and the LXC: **Live TV** after moving from the Home Assistant App. The App's backup brought it in off (HK Frontend ran it there) and nothing turned it on, so the page said to add it in Home Assistant. Mantel's first start with its own go2rtc and a tuner now turns it on, once.

## 0.1.116 - 2026-11-02

**Added**
- First start: **Restore From a Backup** on the sign-in page of a new Mantel, beside creating the Owner. The setup code, the backup and (from another Mantel, such as the Home Assistant App) its keys file: Mantel checks the backup, restarts with it, and its people sign in as before. No account to make first, and no script on the host.

**Changed**
- Docker and the LXC: **Restore From Another Mantel** works there now. Their keys are read-only, so it used to refuse and point to `restore.sh`; now it keeps this Mantel's keys and seals the backup's secrets again with them (authenticator apps, alarm codes, alert channels, saved connections).

## 0.1.115 - 2026-11-02

**Fixed**
- Proxmox LXC: Mantel follows a change of the container's address (a new DHCP lease, a static address set after the install). It was published only on the address the install saw, so it stopped (with your own proxy) or answered on the old address. The new address now replaces the old one at each start of the container (`mantel-address.service`), on `update` and on `mantel-setup`. The install log no longer says Mantel isn't running when the Proxmox install starts it.

## 0.1.114 - 2026-11-02

**Changed**
- Screensaver: **one screensaver** (phase 13). The editor's starters are **Looks** (Photo Frame, Lock Screen, Forecast, Big Weather, Planted, Clock, Glance, Month, Day, Nightstand): tapping one changes the background and the time and keeps everything you placed; **Start Over from This Look** replaces it all. The right side is always **Look**, **Info**, **Slides** and **Timing**, with no rows that do nothing. Widgets and cards are **pieces**, one per fact, each in a few shapes (Inline, Circular, Rectangular, Card, Band), drawn the same way with the same Size (60 to 200%), Backdrop and Color. The row has one size. One **Ink** for the whole screen (Auto picks black or white from the background, never some of each) and **Color Accents**. Any piece can **Show When** an entity is, is not, is above or is below a value (the mailbox has mail). A fact is drawn once: a face or a slide that shows it hides the piece, and the editor says so.
- Screensaver: **a slide corner** over every slide, adding only the time (in the Look's face and color), the date, the weather and Home Status the slide lacks; the Weather and Home Energy slides no longer draw their own. Slides work over every background. The music slide on a phone or an upright iPad is laid out as an iPhone's Now Playing.
- Screensaver: **the time behind** the photo's subject works with any face and any face option; behind the Landscape's land too, with the time in front where the land would hide most of it. **Planted** is a face on the Landscape. Darken is the photos'. Night Mode, the Day's Art and Soft Photos work with a laid-out screensaver.
- Screensaver: a screen with no saved layout draws the same way, its corners as pieces (Big Weather and Month keep their own faces). Music Full Screen is one choice in the editor and in Settings. The Clock Style pages open the editor.
- Doorbell: talking is push-to-talk done properly. The doorbell's talk session opens with the sheet, so a press is live at once and the first word isn't lost; the visitor stays heard, lowered, while you talk; the button says Connecting, Talking, who else is talking, Can't Reach the Doorbell or Needs HTTPS (it used to vanish on plain http); and only one person talks at a time, everyone else's button saying who. A UniFi Protect doorbell loses the start of every new audio stream, so a pop-up keeps one going between holds and each hold is heard from its first word (0.42-0.45 s press to sound, measured at the door). Needs Mantel Link 0.1.11 for the session to stay open between holds.

**Added**
- **System alerts** (Mantel Settings → Alerts): Mantel tells you when Home Assistant, Music Assistant, UniFi Protect or Mantel Link stops answering, a backup fails or is overdue, a wall tablet goes dark or stops charging, the disk runs low, or a new release is out. Send them to Discord, Telegram, Notifiarr, email, about a hundred services through Apprise, and the Mantel apps. Each channel picks its events and its own quiet hours; holds, one message per cause, batching and retries keep it from nagging; a heartbeat address lets a service outside the house tell you when Mantel itself is down. See [Alerts](docs/guide/Alerts.md).
- Mantel Settings → About → **Updates**: Mantel checks GitHub for new releases of Mantel, Mantel Link and HK Frontend and says how to update this install (the App, the LXC, Docker). **Check for Updates** turns it off. Mantel Link 0.1.11 or newer tells Mantel its own and HK Frontend's versions.
- Mac app: the house's notifications and system alerts in the Mac menu bar app (the push relay needs its Mac update first).
- Proxmox LXC: the one-command install **always starts Mantel**, at `https://<the container's address>` with Mantel's own certificate ("Try it now"), and ends with the address and the setup code. A name on your network, your own domain's certificate or your own proxy can be chosen at the install or any time later with **`mantel-setup`** in the container, which asks, changes the settings and starts Mantel again; a missing token keeps Mantel where it is and says what's missing. Set Up Mantel gains an **Address and HTTPS** step on Docker and the LXC. `update` adds `mantel-setup` to a container installed before it.
- Docker and the LXC: Mantel's own cameras (UniFi Protect, RTSP) play their **low-quality stream on tiles** (the camera strip, the mosaic, the Cameras page, rooms) and their **high-quality stream in pop-ups** and full screen; a Protect camera's medium stream is used when it lacks one of those. An RTSP camera takes a **Low-Quality Stream** and a **Snapshot Address** beside its high-quality one: the stills come from the snapshot address, else the low-quality stream, else the high-quality one.
- Screensaver: **35 more pieces**, a glance catalog like an iPhone's lock screen: Countdown, World Clock, the rest of today's events, Rain Soon, Weather Alert, UV, Wind and Gusts, Pressure, Feels Like, Moon, Sun, Security, Doors and Windows, Garage, Climate, Lights On, Vacuum, Notifications, Package, Who's Home, Grid, EV, Up Next, Playing In, On This Day, Camera, Last Ring, Phone Alarm, Trash Day, Pollen, Appliances, Leak and Smoke, Travel Time, Price and Any Sensor. Pieces that show people or cameras are off until you place them.
- Photos: the day a photo was taken is kept (for On This Day), read from the picture at upload, or from a camera-style file name for the photos already there.
- Docker and the LXC: **UniFi Protect** under Mantel Settings → Connections. Mantel talks to the console itself with an API key (a local user and password as an Advanced option, used by nothing yet), checks the address, the key and the Protect version on Connect, pins the console's certificate and stops on a changed one until an Owner trusts it. Pick the console's cameras by their stills; a camera Home Assistant has too shows once, as Home Assistant's, with **Video From** Direct or Home Assistant. Each camera's own detections (the ring, person, vehicle, animal, package, or motion) become the same notifications, doorbell pop-up and snapshots as Home Assistant's sensors give, never twice; **Notify For** picks them, and **Turn On in Protect** switches on a detection that is off. Mantel talks to the doorbell's speaker itself. Under the Home Assistant App nothing changes: cameras come from Home Assistant's UniFi Protect integration.
- Mantel Settings → **Cameras** (Docker and the LXC): **Add Camera** plays an RTSP camera without Home Assistant in the middle. Type its name, area, RTSP address (and an optional sub-stream) and its user name and password, press **Test** to see a picture from it (or why not: it can't be reached, the login was refused, the video isn't H.264), then add it. The login is sealed and never shown again; leave a box blank to keep it. **Notify For** links the camera's Motion, Person and Doorbell to any Home Assistant binary sensor or event (Frigate's, say), so a notification on one carries the camera's picture and a Doorbell link shows the doorbell pop-up. Owner or Admin only, with a fresh sign-in away from home. Under the Home Assistant App the page says cameras come from Home Assistant and links to its Generic Camera integration.
- Mantel Settings → About → **Secure Connection**: whether this screen is a secure page (the microphone, and so talking at the door, needs HTTPS), how Mantel is reached (built-in HTTPS, behind your own proxy, Home Assistant's sidebar or plain HTTP), and the address in use against the public one. An Owner or Admin also sees each wall tablet whose page isn't secure, with the fix (open Mantel by its `https://` name in Fully Kiosk's Start URL). Wall tablets' pages now tell Mantel their `isSecureContext` and address with their health reports. The camera pop-ups in HK Settings note that talking at the door needs HTTPS while a screen isn't secure. On Docker and the LXC before Mantel has a name, the page points to `mantel-setup` and Set Up Mantel's Address and HTTPS step instead of explaining it again.

**Fixed**
- Docker and the LXC: `https://<an IP address>` no longer fails the TLS handshake (a browser sends no name to an address; Caddy now falls back to Mantel's own).
- Screensaver: the music slide's buttons (skip, browse, speakers) no longer close the screensaver.

## 0.1.113 - 2026-11-02

**Fixed**
- Screensaver editor: the **+** in each empty place is centered in its circle, and a Temperature widget's figure in its ring.
- Screensaver: the **Today** face's song line is centered under the time, a long title cut short with an ellipsis; **What's Playing** (under the time's **Face**, and under **Clock Style** in Settings) turns that line off.
- Home Grid: a Music block's **Plays On** can be one of your presets (a group); it couldn't be saved since 0.1.111. A refused save names the blocks to check.
- Side Pane: the small speaker sits on the volume slider's line.
- Mantel Link: a revoked credential asks you to re-authenticate in Home Assistant (a pairing code) instead of retrying every 30 seconds for good; HK Frontend raises a Repairs issue. Pairing again revokes the old credential. The App no longer withdraws Home Assistant's credential before its replacement is accepted.
- The weather forecast, notifications and music on the screens resume by themselves after Home Assistant restarts (they stayed frozen until a reload); one failing part of Mantel no longer takes the whole Home Assistant connection down.
- Security: connecting an assistant, making someone an Owner or Admin, adding one, linking a Home Assistant user and enabling a disabled account each need a fresh sign-in, on every page that can do them. A screen preview reaches only what a screen draws from; a Child's screens are no longer told about entities they can't see; muting a notification category needs control of Notifications (a Guest could mute smoke for a day) and is audited.
- Music: Stop right after Pause no longer leaves the room showing paused; playing never takes a room you can't control out of its group; a music change made by an assistant can be undone.
- Music: each playlist shows the cover of its albums or its own picture, on the Music page, the Music block and the playlists sheet.
- iPhone and iPad app: with its notifications on, the house's notifications come as the phone's own only; the screen no longer draws a second banner of its own (on an iPhone Duo it sat under the app's strip).
- Backups: a restore never turns Allow Control of the House on by itself; if the backup had it on, it is off after the restore until an Owner turns it on in General.
- A screen's own camera, scene, favorite and chip lists and custom pages no longer tell a person about accessories they can't see. HK Frontend's artwork fetch, inside Home Assistant, dials only the address it checked.
- Cameras: an open camera stream ends when the person's access does (it kept playing).
- Proxmox LXC: `update` skips a release whose images aren't published yet, puts `.env` back when an update doesn't finish, doesn't go back to an older release, and says so plainly (with the restore line) when going back fails too; `var_mantel_ref=<branch>` works. Mantel Settings → About shows the version on Docker and the LXC.
- Backups: a restore refuses a backup whose sealed values don't open with this Mantel's `at_rest.key` (`wrong_at_rest_key`), instead of leaving every authenticator sign-in failing; `restore.sh` puts the old keys back if it is interrupted.
- Artwork from the internet is fetched only from the address Mantel checked; at most 8 at once.
- Security: `pyasn1` 0.6.5.
- Home Grid: a Room block's glyphs are as large as its tiles allow (they were a fixed small size), and a Wide Room's row is the Home app's pill, never stretched or cut.

## 0.1.112 - 2026-11-01

- **Releases are published:** from this release on, each one also goes out as a GitHub Release, as Docker images on ghcr.io (`mantel-server`, `mantel-transcode`, `mantel-caddy`) and as the Home Assistant App repository (`https://github.com/jazzphone/mantel#ha-apps`); the Proxmox LXC's `update` follows the release tags. 0.1.112 is the first, and carries 0.1.111's changes below (0.1.111 itself was not published).

### What the first public release holds

The first public release of **Mantel**: HK Frontend's screens, inspired by Apple's Home app, served from a server of their own beside Home Assistant. It ships with **Mantel Link** 0.1.9 (Home Assistant's side of Mantel, from HACS) and alongside **HK Frontend** 1.34.0 (HK inside Home Assistant), built from the same code. The [user guide](docs/guide/Home.md) covers all of it; [HK Frontend and Mantel](docs/guide/HK-Frontend-and-Mantel.md) compares the products.

**Running it**
- **Three ways to run it:** the Home Assistant App (Home Assistant OS or Supervised; in Home Assistant's sidebar, optionally at its own address too), Docker Compose with Caddy or your own reverse proxy, or a Proxmox LXC made by a script. All three run the same server.
- **Set Up Mantel:** a first-run checklist in Mantel Settings, each step worked out from the house (Home Assistant, your home, screens, the household, the Owner's sign-in, the Alarm PIN, moving the house from HK Frontend, house commands), each opening the page that does it.
- **Backups:** inside Home Assistant's backups for the App; nightly encrypted backups, checked before a restore, with Docker and the LXC.
- **Updating** through Home Assistant, `./update.sh`, or `update` in the LXC.

**People and access**
- **People and roles:** Owner, Admin, Adult, Child and Guest, with grants per room and feature, and Wall Tablet for a tablet.
- **Sign-in:** passkeys, passwords with authenticator codes, or Sign in with Home Assistant; stricter rules from away than at home; a fresh sign-in to confirm it is you before anything sensitive.
- **Commands and the audit log:** commands stay off until the Owner turns on **Allow Control of the House**; each one is checked against the person's and the device's role and written to the audit log before it reaches the house. The alarm asks for its PIN.
- **Assistants (MCP):** an assistant such as Claude Code or Claude Desktop can read the house, change settings and build screens and Home Grid layouts for one person, with that person's role, every change planned and shown first, audited as theirs through the assistant, and undoable. Off until the Owner turns it on (Mantel Settings → Advanced → Assistants); a personal key or a sign-in, home network by default, never the Alarm PIN. See [Assistants](docs/guide/Assistants.md).

**Wall tablets**
- A browser enrolled as a wall tablet keeps its own credential and role, whoever walks up to it. Enrolling into a room with no HK tablet adds that tablet too. Each tablet has one page in Mantel Settings: its screen, kiosk app, When Idle, Sleep Screen, the browser signed in as it, and Reload and Clear Cache from Mantel.
- The screensaver, return to Home and Sleep Screen are HK's, with **Mantel Photos**: albums for the screensaver, with Keep in View cropping around faces found on the server (where, never who).

**Screens**
- HK's pages drawn with HK's own code, without Lovelace: Home, a page per room, Lights, Climate, Security, Cameras, Music, Energy and the **Power** page (the grid, the sun, a house battery and the cars right now), Weather, Live TV and more, over the live sky.
- **Home Grid:** a tablet's Home page laid out in fixed blocks in a desktop editor, with starter layouts, pages, conditional blocks, layout history and copying to another screen. A **Now Playing** block turns over to **Speakers** or **Browse**.
- **Edit mode** (**Edit Page**): arrange a page in place: drag tiles, make them Tall, and reorder the menu, the tab bar and the rooms.
- **Edit Screensaver:** lay a screen's screensaver out on the screen itself: start from a look (Photo Frame, Lock Screen, Clock and more), pick the background, set the big time's face, size and place, and add widgets by tapping one and then a green place. Whatever the time reaches moves out of its way. See [Screensaver](docs/guide/Screensaver.md).
- A phone has its own **Tabs in Bar** (2 to 4).
- **Notifications** on the screens, in the Mantel app, in a browser, or through Home Assistant's Companion app.

**Mantel Settings**
- HK's settings for every screen, with a live preview, plus People, Roles & Grants, wall tablets, Connections (Home Assistant, Music Assistant, HTTPS and your proxy, notifications to the app), General, the Audit Log, Service Accounts and your files, each thing in one place. Settings keep their history.
- **Appearance and Menu, reorganized.** All Screens → Appearance is one page of how screens look: Style, Colors (one **Accent Color** for the menu's highlight and Flat's accent, which were the Highlight Color and Flat's Accent Color), Background (**Sky / Background** moves here from the sidebar) and Tab Bar Look. All Screens → Menu is how people get around: each screen's menu on each device, **Side Menu**, **Edge Tab** and **Tab Bar** each a page of everything about it with the screens that use it, and Rooms in the Menu. Page Header is **Back Button & Title**, beside a screen's other header settings. A screen's Appearance is one row opening the same layout, and its menu follows All Screens one setting at a time (Same as All Screens / Just This Screen, with Reset) instead of all or nothing: on the first start, a screen with its own menu keeps only what differs from All Screens'. Old addresses open the new pages; nothing on any screen changes.
- **Recommendations, not automatic changes.** A screen whose wall tablet draws under 45 frames a second says so on its Appearance and suggests ONE change that should help ("Kitchen Tablet draws 38 frames a second with Blur. Glass looks almost the same and is lighter."), on that screen only, with **Use Flat** beside it. The first suggestion is the style (Blur, Frosted or Tinted to Glass); if the tablet is still under 45 an hour later, the next is the sky's Rain & Snow, then Moving Things in front of the cards, Animations, and a camera playing live. A suggestion waits for the tablet's next measurement, which says what the screen looked like when it was drawn. All Screens → Appearance lists each such screen. While every screen's photos come from a Home Assistant folder, All Screens → Screensaver offers **Import into a New Album** (Owners): the folder copied into Mantel Photos, then shown on every screen once the import is done. Nothing changes until you tap one.

**Home Assistant**
- **Mantel Link:** found by itself (from the App, or on the network with a pairing code); each tablet's black screen, screensaver and Sleep Screen as entities; Mantel's actions, also under their HK Frontend names; Mantel's screens in Home Assistant's sidebar; notifications on Companion-app phones; the doorbell's talk-back.
- **Mantel Connect:** Mantel in Home Assistant's sidebar when it runs in Docker or the LXC.
- **HK Frontend linked to Mantel:** the two run together. Each wall tablet is run by one of them, The House by one of them, and while Mantel runs the house HK Frontend's dashboards use Mantel's settings, saved as the person linked to each Home Assistant user. Moving everything to Mantel is a choice, one step at a time.

**Music, cameras and apps**
- Music Assistant and cameras through Mantel (live view, stills, Live TV from an HDHomeRun), each checked against the person's role.
- **iPhone, iPad and Mac apps** (built from source for now): the screens and Mantel Settings, notifications, a music Live Activity, widgets, Control Center and Siri on iPhone; the menu bar on the Mac.

### Late changes before release

- **Music: stereo pairs and presets read from Music Assistant.** A room whose speaker is a Music Assistant group (two HomePods panned left and right, say) is one room, its two speakers read from Music Assistant even when they are hidden from Home Assistant, and HK Settings says so under Speakers. A preset's rooms now come from its group in Music Assistant, the pair's two speakers counted as the pair, so a pair shows in a playing Everywhere or Upstairs instead of dropping out; a group holding only half a pair is marked **Check**. A pair with other rooms outside a preset is refused with words, before anything is sent: it used to fail to join.
- **Home Grid editor: the other blocks make room.** Drag a block onto others, with the mouse or a finger, and as you go they slide out of its way, as widgets do on an iPad's Home Screen: into the space it left (in the same arrangement), or the nearest free space, moving another block aside only when there is no other way. Let go to keep it, Escape or let go outside the grid to put everything back; one Undo takes back the whole move. Before, a move only went into empty space or swapped with a block of the same size.
- **iPhone Duo: edge to edge, the tab bar in the side strip.** The app's page runs under the Duo's strip of system controls (its camera, the time and Wi-Fi down the right edge) as a native app's does, the sky and the screensaver filling the display, and keeps its content clear of the strip; it was a black band. The tab bar becomes a rail in the strip's empty foot, below the system's items (**Menu → Tab Bar → Use the Side Strip**, on by default), the tabs that don't fit in More. A phone held sideways keeps its page clear of its Dynamic Island the same way, in the app and in a Home Screen web app.
- Home Grid: swipe cards page with a mouse, a wheel or a trackpad; shared blur reaches cards inside swipe blocks; starter layouts stay inside Screen Settings while editing; fixed tall-tile proportions with a per-screen scale; six-by-two room and scene groups; person portraits load through Mantel and fall back to initials; room and scene groups take their own background color, opacity and blur.
- Group controls show in the Lights and accessory lists without double-counting their members.
- Ignore Announcements recognizes Home Assistant service calls in Mantel, Music Assistant speakers included.
- Importing HK's settings from a Home Assistant without HK Frontend says there is nothing to import.
- Revoked tablets, Service accounts and Connect pairings leave their lists after 30 days, or at once with Clear List; the Audit Log keeps them. The App no longer leaves a revoked "App discovery" credential behind at every restart, and makes none when Mantel Link was set up by hand.
- The Audit Log's From and To say Any Time, Now or the last hour, day, week or month.
- Doorbell talk is live through Mantel again: the card waits up to 4 s for the doorbell to listen.
- Page health in Mantel's log: each screen's page says how the page before it ended and how big it is each minute.
- With no HK Frontend in Home Assistant, Mantel takes The House by itself.
- **Less to load, kept longer:** a screen loads only the card code its pages use (the rest the first time it is needed); the images ship the web app without comments or indentation (about 45% less JavaScript); and a browser keeps each file of a release instead of asking for it again at every start. The realistic clouds the sky never draws are left out.
- **My Sessions, one row per browser**: every launch of the Mantel app left a 30-day "Browser on iPhone" session behind. The app's pages now keep one session, listed with the app under Mantel App, and signing the app out ends it.

### Fixed before release (engineering audit, October 2026)

Security:
- Changing the Alarm PIN from HK Settings needs a recent sign-in, as its other routes did.
- Room changes in Home Assistant, and rooms given to a person, apply at once to what each person and tablet may see and do.
- A Home Assistant sidebar connection is checked again like any session: a disabled or demoted person loses it.
- The Music Assistant page is signed in only for someone who may play every speaker, with house commands on.
- Mantel Link never sends its credential to an address a network announcement names.
- Live camera and Live TV streams end when the right to watch them ends; a camera hidden from someone can't be watched by its id.
- Entities named inside a command's data (joined speakers, a camera cast to a TV) are checked like its target; a wall tablet may watch cameras and talk at the door, not turn cameras off or record them.
- Sign-in: a right password no longer resets the count of wrong authenticator codes; adding an authenticator or passkey needs a recent sign-in; replacing an authenticator keeps the old one working until the new one is confirmed; Confirm It Is You accepts only your own passkey.
- Visitors through the Cloudflare tunnel are each their own address (one person's wrong passwords no longer slow everyone's sign-in from away).
- HK Frontend: the artwork proxy fetches only Music Assistant's image proxy on the home network, whatever `..` a link carries; five wrong PINs lock an Alarm PIN panel for 15 minutes.

Reliability:
- Screens follow the house again after the connection to Mantel drops.
- Screens and tablets follow All Screens' and All Tablets' settings (menu, tab bar, screensaver, Return to Home When Idle).
- Category notifications (doors, leaks, smoke) work right after Mantel starts.
- Docker and LXC: browser notifications and pairing the iPhone, iPad and Mac apps work (their keys live in the data folder, and in backups).
- Backups: a backup made by hand deletes no older ones; a database-only restore keeps your photos; leftovers of an interrupted backup are cleaned up.
- Push notifications survive an internet outage, and stop at an app that was signed out.

## 0.1.111 - 2026-11-01

- **Appearance, Bright Glass's Dim:** the slider is Strength again, as before 1.33.0 (no brightening past the cap), and Bright Glass gains a Dim (0 to 60 %), like the Side Pane's: a shade over the cards, the chips, the tab bar and the side menu. The Side Pane's Dim is Same as the Glass by default, with its own slider when that's off. The Settings preview follows the sliders as they move.
- **Home Grid, Half Height tiles:** an Accessories or Scenes block's Half rows are the Home app's pill, 70 px tall from the top, as many as the block holds; never stretched, never a row cut through.
- **Screensaver, layouts under a slide:** while the music, the forecast, Weather or Home Energy shows, a saved layout steps aside and the slide has the screensaver's usual corners: the time, the date and the weather at the top left, Home Status at the top right. Under the music the time was gone and the weather ran into Up Next. The layout comes back with the next photo.
- **Music, presets are lists of rooms:** a preset is a name and its rooms, played by grouping them as any choice of rooms is; no Music Assistant sync group plays it, so pause now pauses (a sync group can only stop, which broke it up). New Sync Group and writing Music Assistant's groups from the settings are gone; groups made that way stay in Music Assistant until you remove them there.
- **Music, paused stays paused:** Music Assistant stops a queue that's been paused for 30 seconds. The Music page now keeps the song for up to four hours, and play resumes it where it was instead of starting the first playlist.
- **Proxmox, one command:** `bash -c "$(curl -fsSL https://raw.githubusercontent.com/jazzphone/mantel/main/packaging/proxmox/ct/mantel.sh)"` makes the container with the Proxmox VE community scripts' menus, installs Mantel, starts it and shows its setup code; `update` in the container follows Mantel's releases, with a backup first and the previous version back if the new one isn't healthy.
- **Moving to Docker or the LXC from another Mantel:** `restore.sh` (and `mantel.sh restore` from the Proxmox host) restores another Mantel's backup, such as the Home Assistant App's, with its keys file, so authenticator apps and saved connections keep working. Mantel Settings' Restore From Another Mantel now says so on Docker and the LXC, where it can't change its own keys, instead of restoring without them.

## 0.1.110 - 2026-11-01

- **Appearance, Bright Glass's Brightness:** the slider (Strength until now) goes on brightening past the point where it used to stop over the Wallpapers: above 50 % the glass's sheen, rim and the colors coming through grow brighter, while the glass behind the words holds back so white text stays readable. The Side Pane's glass follows it, its Dim still a shade over it. The Settings preview follows Brightness, Frost, Blur and Darkness as the slider moves.
- **Wall tablets follow their Screen:** change a tablet's Screen in Wall Tablets and its page opens the new screen, without waiting for the kiosk app to go back to its start page.
- **Swiping with a finger off the Pages screen:** a touch swipe now leaves the Pages screen for the next page (on a Pixel Tablet it went nowhere); strips that scroll sideways only when they overflow (a Music shelf, the weather's hours) no longer take the swipe.
- **Music, presets and Music Assistant's groups:** a preset's rooms are read from its group's settings, and before it plays, rooms the group gave up are grouped back (Everywhere could not play while its group held no rooms).
- **Music, presets write Music Assistant's groups:** "New Sync Group" makes one in Music Assistant, and a sync group's rooms changed in the preset form are set there. Off while commands are off; deleting a preset never deletes its group.

## 0.1.109 - 2026-11-01

- **Screensaver, Edit Screensaver, dragging:** drag a widget from the left onto a green place with the mouse, or one on the screen to another place, as in the Home Grid editor. Tap, then a green place, still works on an iPad.
- **Screensaver, the forecast among the photos:** its Layout is back on the Screensaver page (The Forecast: Classic or Big, the Big Number, Planted Numerals, Details on the Forecast), and Big Weather now shows as a slide with a layout too: the layout's big element and widgets step aside while it shows.
- **Screensaver, the Side Pane:** a screen's Screensaver Options show its own Side Pane even while the rest follows All Screens, and All Screens' page names the screens that have one of their own.
- **Swiping between pages:** the background fades to the next page's, and a press under a short page (Live TV, Cameras) swipes it.
- **Music, new speakers while music plays:** the group is updated in place: Downstairs playing and Everywhere picked no longer stops the music.

## 0.1.108 - 2026-11-01

- **Swiping between pages, sliders:** dragging a slider drawn by hand, as the Music page's volume, moves the slider, not the page. A chart scrubbed with a finger and the Weather radar keep their drags too; the Pages screen's Home pill still lets a sideways swipe turn the page.

## 0.1.107 - 2026-11-01

- **Screensaver, the editor's screen:** shows the layout alone: no slides (music full screen, the forecast, Weather, Home Energy) and none of the house's notifications. **Slides & Notifications**, beside the shapes, turns them on for the preview; it is off each time the editor opens and saves nothing. A corner's **+** stands by its stack wherever the stack was moved.
- **Swiping back to Home:** the grid no longer snaps behind the Side Pane, and the Pages screen's blur no longer rides along with the page.

## 0.1.106 - 2026-11-01

- **Screensaver, Edit Screensaver is where it is laid out:** the Screensaver pages keep only what can't be laid out: the photos and how they show, the wallpaper, the slides and how often, Night Mode, the Side Pane and the timing. What shows and how it looks (the background, the time, the widgets, Time Behind, the corners) is set in the editor, starting from how it looks today.
- **Screensaver, adding widgets:** a round **+** follows the row's last widget, and a corner's stack, while there is room; tap it for what fits there.
- **Screensaver, Save and Cancel:** no longer leave Safari on the screensaver preview, full screen.

## 0.1.105 - 2026-11-01

- **Screensaver, Edit Screensaver, lined up:** things line up by their letters, not their boxes: the time's top level with the top corners' words, the bottom corners' last lines on one baseline, and Time Behind's figures on the top margin.
- **Screensaver, the same Look for everything:** every widget and card has a **Size** (60 to 160 %), a **Backdrop** (None, Glass or Tinted) and a **Color**; the cards had none before.
- **Screensaver, the row:** two lines of widgets, **Under the Big Element** or **Along the Bottom** of the screen (clear of the faces in a photo).
- **Screensaver, cards with nothing to show:** Now Playing with no music and Timers with none running are drawn dotted with their names in the editor, where before they were found only by hovering.

## 0.1.104 - 2026-11-01

- **Screensaver, the Battery and Energy Today widgets:** a layout with either no longer freezes the screensaver. A wall tablet's page stopped and was restarted, and Settings' Screensaver page and Edit Screensaver hung once such a layout was saved.

## 0.1.103 - 2026-11-01

- **Screensaver, Edit Screensaver:** lay a screen's screensaver out on the screen itself, in a desktop editor like the Home Grid's (Mantel Settings → Screens → your screen → Screensaver Options → Edit Screensaver, or All Screens → Screensaver). Start from one of today's looks (Photo Frame, Forecast, Big Weather, Lock Screen, Clock, Glance, Month, Day, Nightstand), pick the background, set the big time's face, size, position and depth (In Front, Behind the Subject on photos, Behind the Land or Planted on the Landscape), and add circular, rectangular, inline, card and bottom-band widgets by tapping one and then a green place, with a Glass or Tinted backdrop. Whatever the big time reaches moves out of its way, so a large Time Behind no longer runs into Home Status or the forecast. Undo, Preview, the Wall Tablet, iPad Upright and Phone shapes, and an upright layout of its own. A screen that never saves a layout is drawn as before; **Remove the Layout…** on its Screensaver page goes back.
- **Screensaver, Big Weather with the Clock as the big number:** the time is drawn as solid ivory figures standing in the meadow, their shadows cast by the sky's sun (long in the morning and evening, soft under cloud, none at night), with the season's grass in front of their feet. **Planted Numerals** (Screensaver → Big Number: Clock) turns it off.
- **Time Behind, How Strict:** Strict, Standard or Relaxed (Mantel Photos → Time Behind), applied at once, and Photos says why a photo doesn't qualify (subject too small, too large, edges unclear).
- **Side Pane, Dim:** a slider, the preview dimming as it moves; a screen's own pane is no longer lost on its next change. The pane fades and the tab bar moves with the finger between pages, and slides when a page changes. Now Playing's drawer unfolds from the player.

## 0.1.102 - 2026-11-01

- **Side Pane, Dim:** Off, Low, Medium or High (Side Pane → Look): a shade over the pane's glass and album art, for its words over a light background.
- **Side Pane, the music:** a tap on the song, Speakers or Browse makes the player rise to the top of the pane with Speakers, Volume, Queue and Browse under it. A tap on the cover opens the screensaver's music full screen (the drawer, on a screen with no screensaver). Its play button at Tiny is no longer cut off.
- **Side Pane, never stuck:** the forecast under the time is there without visiting the Weather page first, and uses the forecast sensors in Settings → Weather when chosen. The calendar, to-do lists and camera stills ask again when a read goes unanswered or fails. At Now, the hour strip shows the temperature now.
- **Weather block, Large and Extra Large:** the temperature, the hours and the days fill the block instead of leaving space above and below. The 7-Day Forecast label lines up with the place name.
- **Now Playing block:** no more flickering band behind the controls in Safari.
- **Lock Up and All Lights Off:** a tap with nothing to do says so ("Already All Locked", "Already Off").
- **Home Grid, the top band:** the Clock, the Weather and the Status Chips each on the left, in the center or on the right, in the order you choose (the editor's Header section).
- **Live TV:** Mantel's Live TV settings page no longer offers a link to HK Frontend's integration in Home Assistant.

## 0.1.101 - 2026-11-01

- **Music block:** at Small, the playlist's cover fills the block with play in the middle. Larger sizes hold every playlist and scroll, across at Wide and Extra Large and down at Tall and Large. A playlist with choices, such as Decades, is one tile; a tap opens its choices, and the one picked plays on the block's speaker.
- **Music block, When Tapped:** Choose a Playlist opens a sheet of every playlist's cover, so one tap from the dashboard starts any playlist.
- **Side Pane Clock, Beside the Time:** choose how the weather sits beside the time: Large, Quiet, a Chip, or on the Date Line, at Left, Center or Right and at every pane width. The temperature takes the time's weight, and each weather symbol is centered on the figures.
- **One temperature everywhere:** the Side Pane, the header, the left menu, the screensaver and a thermostat's Outside reading now use the sensors chosen in Settings → Weather (Outside, Feels Like, Humidity, Wind, Gust, UV), as the Weather page and block do, and the weather service's own readings only when none is chosen.

## 0.1.100 - 2026-11-01

- **Assistants (MCP):** an assistant such as Claude Code or Claude Desktop can now help set up the house. It reads your home, changes settings, and builds screens and Home Grid layouts, acting for one person: their role decides what it may do, every change is planned and shown first, the Audit Log shows each one as theirs through the assistant, and each can be undone. Off until the Owner turns it on in Mantel Settings → Advanced → Assistants (MCP); connect with a personal key (home network only) or by signing in from the assistant. It is never given the Alarm PIN, and it controls the house only if the Owner allows it.
- **Audit Log:** a **Through** filter shows only what assistants did, and each row names the assistant.

## 0.1.99 - 2026-10-31

- **Virtual Pairs:** pair two Music Assistant speakers in one room in Mantel Settings (Music's speakers), and Mantel shows them as one speaker everywhere: the Music page, Speakers sheets, the Side Pane, the Music and Now Playing blocks, home rooms and Plays On. Playing joins both at play time, so neither is held in a Music Assistant group and the pair can play with any other room. Volume goes to both. A Music Assistant group of exactly the pair's two speakers is used when the pair plays alone, and presets keep working.
- **Side Pane:** the clock's first digit is no longer cut off at the left. Security at Less fits on one line: the state, with what is open or unlocked at its right.
- **Room pages:** their tall tiles are always the Home app's tall pill. The Centered tile style is the Home Grid's alone.
- **Camera block:** the snapshot's time badge sits evenly in its corner.

## 0.1.98 - 2026-10-31

- **Side Pane Clock, Under the Time:** at More, a strip the clock's width under the time: Next Hours, the Sun (the day's arc from sunrise to sunset with the sun on it), the Moon (tonight's, drawn, and when it is next full or new) or Conditions (sunset, wind, humidity, UV). Sunset beside the date stays the default.
- **Side Pane Clock, weather beside the time:** the time and the temperature share a baseline, and so do the date and the sky. A right-aligned time has the weather at its left. At More the sunset is a line of its own. When Tapped opens the Weather page.
- **Side Pane:** the room under the last section matches the sides.
- **Home Energy over the Forecast:** the whole screen is blurred behind it, the sky as well as the land.
- **Music block:** Plays On lists the house's speakers and speaker groups.

## 0.1.97 - 2026-10-31

- **Glyphs at HomeView's size:** Centered tiles draw their glyphs about 15 % larger, near Apple's (about 30 % of the tile). Square cells are now recognized however small they come out (beside the Side Pane on a 1280 x 800 tablet they had the shorter tile's smaller glyph), which also fixes the calendar, camera, timers and weather blocks there.
- **Side Pane:** the Clock can show the weather beside the time, as the menu's header does (Beside the Time). The calendar lists events under their day (Today, Tomorrow, the weekday) with only the time under each. The space above the time matches the space at the side.
- **Screensaver:** Big Weather's big number can be the temperature or the time (Big Number), and it now stands on the landscape's ground with a soft shadow. Home Energy over the Forecast blurs the landscape behind it. Time Behind has Time Size, Time Height and Darken.
- **Music block:** Presets is now Playlists, and a Plays On option picks the speaker or speaker group a tap plays on.
- **Music First over the Forecast:** the time, the date and the weather show in the corner again while the music covers a Big forecast or its details (they were hidden unless the Forecast's Layout was Classic).
- **Fixes:** the radar's full-screen X is clear of the iPhone Duo's side strip; the Music page no longer says "Could not open that: no client" while it connects; the camera block lands exactly on each camera instead of a few pixels to the right; the Pages screen fades in once laid out instead of jumping; More's Calendar shows its glyph in the list, and its date sits upright and centered in the icon.

## 0.1.96 - 2026-10-31

- **Music without Home Assistant:** with Music Assistant connected, the speakers' state, covers, commands, Browse, search and Up Next come from Music Assistant directly, so music keeps working while Home Assistant restarts.
- **Covers and faces that fail:** never the broken-image "?". A cover that can't load shows the music note (never the previous song's art), a person keeps their last good picture, and an unavailable player shows its placeholder.
- **Backgrounds in any color:** one combined picker holds the Wallpapers (Ribbons, Petals, Shards, Pinwheel) and the six motion themes, with one Color list and Motion under it. The Clock screensaver uses the same picker.
- **Side Pane clock:** Face, Alignment (Left, Center, Right), Text Size, Weight, AM/PM, Flashing Colon, Date and Second Line, on All Screens or per screen.
- **Side Pane Now Playing:** an Album Art Background switch, and When Tapped opens Speakers, Volume, Browse and Queue in place or flips to the controls.
- **Side Pane Camera:** the still loads and refreshes every 10 seconds, with a Name option (hidden by default).
- **Music block:** a Shows option (Recently Played, Presets or One Playlist). **Live TV block:** pick its channel; on bigger sizes the channel's mark and name grow.
- **Small Now Playing's Speakers sheet:** the group's volume above each room's.

## 0.1.95 - 2026-10-31

- **Motion themes:** six new animated Wallpaper backgrounds (Aurora, Beams, Blobs, Dots, Meteors and Waves), each in any color you pick, with presets; still under Flat or Reduce Motion. The Clock screensaver's Background offers the Wallpapers and motion themes too.
- **Every block does something when tapped:** each Home Grid block opens its sheet or its page, with a When Tapped option.
- **Card picker:** every block is listed (To-do, Energy Rings, On Now and the rest), each size chip previews that size, and a card with no room can be dropped over the blocks it replaces, with Undo.
- **Names you give accessories win everywhere:** Security's Recent Activity, Left On, the Doors and leak lines, On Now and the Side Pane. A new **Also rename in Home Assistant** switch under an accessory's name renames it there too (the name only, never the entity id).
- **Music:** playing a song, album, artist or playlist from Browse replaces the queue, as Apple Music does, and only counts as started once the new music plays.
- **Day screensaver:** the corner clock and weather stay clear of the day and date, leaves fall and bats fly, the corner clock keeps its own minute, and the weather icon takes the face's dark ink.
- **Layout fixes:** banners center on the whole screen, over a Side Pane's edge too; the header's clock glow and chips' shadows are no longer clipped; sideways rows run under a side rail or the iPhone Duo's strip to the screen's edge; the Pages screen's Rooms folder has a proper top inset and, on a phone, is as wide as it can be with names on two lines; a camera block's name can be shown or hidden.
- **Settings, Advanced:** the font and glyphs are checked in Your Files instead of reported Missing, and Show in Sidebar appears only in Home Assistant.

## 0.1.94 - 2026-10-31

- **Home Grid blocks as widgets:** every block is redrawn after the HomeView widget mock-ups, at each of its sizes: Calendar (Small, Tall, Large, the month at Extra Large) and a new **To-do** block; the Thermostat's Big Number and its modes; Weather (Wide shows the next hours); Now Playing, Recently Played and Live TV; Timers (the ring is the pause, with a red Stop); Who's Home; the Vacuum's big keys and rooms to tick; Doors, Security, Power, Water and Battery; and new **Energy Rings** and **On Now** blocks. Scenes and Accessories gain Height and Color; every control reaches a finger's 44 px.
- **Edit mode on the Home Grid itself:** drag, resize, remove and add blocks right on the dashboard.
- **Centered tiles** draw their glyphs bare and large, as HomeView does; an Accessory block says its chosen Line Under Name.
- **More and Rooms** in the tab bar are app icons in their colors, in a bigger sheet on a tablet.
- **The Side Pane:** Now Playing at Less is a mini player (Speakers and Browse beside its volume) and at More shows the song's progress; Security says only what is open; Who's Home is spread evenly; its Clock is lined up.
- **Screensaver:** Time Behind's weather is back in the top-left corner; Clock's time is bright over a dimmed photo; light faces such as Day use dark ink; the Day art moves gently (still under Flat or Reduce Motion); the Forecast's corners no longer overlap.
- **Settings previews:** the screensaver preview is the screensaver alone at the screen's size, each change shown as it is made, without reloading a dashboard; the Appearance pages preview the look with a few of the screen's cards; All Screens' Appearance and Side Pane pages get previews too.
- **Choices as pictures:** the clock's Background, the Day face's Look, the Forecast's Layout and the sky's Backgrounds are picked from little previews.
- **Fixed:** an accessory's page opened straight from search (a renamed accessory, for one) waited for its data instead of saying it couldn't load; a block pager comes to rest exactly on its page.

## 0.1.93 - 2026-10-30

- **Time Behind, one place for the time:** the time is always upper center, the same spot and size on every photo; the photo's subject comes over it only where it covers part of the time, otherwise the time is in front. The weather sits under the time, centered, instead of beside it; on a phone it fits the screen, and the photo's title and what's playing no longer overlap.
- **Home Grid blocks, tidied at all five sizes:** every block now has the same inset from its edges (14 px on tiles, 18 on square cells, more in a Square screen's corners), pills inside a block follow its corners, and blocks with fewer things than spaces fill themselves instead of leaving empty rows. Fixed: the Thermostat XL dial running out of its column, the Tall clock's AM/PM cut off, the Scenes block's extra bottom space, the Vacuum L/XL card stuck at the top of its block, Now Playing Tall's corner buttons, and Weather XL's two columns not lining up.
- **The Vacuum block on square cells (HomeView)** reads like the blocks beside it: round controls at the top, the name and "Docked · 92%" at the foot.
- **A button added among accessories** (button or input_button) gets a second line, "Tap", like the accessories beside it.
- **The Side Pane's lists give way:** where the pane is short, the Calendar, To-do, Timers, Climate and Notifications get shorter and scroll inside, down to their heading and one row, before any section shrinks or is left out.
- **The Pages Screen** opens at its size with no animation, so it no longer jumps.
- **Photo Titles and Time Behind only where the photos show:** left on from Photos, they no longer carry over to Clock on soft photos, the Forecast, Glance, Month or Day; on Clock over sharp photos the Screensaver page now offers both toggles.
- **Settings tidied:** All Screens and each screen's page are in one order, with fewer one-row groups; Now Playing Options and the Side Pane's sections have pages of their own; the Screensaver page keeps one layout for every Show; "Same as All Screens" reads the same way everywhere. No setting changes.

## 0.1.92 - 2026-10-30

- **The new screensaver Shows work:** Glance, Month and Day were shown as photos, and Big Weather, Photo Titles, Time Behind and the Day face's look were ignored; they now reach the screensaver.
- **The Side Pane draws the same everywhere:** its dividers no longer come and go, its data (the weather above all) stays instead of disappearing, and it keeps its Width on every page.
- **Section Headings** (Side Pane, On by default): a title over each section except the Clock and the Weather. Each section can sit at the **Top or Bottom**, and has a **When Tapped** (its page, its sheet or nothing); tapping an event, a person, a lock or a thermostat opens its own sheet. Less, More and Full show more at each size, and the pane's player has Speakers and Browse again.
- **The Pages Screen:** no giant clock behind the icons unless you choose **Background Clock**, a lighter blur, icons that come in as Launchpad's, and a Weather icon showing the sky for the weather.
- **Columns use the width:** more columns extend a square grid at the same tile size until the width runs out; the editor says how many fit at full size.
- **Bright Glass On:** Home Only (the default) or Every Page. The album-art pane evens out dark covers, and a Security block keeps its own layout on square cells.
- **Rename a screen** in Settings with the pencil beside its name; its address, and every tablet and link that opens it, stays.

## 0.1.91 - 2026-10-30

- **The Side Pane takes the album art while music plays:** the whole pane becomes the song's blurred cover, edge to edge, with its other sections on it; it fades to the next song's cover, and back to the screen's glass when playback stops. The music section no longer sits in a box of its own. The screensaver's pane does the same.

## 0.1.90 - 2026-10-30

- **Looks:** eight complete setups for a screen (HomeView, Flat, Performance, Holiday Whimsy, Active Weather, Calming Backgrounds, Night & Bedside, Photo Frame), each setting the colors and accent, the background and sky, the tiles, the Side Pane, swiping, the screensaver and a layout for the screen's shape. A screen's **Looks** page lists every change as was → becomes; **Layout + Look** in the Home Grid editor sets the layout too; one Undo puts it all back.
- **Square tiles look like HomeView's by themselves:** Tile Style **Automatic** (the new default) centers the icon above the name on square cells and keeps the Home layout elsewhere. Square grids offer **2 to 6 columns**.
- **Wallpaper Motion:** Off, Slow, Medium or Fast; it stops when hidden, under the black screen and with Reduce Motion.
- **The Side Pane** takes the screen's glass (blurred in Blur and Bright Glass), has no headings (a thin line between sections) and a live preview on its settings page.
- **Bright Glass sheets and pop-ups** are readable over every wallpaper: a deeper tint, the page dimmed behind, room icons in white circles.
- **Fixes:** text in a square screen's corner tiles is no longer cut off; the shared blur behind each tile matches its corners; Big Number marks the setpoint with a dot, with a smaller dash and room for the name; the Side Pane's and its sections' icons show in Mantel.
- **Music: stereo pairs.** A room whose speaker is a Music Assistant group (two HomePods panned left and right) is one room; a preset's rooms are read from its group in Music Assistant, so a pair plays in Everywhere or Upstairs.

## 0.1.89 - 2026-10-30

- **A HomeView-style look, every part of it an option** (a screen looks as it did until you pick something): square cells on any screen and a **Square** (3 × 3) screen type; HomeView-style starters, with **Home with Pane** recommended for a landscape tablet; **Centered** tiles; a **Big Number** thermostat; an **Analog Numbers** clock; a **Cameras** face of up to nine stills; **Bright Glass** and twelve **Wallpapers** of our own that tint the tiles, on every surface but Mantel Settings.
- **Swipe Between Pages:** a sideways swipe goes to the next or the previous page of the tab bar, the highlight following; a Home Grid turns its own views first, and rows that scroll sideways keep their swipe (**Menu → Gestures**).
- **Side Pane:** one per screen, of the sections you pick (Clock, Weather, Calendar, Now Playing, Security, Camera, Timers, Energy, Climate, Who's Home, To-do, Notifications) at four sizes, beside Home, every page or the screensaver, on the left or the right. It takes over the screensaver's pane and Now Playing's side pane, with their settings.
- **The Pages screen:** after Home, an iPad-style home screen of Mantel's pages as large icons (live ones for Calendar and Weather, badges, a Rooms folder), a way around without a tab bar.
- **Nine screensaver faces:** Glance, Month, Day and Big Weather; Photo Titles; **Time Behind** (Mantel Photos cuts out each photo's subject on the server, on import and in the background, and uses only the photos where it works); and the Liquid, Giant Numerals and Scattered Numerals clocks.
- **More When Near:** a sensor that sees the space in front of a tablet ends its screensaver, through the Sleep Screen.
- iPhone Duo: Live TV's caption and ✕ stay clear of the side strip, and the docked Now Playing bar's plate runs under it.

## 0.1.88 - 2026-10-30

- **iPhone Duo, like a native app:** the page runs edge to edge again, under the system strip at the side, and keeps its content clear of it; the tab bar becomes a rail in the strip's empty lower part (Use the Side Strip, under Menu → Tab Bar, turns it off). An iPhone held sideways keeps its content clear of the Dynamic Island.
- **Home Grid editor: the other blocks make room.** Drag a block onto others and they slide into the space it left, or the nearest free spot, as you drag; Undo puts the whole move back.

## 0.1.87 - 2026-10-29

- **Appearance and Menu settings, reorganized** for All Screens and each screen: one Accent Color; Side Menu, Edge Tab and Tab Bar under Navigation, each a page of everything about it; a screen's menu follows All Screens one setting at a time. Old addresses open the new pages, and nothing on any screen changes.
- **Recommendations, never automatic changes:** a screen whose tablet draws under 45 frames a second suggests one lighter setting at a time; a screensaver showing a Home Assistant folder suggests importing it into Mantel Photos.
- **Less to load:** a screen loads only the card code it uses, without comments or indentation, and a browser keeps each file of a release instead of asking again at every start. Through Home Assistant's sidebar too, files go out compressed.
- **Lighter all day:** nothing runs under a tablet's black screen; updates are applied once a frame; old pages are let go; photos, album art and camera stills are sized for the screen, and tablets showing the same camera share one fetch; Reduce Motion stills the sky and the screensaver.
- **The log says once an hour** how long the minute check of who may see what takes, and how large the settings history is.
- The help's screenshots are WebP (79 MB smaller), and the developer-only scenery page is left out of the images.

## 0.1.86 - 2026-10-29

- **Performance shows each screen's startup and device.** About -> Performance lists how much each screen downloaded before its first screen, how many files, the time to first draw, its frame rate (5 seconds, measured while nobody is touching it and the screen is lit) and the device: memory, cores and screen. A tablet's latest summary is kept through a restart.
- **Performance shows Mantel's own work:** how long the once-a-minute check of who may see what takes, and how large the settings history is.
- **Fewer settings frames:** a change to the settings now reaches only the screens whose settings it changes, and the house's device list is serialized once.

## 0.1.85 - 2026-10-28

- **Backups in Mantel Settings.** A Backups page for the Owner: when the last one was made, Back Up Now (on the App only when you ask; nightly with Docker and the LXC), each saved backup to download or delete, Save Keys (both keys as one small file), and Restore -- an upload checked first, then put in place when Mantel restarts, with what was there moved aside, not deleted. A backup from another Mantel restores with that Mantel's keys file.
- **My Sessions, one row per kind of browser.** A browser that signs in again replaces its own session instead of adding one; each row opens to that browser's sessions, and Sign Out Everywhere Else clears the rest at once (the Mantel app stays signed in).
- **A linked HK Frontend's status rows follow What Counts.** Its dashboards in Home Assistant now leave out what each type's What Counts leaves out, as Mantel's own screens do (the pantry door off the Security page).
- **Power page:** a car parked at home and not plugged in is drawn without its cable.
- Ready for the public repositories: logos for both integrations and the App, translations Home Assistant's hassfest accepts, the guide as Mantel's wiki, and one table comparing Mantel, HK Frontend and Mantel Link.

## 0.1.84 - 2026-10-28

- **Speakers and Browse on a Home Grid's Now Playing block.** Either side of play and pause (a Tall block's top corners), each turns the card over: its back grows out of the block into the screensaver's music panel -- Speakers, Volume, Queue and Browse, with what plays at its foot. A tap outside, Escape or its X turns it back; it turns back by itself a moment after a pick starts playing.

## 0.1.83 - 2026-10-27

- **Edit mode on a blurred screen:** the pill you carry takes its blur with it. On an iPad the blur behind a carried pill used to trail it; now the pill blurs what is behind it itself while held, and rejoins the page's shared blur once it has settled.
- **A Home Grid that fits the screen no longer scrolls in Safari on an iPad.** Beside the docked menu, the page was the height of the window with Safari's toolbars hidden, so it scrolled by the toolbars' height.
- **A swipe on the tab bar no longer scrolls the page under it** (Safari then began hiding its own toolbar). Taps are unchanged.

## 0.1.82 - 2026-10-27

- **Tabs in Bar on phones.** A screen's Menu → Phones → Tab Bar (and Mantel Settings → Menu → Phones for the house) now chooses how many pages a phone's tab bar shows besides Home and More: 2, 3 (the default, as before) or 4.
- **All Screens → Appearance Style names the screens that keep their own look.** The line under it says, for example, "Home (Flat) keeps its own look, so this doesn't change it", and each name opens that screen's Appearance.

## 0.1.81 - 2026-10-27

- **Edit mode with Reduce Motion:** each pill's dotted frame now sits evenly around the pill. A room's pill is drawn 8px wider than its own element, so the outline used to cut across its right edge.
- **Turning Flat off reaches the scenes row at once.** On a page with nothing changing, the scenes row's pills kept Flat's dark plates after the screen was switched to another look.

## 0.1.80 - 2026-10-26

- **Edit pages in place.** Owners and Admins can arrange a page from the page itself. Edit mode is not offered at a wall tablet.
  - **Opening it:** **Edit Page** in the side menu or the tab bar's More, or **Edit This Page** in a detail sheet's gear.
  - **In Edit mode:** pills wiggle (or get an outline with Reduce Motion on). Hold a pill briefly to pick it up and drag it within its group; a plain swipe still scrolls. Tap a pill's size badge to make it **Tall** or **Regular**.
  - **Where it works:** room pages, Home's room sections, Favorites and scenes row, a room's scenes row, and the Lights, Climate, Water, Security and Vacuums pages. Lights, Climate and Water follow each room's order, so the bar says when a move there reorders the room too.
  - **The menus:** the side menu, the tab bar and its More sheet can be reordered as well: drag a page between Top and Categories, hide one, or drop a tab on More.
  - **Room Order sheet:** the **Rooms** button in the Edit bar opens a list of the screen's rooms to drag, with Move Up / Move Down and an A to Z reset.
  - **Saving:** nothing is saved until **Done**, and **Cancel** puts everything back. If someone else changed the same layout meanwhile, Done says so and offers Reload or Save Anyway.
- **Pages redraw after a settings change.** A Mantel page used to show a save only after a reload. Now it redraws at once for your own save, and for another device's once nobody has touched the page for 30 seconds.
- **Versions for every layout save.** The accessory saves (`accessory/order`, `page_order`, `room_scenes`, `set`) and `settings/set` take an optional `expect_version`. An older version is refused as `conflict` and nothing is written. `panel/get` returns `versions["accessories"]` and `versions["house"]`. A linked HK Frontend now receives Mantel's version numbers in each settings frame, so its saves are checked against Mantel's.
- `/api/me` reports `at_tablet`.

## 0.1.79 - 2026-10-26

- **Mantel Link can pair again by a code inside Home Assistant.** On a Mantel run as a Home Assistant App whose Mantel Link brought its own credential, a second pairing at the App's own address (`http://<App>:8099`) would have been refused by 0.1.78's address check. The App's address now always counts as Mantel's own.

## 0.1.78 - 2026-10-26

- **Taking access away takes effect at once.** These end their open connections immediately instead of up to a minute later:
  - signing someone out, disabling them, or lowering their role;
  - revoking a wall tablet or a Home Assistant link;
  - unlinking a Home Assistant user.
  The connections that close are screens, talk-back, the Music Assistant page and Home Assistant dashboard feeds. Turning off Allow Control of the House also closes a Music Assistant page Mantel had signed in.
- **Renames reach open pages.** An area, device or entity renamed in Home Assistant shows on open dashboards and in Mantel Settings without a reload. Each page hears only of changes it may see, and the registry is served from a cache, so the Home Grid editor's previews no longer re-read about 2 MB each.
- **Two editors no longer overwrite each other.** If someone else saved a screen's Home Grid while you were editing it, Save (and Copy Layout To…) says "This screen changed since you opened it" and offers Reload or Save Anyway.
- **House settings follow your place.** Mantel now stores only the house settings you changed, as HK Frontend does, so the sky's hemisphere and the US-only themes come from Home Assistant's location even after a save. Settings saved by an older Mantel are converted once at start-up, as a version in the settings history. Seasonal decorations switched from Home Assistant no longer leave the sky half-set.
- **Pictures are processed in their own worker process,** one at a time. Photo and file processing (decoding, re-encoding, finding faces) no longer runs in the server process. The server no longer loads ONNX Runtime, originals are progressive JPEG again without slowing other screens, and a picture that crashes the worker is refused.
- **Mantel Link pairing protocol v2.** The pairing proofs name the address Home Assistant used, and Mantel refuses an address that isn't its own, so a look-alike relaying the exchange can't learn the credential. Older Mantel Link still pairs.
- **About → Performance** (Owners and Admins) shows each wall tablet's time up, memory, reconnects and slowest start over the last 24 hours, with Mantel's update fan-out time, Home Assistant's event rate and the connected screens. The figures are kept in memory only: none older than a day, and none survive a restart.

## 0.1.77 - 2026-10-26

- **Wall tablets recover after sleep.** A tablet that wakes, or comes back on the network, checks its connection to Mantel and reconnects within seconds if it went quiet. It also checks every 45 seconds while on screen, so it no longer shows stale states until someone reloads it. Mantel Settings now retries its own start, as the dashboard does.
- **Every route declares who may use it.** Each of Mantel Server's routes now says who may call it, from which door, and what it records, and a test keeps it that way. These now appear in the Audit Log:
  - adding or removing an authenticator app, a passkey or a keypad PIN;
  - revoking a session, an app or a Service credential;
  - push sign-ups, default screens and the setup guide.
  Every change's row is written before the change, so nothing changes without one.
- **Tighter wall-tablet access.** An Owner or Admin signed in at a wall tablet can no longer reach the roles, feature, settings-import or status pages. Mantel Connect can be managed from a trusted Home Assistant sidebar, as Service credentials can.
- **No more false migration warning.** The migration check compares the database's actual structure instead of file checksums, so the house no longer logs "migration changed after it was applied" on every start. A real schema difference still warns and names the table or index.
- **Smaller files, same behavior.** The detail sheets, Mantel's feature host, the settings store and the Mantel Settings page are each split into smaller files. Nothing you see changes.

## 0.1.76 - 2026-10-26

Local Home Assistant App update for the house: the engineering audit's second pass.

- **Security (the engineering audit's second pass, [register](docs/development/Audit-2026-10-second-pass.md)):**
  - A linked HK Frontend can read, as the person linked to a Home Assistant user, only the feature reads its dashboards forward: no longer a person's saved data, settings history, Mantel Photos or camera streams. Those relayed reads end, or follow a new role, as soon as the person is disabled, demoted or linked to someone else.
  - Linking a Home Assistant user to a person (or merging one into a person) asks the Owner or Admin to confirm it is them when away from home, as adding a passkey does; making a Home Assistant user a wall tablet is done on the home network only; unlinking ends that user's "Sign in with Home Assistant" sessions too.
  - Adding an address that may show Mantel in a frame asks for a fresh sign-in away from home, as the Sign-In Address does. The app's web view signs out when its app's credential runs out.
  - Turning Allow Control of the House off ends a doorbell talk already in progress. Turning on Changes from Home Assistant is written to the Audit Log before it takes effect.
- **Reliability:** stopping Mantel closes its open screens at once instead of waiting until Docker or Home Assistant kills it, and closes the database. `update.sh` and the LXC's update make a backup before they start new images, and stop if it fails; a fresh LXC install backs up every night; each backup is read back once written. The "migration 0015/0017 changed" warning at every start is gone.
- **Photos:** a large photo upload no longer pauses every screen (up to 0.75 s for a 48 MP picture); uploads are decoded one at a time; pictures above 64 megapixels are refused (100 before); a face-detector failure no longer marks photos "no faces" for good. Camera live views are capped per screen (16) and in all (64).
- **Mantel Settings:** a page that failed to load tries again when you open it again; the pairing code's page no longer redraws every 4 seconds; the Home Grid ignores, rather than breaks on, a malformed stored block.
- **Screens:** the timer strip's Restart, +1 min and Finish work in Mantel (they did nothing there); turning control of the house off takes the controls away on open pages; a page that could not start (Mantel restarting) tries again instead of staying blank; the Home Grid clock comes back after you leave the page and return; thermostat and alarm sheets no longer leave listeners behind.

## 0.1.75 - 2026-10-25

Local Home Assistant App update for the house.

- A tab bar rail on a phone held sideways hugs its tabs, as on an iPad: it was drawn at a phone's thickness but sized for a tablet's, which left about 40 px of empty rail above the first tab and below More.

## 0.1.74 - 2026-10-25

Local Home Assistant App update for the house.

- Home Grid: a view out of sight is no longer drawn while it rests. On an iPad, a camera or a room's pages from one view could show through at the edge of the next.
- Home Grid editor: the icon at the top of the Screen and block settings sits in the middle of its square.
- Detail sheets, reviewed at every size (two phones upright and on their side, iPad upright and on its side, the large iPad, the car) in Safari's engine, every kind of sheet:
  - On a phone held sideways, nothing scrolls any more: the alarm's keypad sits beside its code field and arm buttons; the timer's ring beside its buttons and week; an automation's controls beside its week; the water heater's ring beside its modes and readings, as the thermostat's; a person's day beside the map. The humidifier's slider, which had gone missing there, is back.
  - On a phone held sideways, a control and what is beside it sit centered as one group (a shade, an awning, a light's colors, the vacuum), not the control against the left edge; a door's day strip runs to the edge.
  - On a small iPhone (an SE), the media and sensor sheets fit: the sheet takes 20 px above and below, and the cover is a step smaller. A color light's favorites fit across.
  - The camera's X sits as far from the top as from the right, and its volume slider is easier to catch. The event's color dots take a larger tap.
  - The water heater's mode names no longer break mid-word.
- `tools/headless/sheet_review.py`: every kind of detail sheet at eight screen sizes in WebKit, measured for fit, scrolling, balance, the X and tap sizes, with contact sheets to look over.

## 0.1.73 - 2026-10-24

Local Home Assistant App update for the house.

- Home Grid editor on a touch screen: swiping up or down scrolls the card list instead of picking a card up. Drag a card sideways towards the grid, or press and hold it, to carry it; a tap still opens its preview.
- Home Grid: **Hide Box** on any block, **Show Boxes** for the whole screen, and **Fill the Screen** to let a grid grow past its own size (on for phones). The nightstand starters draw without boxes.
- Home Grid: the Calendar block's **Month View** (today circled, a dot on busy days; a tap opens that day on the Calendar page) and the Weather block's **Big Temperature**, with a new Tall size, as StandBy draws them. The nightstand starters use both.
- Home Grid: clock faces follow the screensaver's 24-Hour Clock (they showed 24-hour time), and a face too large for a Tall block is scaled to fit.
- Home Grid: **Views** (Screen → Views): up to four whole layouts on one screen, a swipe apart, with dots to tap; a swipe on a block that swipes its own pages stays the block's. Phone, Landscape gets a StandBy starter of two views.
- A phone held sideways has the side rail its screen asks for (Tab Bar Position Left or Right); only a narrow window keeps the bar along the bottom.
- Home Grid: **Night Mode** (Screen → Night): the screen one dim red on black, at night between two times or always, as StandBy has it. Home only.
- A Home Grid beside a tab bar rail that rests small (Start Small) or hides centers on the whole screen; the rail's room comes back as it opens.
- Detail sheets on a short screen (a phone on its side, the car): each sheet is the screen's height, the control on the left at full height with what it reads and its buttons centered beside it. The thermostat's ring sits beside its modes and fan; media's cover beside the track; a sensor's reading beside its chart; an event beside its day. Nothing scrolls. Tablet and phone sheets are unchanged.

## 0.1.72 - 2026-10-24

Local Home Assistant App update for the house.

- Home Grid: six more blocks from the pages: Power, Music (choose speakers, then a playlist), Doors & Locks, Live TV, Water, and an Extra Large Thermostat with its readings, modes and fan beside the dial. Each reads what that page is set up with and updates live.
- Home Grid: **Screen Type** in the editor sets the grid for a phone (portrait or landscape), a tablet (portrait or landscape), a large tablet or a car, re-packing the blocks and asking before any are dropped. Phones start without the top band. A phone on its side gets nightstand starters.
- Home Grid: the Clock block comes in every size, as HK's digital clock or one of nine screensaver faces (Analog, Flip, Neon and more), with or without its box; a face fills its block.
- A Home Grid beside a tab bar on the left or right uses the screen's full height (the bar no longer shrinks the whole grid).
- The tab bar has **Labels**: Icons and Names, or Icons Only for a slimmer bar or rail.

## 0.1.71 - 2026-10-24

Local Home Assistant App update for the house.

- Home Grid: a Large or Extra Large Security block is the alarm keypad, and a Large or Extra Large Vacuum block is the vacuum's controls with Clean Areas below them.
- Home Grid: **Show When** takes rules. A block shows its own card by default and switches to another while a rule's conditions hold (up to four rules of up to three conditions each). New conditions: a time-of-day window and the alarm disarmed. Blocks saved with Otherwise Show keep working.
- Home Grid: a camera block can follow motion in its cameras' rooms, or an input select, as the camera strip does.
- Home Grid: the Calendar block has **Days** (1 to 7), scrolls its events inside the block, and opens an event's details on a tap.
- Home Grid: a room block leaves out the house's Hidden Accessories, as the room's page does.
- An iPad in Safari no longer scrolls a Home Grid that fits the window, with the tab bar above or below.

## 0.1.70 - 2026-10-24

Local Home Assistant App update for the house.

- The Home Grid editor opens on an iPad and other touch screens (it showed only "Arrange Home Grid on a desktop"). A window narrower than 900 pixels says so and offers Open Anyway.
- Mantel Settings follows the device's light or dark appearance again, and switches when the device does.

## 0.1.69 - 2026-10-24

Local Home Assistant App update for the house.

- The Home Grid editor says what its live preview is waiting for, or the problem it hit, and after about 30 seconds lets you arrange blocks without the preview.

## 0.1.68 - 2026-10-24

Local Home Assistant App update for the house.

- The Home Grid editor waits for its preview on a slow connection instead of giving up after 20 seconds, and says it is loading; a card's preview is no longer rebuilt after every change.
- Pages load lighter: the registry is compressed and answered "not changed" when the browser already has it, and the web app's JavaScript and other text files are served compressed.

## 0.1.67 - 2026-10-24

Local Home Assistant App update for the house.

- A Home Grid block that swipes keeps its pages inside its own rounded edge while they move, so nothing slides over the blocks beside it, and its shadow stays steady.
- Seven starter layouts (Tap Weight; Glance Up, Touch Down; Room Focus; Music & Scenes; Security & Cameras; Family Hub; Essentials) plus Start Empty, each shown with a map of the blocks it would put on your screen.
- The Glass looks' Photo and Landscapes backgrounds gain Flat's Image Look: Original, or tinted Soft, Balanced, Rich or Washed with your accent or your own color, and Strength, Depth, Brightness and Fade. Off by default.

## 0.1.66 - 2026-10-24

Local Home Assistant App update for the house.

- Swiping a Home Grid block in the Blur look keeps the frosted background lined up with its cards (0.1.65 let it slide out of line in Safari).
- New room blocks, from the editor or a starter layout, scroll through all their accessories (Accessories → Scroll All). Rooms already saved keep their setting.

## 0.1.65 - 2026-10-23

Local Home Assistant App update for the house.

- Home Grid blocks that swipe (rooms, cameras, thermostats, scenes, accessory groups) follow the finger themselves instead of the browser's scroll-snap. A fifth of the way across, or a flick, turns the page, and a swipe that starts on the page dots works too. Up-and-down scrolling, taps and press-and-hold dimming inside a block still work.
- The Home Grid editor has its cards on the left: drag one onto the grid, where its outline shows where it lands, or click it for a live preview and Add. A block's settings are reorganized into Size, Content (one Show choice, then only the options that apply), Appearance and Show When. Undo, Delete and Start Empty are new, and block labels no longer cover the cards' own titles.
- Fixes from the Home Grid audit: a conditional block picks up changed options, an Accessory Group fallback can be saved at Wide, and Security doesn't mention entries in a house without door or window sensors.

## 0.1.64 - 2026-10-23

Local Home Assistant App update for the house.

- Standalone Home Grid accessories and scenes reuse the room-page tile builders for saved glyphs, colors and state-specific appearance. Grid sizes and caption choices stay in place.

## 0.1.63 - 2026-10-23

Local Home Assistant App update for the house.

- Room blocks offer Summary or Scroll All Accessories. The scrolling option includes the room's supported controls while preserving tile sizes and horizontal room paging.
- Coffee Maker icons resolve to the bundled coffee-maker glyph. Button helpers such as Good Morning have a default icon, and unavailable entity icons fall back to their domain icon.

## 0.1.62 - 2026-10-23

Local Home Assistant App update for the house.

- Accessory Groups combine selected accessories into fixed-size tiles and automatic or individually arranged swipe pages, with clearer page controls in the editor.
- Accessory captions can show state, brightness, a selected attribute with an optional unit, or be hidden.
- Person detail sheets fit their contents and scroll on short screens.
- Desktop card paging supports mouse dragging and trackpad/wheel input without resetting on state updates. Header chips align right and scroll when needed.
- Group controls appear in accessory lists and Lights without automatically counting their members twice. Ignore Announcements recognizes HA service events and speaker counterparts.
- Thermostats and other paged cards use shared-layer blur correctly. Page-control pills grow to enclose their dots.

## 0.1.61 - 2026-10-23

Local Home Assistant App update for the house.

- Home Grid placement guides, selection outlines and drag outlines match the cards’ corner radius at every preview scale.
- Starter layouts live inside collapsed Screen Settings while editing a layout.
- Room controls distinguish One Room from Swipe Between Rooms. Starting Room now controls the opening page and idle return, including explicit room choices on a desktop.

## 0.1.60 - 2026-10-23

Local Home Assistant App update for the house.

- Home Grid keeps fixed tall-tile proportions, scales uniformly to fit other displays, and adds a Grid Scale control.
- Room and scene groups support six columns by two rows. Sparse room groups keep empty rows, and accessory circles retain their standard size.
- Home Assistant person portraits load through Mantel, with initials when an image fails.
- Camera blocks keep one selected camera. Screen settings collapse and header clock/weather can be hidden independently.
- Thermostats share the card appearance; page dots are centered; picker icons and sample readings are complete.
- Larger weather cards show additional readings and forecasts, with an optional Sky background.

## 0.1.59 - 2026-10-23

Local Home Assistant App update for the house.

- Home Grid's searchable card picker shows live previews and available sizes, with options and conditional fallback previews.
- Room and scene groups have surrounding tiles, fuller scene rows and clearer page dots. Each group supports background color, opacity and blur.
- Music artwork and track information align, with more space around the progress bar. Weather, camera, security and timer cards have updated layouts and controls.
- The picker and settings scroll independently while the dashboard preview and editor toolbar stay visible, including on shorter screens.
