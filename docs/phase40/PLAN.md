# Phase 40: Mantel on the iPad and the Apple TV (plan, 2026-12-01)

**Status: built 2026-12-01 (Build log, at the end): the Apple TV app, its Top Shelf, the Apple Watch app and the iPhone
and iPad additions on mantel-ios main (960b73f), uploaded to TestFlight; the live camera route on this repository's main,
NOT on the house (a hotfix needs the owner's OK). Step 0 on a real Apple TV still to do.
Mockups of the TV's Home and Cameras (decision 8): the private canvas "Mantel for Apple TV — Home and Cameras",
https://claude.ai/artifact/UikwafCoC1uN6bFqryv1Jb (2026-12-01; Home A tiles, Home B words and a hero camera, Home A
quiet at night; the camera grid, one camera full screen, Picture in Picture).**

- **Line numbers** are left out on purpose. Search for the names.
- **Two repositories.** The apps are `jazzphone/mantel-ios` (`/Volumes/data/mantel-ios`); the server's part is here.
  A tvOS target in mantel-ios reaches the Mac app only if `Common/` changes (mantel-mac's `ios/` submodule).

## The ask (the owner, 2026-12-01)

"I'd like to ship tvOS and iPadOS functionality with the Mantel app. iPad should be pretty easy to implement if not
already... tvOS will need some though. It should show things at a glance about the home, options to show security
cameras... etc." Then, of the first thoughts: "Write the plan".

## Where things stand

| | Today |
|---|---|
| **iPad** | **Already shipped.** The iOS app is universal (`make_project.py` `IOS`: `TARGETED_DEVICE_FAMILY` `1,2`; `Config/Mantel-Info.plist` has all four iPad orientations; the app's sheets use `.presentationSizing(.form)`). The screens are the HK web app in `HouseWebView`, which already draws iPad sizes; Settings got its iPad layout in phase 10 (10.1). Phase 10's own note, never done: "Split View / Stage Manager and the keyboard on a real iPad". |
| **Apple TV** | **Nothing of ours runs there.** Phase 31 draws Mantel's notifications as a HomeKit camera's alert (built, step 0 on a real Apple TV still to do). |
| **What a native app can read** | The `/api/app/*` routes the CarPlay pages use (phase 36's twelve pages, `apps/app_watch.py`, `app_today.py`, `app_activity.py`, `app_house.py`, `app_power.py`, `app_tv.py`): cameras as stills, weather, people, timers, laundry, vacuums, energy and power, Timeline and its summary, recent alerts, TVs; `client.states` / `client.kind` for security, climate and locks; every action a `Command` through `/api/app/command`, as its principal, audited. MantelKit (`MantelClient`, `AppPages.swift`, `Models.swift`) already decodes all of it. |

### What tvOS does not have, and what each means here

1. **No web view.** WebKit isn't on tvOS, so none of the HK web app runs there. The TV app is native SwiftUI, a third
   way the house is drawn (the web app, the CarPlay pages, the TV). That is this phase's real cost, and why the TV
   shows a curated set of pages, never "everything the website does".
2. **No `ASWebAuthenticationSession`.** Phase 10's sign-in (PKCE on Mantel's sign-in page) can't run on a TV, and the
   pairing QR goes the wrong way (a TV has no camera). Step 3 adds the device grant: the TV shows a code, a phone
   approves it.
3. **Notifications are badges only.** No banners on tvOS. Phase 31's camera alerts are the TV's banners; this app
   doesn't try.
4. **No widgets, no screensavers, suspended in the background.** The glance is the open app and its **Top Shelf**
   (the row above the app's icon when it is in the top row). Top Shelf is a snapshot tvOS asks for when it chooses,
   never live.
5. **Focus, not touch.** Every control is reached by the Siri Remote's focus; nothing small, nothing dense, read from
   across a room.

tvOS is **not** template-bound like CarPlay on a HomeView: the TV app draws what it likes.

## Part A: the iPad pass (mantel-ios, and the web app where it shows)

**A1. Check what ships, on a real iPad and the Simulator.** In WebKit (it is the app), at:

| Size | Why |
|---|---|
| 11" and 13" full screen, both orientations | the usual |
| Split View 1/3, 1/2, 2/3; Slide Over | the page reflows while running (phase 10 never saw it) |
| Stage Manager, a small window and a resized one | widths the web app never sees on a tablet |
| a hardware keyboard and trackpad | focus rings, hover, the Escape key closing a sheet, Command-W |

and the native parts the web app doesn't draw: `NowPlayingSheet`, `Common/MusicPanes.swift` (laid out for a phone
first), the app's menu (`AppMenu`), `SetupView`, `LockView`, the widgets at iPad sizes, the Live Activity. A fix in the
web app follows DESIGN.md's Rules (CLAUDE.md, "Design"); a fix in Swift stays in mantel-ios.

**A2. A wall-mounted iPad (decision 1).** The Android app made a tablet a Wall Tablet by a claim code
(`identity/device_claim.py`: the app opens `/device/claim#<code>` in its own web view, which becomes the tablet). The
iPad app does the same from its menu: **Use as a Wall Tablet...** asks for the code, `HouseWebView` opens the claim
page, and the web view's cookie makes it the tablet (its role, its room, its screens). While it is one:
`isIdleTimerDisabled`, no Face ID lock, the app's own chrome hidden. What iOS won't let an app do, said plainly in
the app: turn the screen off (the Sleep Screen draws black at the lowest brightness instead), or keep itself in front
(Guided Access, which the owner turns on in iOS Settings).

## Part B: Mantel for Apple TV

### B1. The target (mantel-ios)

- `MantelTV/` (SwiftUI, the app), `MantelTVTopShelf/` (the extension, step 6), both generated by `make_project.py`
  (a `TVOS` settings block beside `IOS`: `SDKROOT appletvos`, `TARGETED_DEVICE_FAMILY 3`, the deployment target from
  decision 7).
- **The same bundle id as the iOS app**, so the TV app is the same App Store record and TestFlight app ("Mantel Smart
  Home"): Apple's rule for universal purchase. The Keychain group (`MantelKeychainGroup`) and app group as the iOS app.
- **MantelKit on tvOS**: `Package.swift` `platforms` gains `.tvOS(...)`. What it uses is on tvOS (Foundation,
  CryptoKit, Security, Network's Bonjour browser, UIKit for `HouseGlyph`). `DeviceKey` already falls back from the
  Secure Enclave to a Keychain key when `SecureEnclave.isAvailable` is false (step 0 says which an Apple TV gets).
  `swift test` runs on the tvOS Simulator too.
- **`Common/` is not linked as it is.** `SessionModel` signs in with `AuthenticationServices` and reloads widgets;
  the TV gets its own small `TVSession` (sign-in by code, refresh, the pin check through `/api/app/hello`), and reuses
  what is plain (`MusicModel` later, if decision 3 wants music).
- `tools/testflight.py` learns `--tv` (an `appletvos` archive, uploaded as a tvOS build of the same app).

### B2. Signing a TV in (server + TV): the device grant

**Superseded (2026-12-01, built instead):** the owner chose the TV signs in AS THE PERSON (decision 2), and a server
change would need a house hotfix, so the iPhone hands the TV a pairing code of its own over the home network
(MantelKit `HandOff`: a committed key, six digits both screens show, the `mantel://pair` link sealed with ECDH +
AES-GCM; the iPhone's web view makes the code with `POST /api/app/pairing`). Nothing below is built; it stays the
plan for a TV added from any browser.

RFC 8628's device authorization grant, on top of phase 10's tokens and DPoP:

1. The TV finds the house (MantelKit's `_mantel._tcp` browser; an address typed in otherwise), checks it with
   `/api/app/hello`, and asks `POST /api/app/device-code` {`client_id: mantel-tv`, `device_name`} with a DPoP proof:
   `{device_code, user_code: "ABCD-2345", verification_uri, interval, expires_in}`. **On the home network only**, the
   claim code's alphabet and limits (ten minutes, five tries a minute an address), kept in memory.
2. The TV shows the code large and a QR of `https://<house>/app/link?code=ABCD-2345`. A person opens it on a phone,
   signed in (every factor Mantel has works, as phase 10's page), and sees **Add the Apple TV "<its name>"?** with its
   room and role (decision 2). **Allow** is a POST with the session's CSRF token.
3. The TV polls `POST /api/app/token` (`grant_type=urn:ietf:params:oauth:grant-type:device_code`, the same DPoP key)
   at `interval`; once allowed, it gets the access and refresh tokens bound to its key, as phase 10's apps do.
4. Audited: `device.enroll` by the person who allowed it, `via: device_code`. The TV appears in Settings with the
   tablets and phones (rename, change its room or role, Remove), and a removed TV's next request is refused.

`identity/` gets the grant beside `device_claim.py`; `apps/app_auth.py` the new `grant_type`; `/app/link` a page of
`identity/login_page.py`'s kind. Every route declared (`tools/route_table.py --write`).

### B3. Live cameras on a TV (server)

AVPlayer plays HLS, and it fetches every playlist and segment itself, without the app's DPoP proof. Phase 35's keyed
stream (`cameras/stream_keys.py`, `/go2rtc/key/<key>/`) already solves that for Live TV. It grows a **camera** grant:

- `POST /api/app/camera/stream` {`id`, `quality: low|main`} -> `{url}`: a key for that camera's go2rtc stream (the
  `low` one for a grid, the main for full screen), re-asked as its principal on every request (`Go2rtcStreams.may`,
  `Authz.refresh`), as Live TV's are.
- **A short life for a camera's key** (minutes, renewed by the TV while it plays), not Live TV's eight hours.
- Which cameras play as they are and which need a derived HLS stream (as Live TV's `<name>_hls`: HLS needs AAC or no
  audio, and two `#audio` on one go2rtc stream drop the picture) is step 0's finding. A camera that can't play live
  shows its still, refreshed.

**Built (2026-12-01, branch `tv-camera-stream`, not on the house):** `POST /api/app/camera/stream` {`id`, `quality:
main|low`} -> `{url: "/go2rtc/key/<key>/api/stream.m3u8?src=<stream>&mp4", expires_in: 600}` (`apps/app_camera_stream.py`):
400 for a bad body, 404 without Mantel's own go2rtc (the HA App), 403 when `Authz.may_view` refuses (the offer's question,
asked first), 409 `not_direct` for a camera whose video isn't in Mantel's go2rtc, 503 when go2rtc can't. Every direct
camera (and an HA camera whose Video From is Direct) plays through a derived `mantel_cam_<slug>_<quality>_hls` stream,
Live TV's recipe (`live_tv.hls_source`: the picture copied, the sound as AAC), until step 0 says which need it. The key
lives ten minutes; asked again by the same credential it is the same key, renewed. Each fetch holds both streams
(`cameras_direct.hold`, 30 s); they go after the hold and the 5 s grace, and the key with them. No audit row (watching
is not a command). Tests: `tests/test_app_camera_stream.py`.

### B4. The app

Its pages, in tvOS's top tab bar. Their look comes from mockups the owner picks (decision 8), as phase 36 did for the
HomeView; the house's colors and glyphs (`HKGlyphs`, `HouseGlyph`) carry over, DESIGN.md's values where a native TV
screen has the same thing.

1. **Home: the glance.** One screen read from the couch (decision 4 picks what is on it). Proposed: the time and
   weather; **Security** (the alarm's state, locks, open doors and windows, the garage) as one line that turns into a
   warning when something isn't as it should be; who's home; what is running or done (laundry, the dishwasher,
   timers, the vacuum); the house's power now; and a row of camera stills, any one a click from full screen. It
   refreshes while it is in front (every 10 s; security and timers as `client.states` of only what it shows), and
   reads nothing while the app is in the background.
2. **Cameras.** A grid (2 x 2, 3 x 2) live where step 0 says the TV keeps up, else stills; a click is full screen with
   its light and lock (`CameraList.keys`), swipe for the next. **Picture in Picture** (step 6): a camera kept in a
   corner while you watch something else, if tvOS keeps it over other apps (step 0).
3. **Security, Climate, Energy, Timeline**: the CarPlay pages' models, drawn for a TV. Live TV only if decision 3
   wants it on a TV that is already a TV.
4. **Controls** (decision 3): every one a `Command` through `/api/app/command`, as the TV's principal, audited.
5. **Staying on** (decision 5): the tvOS screensaver as any app, or the glance kept on (`isIdleTimerDisabled`) while
   Home is in front.

**Top Shelf** (step 6): `TVTopShelfContentProvider`, a sectioned row: the security line and up to six camera stills,
each opening the app at that camera. It reads with the app's credential (the shared Keychain group) when tvOS asks.

## Steps

| Step | What | Where | Done when |
|---|---|---|---|
| 0 | **The Apple TV probe**, with the owner at one Apple TV: a throwaway tvOS build from Xcode plays two or three cameras' HLS through keys made by hand; a 2 x 2 grid's frame rate; Picture in Picture over another app; `SecureEnclave.isAvailable`; the tvOS version of each of the house's Apple TVs. Phase 31's step 0 can share the sitting. | both | the findings written into this plan |
| 1 | **iPad pass** (A1), and A2 if decision 1 says so | mantel-ios, web | every size above checked in WebKit; the fixes pushed; a TestFlight build |
| 2 | **The TV target** (B1): MantelKit on tvOS, `MantelTV` showing the house's name after a hello, `testflight.py --tv` | mantel-ios | a TestFlight build on the Apple TV |
| 3 | **Sign-in and camera keys** (B2, B3) on the server, the TV's role (decision 2) | mantel | the unit tests below; a house hotfix with the owner's OK |
| 4 | **Home and Cameras** (B4 1-2), from the owner's mockup picks | mantel-ios | on the Apple TV, the owner's look |
| 5 | **The other pages** (B4 3) and the controls (decision 3) | mantel-ios | on the Apple TV |
| 6 | **Top Shelf and Picture in Picture** | mantel-ios | on the Apple TV |

## Checks (the budget: nothing grows `full`)

- **Main suite, milliseconds:** the device grant (a code is single use, expires, works on the home network only,
  rate-limited; a token is bound to the DPoP key that asked; a refused or removed TV gets nothing; the audit rows); the
  camera key (one stream only, its principal re-asked, a revoked grant opens nothing, its life, a wrong key is a plain
  404); the TV's role in `rbac.py`'s tests.
- **MantelKit:** `swift test` on the iOS and tvOS Simulators.
- **No new browser check.** The iPad pass is by hand (A1's table; `tools/headless/house_twin.py` for the house's own
  screens at an iPad's size). The TV app is checked on the Apple TV and in the tvOS Simulator at 1920 x 1080, by hand.

## How it's built

The building session runs Opus 5.5 at Medium effort and gives agents Sonnet 5.5 at High effort. Step 3's sign-in is
the exception: it is identity work, built or reviewed by an Opus agent (say why in its brief). Every house hotfix and
release waits for the owner's OK for that release.

## Decisions for the owner

1. **A wall-mounted iPad (A2):** build it in this phase (recommended if an iPad will hang on a wall), later, or no.
   **As built:** Use as a Wall Tablet… in the app's menu (claim code; screen stays on, no Face ID lock).
2. **Who a TV is:** **a device with its own role, "Apple TV"** (recommended: anyone in the room holds the remote, so
   it shouldn't be the person who added it), or the person who approved it.
   **Answered (2026-12-01): the person** ("sign in as me, to not confuse the user"). The Watch likewise.
3. **What a TV may do:** view only; **view plus a short list: scenes, lights, a lock with a confirmation, never the
   alarm** (recommended); or whatever its role allows. And: music (MA) on the TV, yes or no?
   **As built (the owner: "build the app fully"):** the recommended list (scenes, lights, locks and garage doors with a
   confirmation, a leak's Turn Off Water, thermostats, fans, a laundry Done's Clear, Now Playing's pause; never the
   alarm), and Now Playing on Home; no music browsing on the TV.
4. **The glance:** keep, drop or add to B4 1's list.
   **Answered (2026-12-01), from Home A's review:** add a row of scenes (Movie Time, Good Night...); every plate and
   row is a focus target and a click opens its page or sheet, or asks first ("Close Garage Door?"); the next calendar
   event under the date; Inside beside the weather (Climate's plate gave its room to Now Playing); Now Playing (what
   and where, Pause); Lights On in the running plate; a Done cleared with one click. **Safety alerts** (smoke or CO, a
   leak, the alarm going off) take the clock's place on Home as a lit plate with the one action that helps ("Turn Off
   Water"), the time moving to the tab bar's left: never full screen ("a user may use the app to look around at
   what's going on"). No in-app doorbell takeover: the app is rarely open when it rings (phase 31 covers that).
5. **Staying on:** **the tvOS screensaver as for any app** (recommended), or the glance kept on while Home is in front.
   **As built:** the screensaver, as for any app.
6. **Which Apple TVs** get it first (step 0 runs on one).
7. **The oldest tvOS** to support: the newest that every one of the house's Apple TVs runs (step 0 reads them).
8. **Mockups first** for the TV's Home and Cameras (recommended, as phase 36), or build from this plan and adjust.
   **Answered (2026-12-01): mockups made; the owner chose Home A** (the glance tiles: "Go with Home A ... Looks
   great!"). Home B is not built.

## Build log (2026-12-01)

The owner: "Go ahead and build the app fully ... push the full app bundle with iPad and tvOS, iOS, CarPlay, HomeView,
even Apple Watch to TestFlight." Built by the lead session with six agents in parallel worktrees (TV Home, TV Cameras
and Top Shelf, the other TV pages, the Watch app, the iPhone and iPad side: Sonnet 5.5 high; this repository's camera
route: Opus 5.5).

| Where | What |
|---|---|
| mantel-ios `MantelKit` | builds for tvOS and watchOS; `HandOff` (the iPhone→TV sign-in), `Glance` + `GlanceLoader` (what Home and the Watch show), `GlanceSample` (a made-up house: `-MantelSample YES`) |
| mantel-ios `MantelTV` | the session, the theme from the mockups, tvOS's tab bar; Home (Home A with the owner's additions, the safety plate, the quiet night), Cameras (grid, full screen with the camera's light and lock, Picture in Picture from stills or the live route), Security, Climate, Energy, Timeline, Settings (Sign Out) |
| mantel-ios `MantelTVTopShelf` | the cameras' stills above the app's icon, each opening that camera |
| mantel-ios `MantelWatch` | Alert, Security, Scenes, On Now, Cameras; signed in by the iPhone over WatchConnectivity (`mantel.pair`) |
| mantel-ios `Mantel` | Add Apple TV, Set Up Apple Watch, Use as a Wall Tablet, the iPad pass (Escape closes sheets, readable form widths) |
| mantel-ios tools | `make_tv_icons.py` (the layered TV icon from the fireplace), `testflight.py --tv`; the TV and Watch sign by hand in Release (App Store profiles "Mantel TV App Store", "Mantel TV Top Shelf App Store", "Mantel Watch App Store", made 2026-12-01; tvOS added to the "Mantel Smart Home" record) |
| this repository | `POST /api/app/camera/stream` (B3, above): NOT on the house |

Checked: every TV page, the Watch's pages and the iPhone sheets in the Simulators on the sample house, at their real
sizes; a spacing pass measured each TV page's margins (80 pt) and kept lit rows apart (the owner: "the unlocked doors
are super close together"); MantelKit's tests; the iPhone app's pairing link and wall-tablet claim against
`tools/app_dev_server.py`. Not checked: anything on a real Apple TV or Watch (step 0), the hand-offs end to end, remote
and Digital Crown input, Picture in Picture, the Top Shelf, the live route on a camera.
