# Changelog

## 0.1.172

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
