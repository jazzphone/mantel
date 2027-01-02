# House releases

What `tools/release_house.py` put on the house, newest last, with the checks it made. Earlier releases are recorded in the audits' pages.

Every Mantel release here is tagged `vX.Y.Z` on its release commit once the house runs it healthy, by the tool or by hand ([Releasing.md](Releasing.md#house-releases)): the Proxmox LXC's `update` follows the newest tag. Tagged from 0.1.109 on. From 0.1.111 on each is published as well: the release workflow from the tag (the Docker images, the App images, the `ha-apps` branch) and the GitHub Release.

Records of releases made with `release_house.py mantel` (phase 15) are written by the tool, house first: the LXC is updated to the release commit, with the images already pushed, before the tag exists; the tag follows once the house is healthy and the Linux suite passed, and then `latest`, the `ha-apps` branch and the GitHub Release. Each record carries the time of every step.

## Mantel 0.1.77 (2026-10-26)

- Phases 0-2, 4 and 10 of the improvement plan, plus the hk-detail.js split. Release commit `b4af1b0`; staged from `18e30fb` (the release tool's commit fix), build `8e5775c55ad90794`.
- Released by hand through the Home Assistant connection (the admin token for `tools/release_house.py` is not set up yet): store reload, update `local_mantel`.
- Before: `tools/ci.py full` green on `c2a3616` (14 passed; the Caddy image test skipped, Docker not running); the WebKit sheet review passed 272 sheets.
- After: `/api/version` answers the staged build; `/healthz?strict=1` ok, Home Assistant connected; Mantel Link and HK Frontend relinked within a second; no "ERROR" or "Traceback" in the App's log.
- The migration warning (DEP-3) is gone: "0015_person_phones, 0017_app: files differ from what was applied but the schema is identical; checksums refreshed".

## Mantel 0.1.78 (2026-10-26)

- Phases 3, 5, 6, 7, 8, 9 and 11 of the improvement plan. Release commit `158d03b`, build `cfee95ac9c7d6555`, by hand through the Home Assistant connection.
- Before: `tools/ci.py full` green on `0acb3cc`, 15 of 15 with nothing skipped (Docker running: the Caddy image test ran). End to end against the scratch Home Assistant: gateway, linked (41 checks), Mantel Link alone (27), handover (22) and house (45; it paired by protocol v2), and the first-run Home screen in both regions. The image worker was run in the server image under compose's limits (read-only root, 1 GB, 256 pids): 48 MP in 2.5 s, worker peak 570 MB, loop stall 4.3 ms, progressive originals.
- The full run first caught two headless checks that read the stored house settings directly, and a reload race in two checks; both fixed before the release (`98dc563`, `0acb3cc`).
- After: build and strict health match; "house settings normalized to stored differences (version 17)" once at start; Mantel Link and HK Frontend relinked within a second; no "Traceback". The only "error" hits were five `music_assistant.get_queue` warnings at 15:36 under 0.1.77, one per tablet at the same second (Home Assistant's Music Assistant call, not this release).
- All five wall tablets reported within a minute without reloading, and reloaded onto the new pages by themselves about three minutes later.

## HK Frontend 1.12.0 and Mantel Link 0.1.6 (2026-10-26)

- HK Frontend 1.12.0 (two editors, the detail sheets in their own files) built with `tools/build_ha.py`; Mantel Link 0.1.6 (pairing protocol v2) from the repository. Both copied into `custom_components` with `rsync -rt --inplace`, no `--delete`; `diff -rq` showed no difference (HK Frontend's 9 runtime-only files kept).
- Home Assistant restarted; it serves `/hk/sheets/hk-sheet-light.js` and `/mantel_link/mantel-link.js?v=0.1.6`; both relinked to Mantel; no error from either integration in Home Assistant's log.
- HK Frontend 1.12.0 is on jazzphone/hk-frontend's main as `1ddc1ec`, untagged; its Python and JavaScript suites passed in the published layout.

## Mantel 0.1.79 (2026-10-26)

- One fix found while checking 0.1.78 on the house: with Mantel Link set up by its own credential, App discovery stands down before noting the App's hostname, so a second pairing at `http://local-mantel:8099` would have been refused by the v2 address check. Release commit `3362643`.
- Before: `tools/ci.py full` green on `7310f5c` (15 of 15). The new test failed without the fix.
- After: version 0.1.79, strict health ok, both links relinked within a second, no "Traceback" or "ERROR"; the settings normalization did not run again.

## Mantel 0.1.80 and HK Frontend 1.13.0 (2026-10-26)

- Edit mode (phases A-G and F's fixes): pages arranged in place by Owners and Admins; the side menu, tab bar, More and the Room Order sheet; versions on every layout save; Mantel pages redraw after a settings change.
- Before: `tools/ci.py full` green on `cc0d881` (16 of 16, with the new edit-mode-check); the scratch Home Assistant Edit check passed in Chromium and WebKit.
- Mantel 0.1.80, release commit `1c4ca40`, build `98187c728747f5c7`, updated through the Supervisor: strict health ok, both links relinked at once, five tablets reported within a minute, no "Traceback" or "ERROR".
- HK Frontend 1.13.0, commit `1f5dac0`, built with `tools/build_ha.py`, copied with `rsync -rt --inplace`; `diff -rq` showed no difference (the 9 runtime-only files kept). Home Assistant restarted; it serves the new `/hk/modules/hk-edit.js` and `/mantel_link/mantel-link.js?v=0.1.6`; both integrations relinked at 21:46:09; no error from either.
- Mantel Link unchanged at 0.1.6.
- HK Frontend 1.13.0 is on jazzphone/hk-frontend's main as `af4a875`, untagged.

## Mantel 0.1.81 (2026-10-27)

- Two fixes found on the owner's iPad: Edit mode's Reduce Motion frame now fits each pill (a room's pill is 8px wider than its element), and turning Flat off reaches the scenes row on a quiet page.
- Before: `tools/ci.py full` green on `2130f72` (16 of 16; edit-mode-check gained its `still` section).
- Mantel 0.1.81, release commit `c169c15`, build `c45c8824cd06bf34`: strict health ok, both links relinked at once, five tablets reported within a minute, no "Traceback" or "ERROR".
- HK Frontend stays at 1.13.0 on the house; these two fixes reach it with its next release.

## Mantel 0.1.82 and HK Frontend 1.14.0 (2026-10-27)

- Tabs in Bar on phones (2, 3 or 4 pages besides Home and More), and All Screens → Appearance Style naming the screens that keep their own look. HK Frontend 1.14.0 also brings 0.1.81's two fixes to Home Assistant's dashboards.
- Before: `tools/ci.py full` green on `e9b4e84` (15 passed; the Caddy image test skipped, Docker not running; nothing in it touches the image).
- Mantel 0.1.82, release commit `c8e4e62`, build `f44c8c85c572563a`, updated through the Supervisor: strict health ok, both links relinked at once, five tablets reported within a minute, no "Traceback".
- HK Frontend 1.14.0 built with `tools/build_ha.py`, copied with `rsync -rt --inplace`; `diff -rq` showed no difference (the 5 runtime-only files kept). Home Assistant restarted; it serves the new `/hk/modules/hk-tabbar.js` and `/mantel_link/mantel-link.js?v=0.1.6`; both integrations relinked at 08:35; Mantel's own Home Assistant connection came back at 08:35 after the restart's 502s; no error from either integration.
- Mantel Link unchanged at 0.1.6.
- HK Frontend 1.14.0 is on jazzphone/hk-frontend's main as `3273a81`, untagged.

## Mantel 0.1.83 and HK Frontend 1.14.1 (2026-10-27)

- Three fixes from the owner's iPad: a carried pill in Edit mode keeps its blur on a blurred screen (it blurs behind itself while held, `hkGlass.carry`); a Home Grid beside the docked menu no longer scrolls in Safari (the shell's `min-height` is 100dvh); a swipe on the tab bar no longer scrolls the page under it.
- Before: `tools/ci.py full` green on `8ffe9a4` (15 passed; the Caddy image test skipped, Docker not running), with edit-mode-check's new `frost` section.
- Mantel 0.1.83, release commit `e5b031d`, build `987ebd39f5604181`: strict health ok, both links relinked, all five tablets reloaded onto the new pages and drew their first screen within 3.4 s, no "Traceback".
- HK Frontend 1.14.1 built with `tools/build_ha.py`, copied with `rsync -rt --inplace`; `diff -rq` showed no difference. Home Assistant restarted; it serves the new `hk-glass.js` and `hk-tabbar.js` and `/mantel_link/mantel-link.js?v=0.1.6`; both integrations relinked at 10:25; no error from either.
- Mantel Link unchanged at 0.1.6. HK Frontend 1.14.1 is on jazzphone/hk-frontend's main as `7aa0510`, untagged.

## Mantel 0.1.84 and HK Frontend 1.14.2 (2026-10-28)

- Speakers and Browse on a Home Grid's Now Playing block: each turns the card over into the screensaver's music panel (Speakers, Volume, Queue, Browse), grown over the page.
- Before: `tools/ci.py full` green on `066c9b0` (15 passed, with the new grid_music_turn_check; edit-mode-check skipped, its Playwright not set in the run, and the Caddy image test skipped, Docker not running).
- Mantel 0.1.84, release commit `736cc6d`, build `ff32e61497ff796e`, updated through the Supervisor (its image built in 41 s): strict health ok, both links relinked, all five tablets reloaded onto the new pages and drew their first screen within 6.2 s, no "Traceback".
- HK Frontend 1.14.2 built with `tools/build_ha.py`, copied with `rsync -rt --inplace`; `diff -rq` showed no difference. Home Assistant restarted; it serves the new `hk-media.js` and `/mantel_link/mantel-link.js?v=0.1.6`; both integrations relinked at 17:36:45; Mantel's own Home Assistant connection came back at 17:37:02 after the restart's 502s; no error from either integration.
- Mantel Link unchanged at 0.1.6. HK Frontend 1.14.2 is on jazzphone/hk-frontend's main as `b43c3f0`, untagged.

## Mantel 0.1.85, HK Frontend 1.14.3 and Mantel Link 0.1.7 (2026-10-28)

- Backups in Mantel Settings; My Sessions one row per browser (migration 0025, a re-sign-in replaces its session); a linked HK Frontend's status rows follow What Counts; the Power page's unplugged car; hassfest-clean translations and brand logos for both integrations.
- Before: `tools/ci.py full` green on `5b0e9e6` (17 of 17, the Caddy image test included).
- Mantel 0.1.85, release commit `f705b40`, build `7d41a51b9ae8d122`, updated through the Supervisor: strict health ok, migration 0025 applied, both links relinked, all five tablets reported within a minute, no "ERROR" or "Traceback".
- HK Frontend 1.14.3 and Mantel Link 0.1.7 copied with `rsync -rt --inplace`; `diff -rq` showed no difference for either. Home Assistant restarted; it serves the new `hk-energy.js` and `/mantel_link/mantel-link.js?v=0.1.7`; both integrations relinked at 23:01-23:02; no error from either.
- HK Frontend 1.14.3 on jazzphone/hk-frontend's main as `e300211`, tagged `v1.14.3` with a GitHub release (now Latest, after v1.8.3); its wiki rebuilt (47 pages, `8875128`). GitHub's Validate (HACS, Hassfest) and Tests passed.
- Mantel Link 0.1.7: the first push to jazzphone/mantel-link, `main`, tagged `v0.1.7` with a GitHub release. Its GitHub workflows did not start (Actions billing on a private repository); they run once the repository is public.
- A test pinned Mantel Link's version (`test_frontend.py`); it reads the manifest now, through conftest's `COMPONENT` so it works in the public repository's layout too.

## Mantel 0.1.86: measuring first (2026-10-29)

- Mantel 0.1.86, commit `ae8ae7b`, build `e6ae0f97d8eef139`, by hand through Home Assistant (no admin token yet).
- Strict health ok; Home Assistant connected; Mantel Link and the linked HK Frontend reconnected.
- No "Traceback" or "ERROR" in the App's log; the Kitchen, Loft and Master Bedroom tablets reloaded at once.
- HK Frontend 1.14.3 and Mantel Link 0.1.7 unchanged.

## Mantel 0.1.87, HK Frontend 1.15.0 and Mantel Link 0.1.8 (2026-10-29)

- Mantel 0.1.87, commit `5f77b2e`, build `f49c31cb0b18c0c4`, by hand through Home Assistant; strict health ok; the settings move ran (10 screens' menus now follow All Screens one setting at a time).
- HK Frontend 1.15.0 and Mantel Link 0.1.8 copied with rsync --inplace; diff -rq clean against their builds; Home Assistant restarted; no errors from either; /hk serves the minified code compressed.
- All five tablets reloaded (Reload Page) and drew their first screen in 2.1 to 2.9 s; no ERROR or Traceback in the App's log.
- GitHub: jazzphone/hk-frontend v1.15.0 (Latest) with its Wiki, jazzphone/mantel-link v0.1.8 (Latest); main pushed.
- TestFlight: Mantel Smart Home 0.1.86 (846), then 0.1.87 (860) with the iPad and iPhone Duo work, Can't Reach Mantel and the App Settings shortcut (uploaded from Xcode's Organizer once Xcode's account was signed in again).

## Mantel 0.1.88 and HK Frontend 1.16.0 (2026-10-30)

- Mantel 0.1.88, build `517b511dbfaed031`, by hand through Home Assistant; strict health ok.
- HK Frontend 1.16.0 copied with rsync --inplace, clean against its build; Home Assistant restarted (Mantel's 502 warnings only while it was down); no errors from HK Frontend.
- All five tablets reloaded and drew their first screen in 2.4 to 3.0 s.
- GitHub: jazzphone/hk-frontend v1.16.0 (Latest) with its Wiki; Mantel Link unchanged at 0.1.8.
- TestFlight: Mantel Smart Home 0.1.88 (870), with the iPhone Duo's side strip.

## Mantel 0.1.89 and HK Frontend 1.17.0 (2026-10-30)

- Mantel 0.1.89 on the house (build c897faa6f5f0eb0e, commit a5bdd593): the HomeView-style look; healthz strict ok; all five tablets reloaded cleanly.
- HK Frontend 1.17.0 on the house from the built clone; tagged v1.17.0 and released on jazzphone/hk-frontend with its wiki.
- Mantel Link unchanged (0.1.8).
- TestFlight: Mantel 0.1.89 build 934 uploaded.

## Mantel 0.1.90 and HK Frontend 1.18.0 (2026-10-30)

- Mantel 0.1.90 on the house (build 85fdcdc760de1db8, commit 2bfd2a3c): Looks, the HomeView fixes (13 owner items), stereo pairs; healthz strict ok; all five tablets reloaded cleanly.
- HK Frontend 1.18.0 on the house from the built clone; tagged v1.18.0 and released on jazzphone/hk-frontend with its wiki.
- Mantel Link unchanged (0.1.8).
- TestFlight 0.1.90 (946) not uploaded: Xcode Failed to Use Accounts; needs the owner to sign in again.

## Mantel 0.1.91 and HK Frontend 1.18.1 (2026-10-30)

- Mantel 0.1.91 on the house (build ffe7f7c204be67d5, commit 2030bb38): the Side Pane takes the album art while music plays; healthz strict ok; tablets reloaded.
- HK Frontend 1.18.1 on the house from the built clone; tagged v1.18.1 and released on jazzphone/hk-frontend with its wiki.
- Mantel Link unchanged (0.1.8).

## Mantel 0.1.92 and HK Frontend 1.19.0 (2026-10-30)

- Mantel 0.1.92 on the house (build 2ed5250cf6828f14, commit ae5be214): the screensaver Shows reach the screensaver, the Side Pane and Pages Screen fixes, columns, renaming screens; healthz strict ok; all five tablets reloaded and drew.
- HK Frontend 1.19.0 on the house from the built clone; tagged v1.19.0 and released on jazzphone/hk-frontend with its wiki.
- Mantel Link unchanged (0.1.8).

## Mantel 0.1.93 and HK Frontend 1.20.0 (2026-10-31)

- Mantel App 0.1.93 (build fd4a80f1e5416a3e, commit 2153fcb9): /healthz?strict=1 ok, Home Assistant connected.
- HK Frontend 1.20.0 copied into custom_components (v1.20.0 on GitHub; wiki unchanged); Home Assistant restarted.
- The five kiosks reloaded; each drew its first screen in 1.8-2.8 s.
- Date-dependent tests fixed before publishing (82ae53dd): they failed after midnight.

## Mantel 0.1.94 and HK Frontend 1.21.0 (2026-10-31)

- Mantel App 0.1.94 (build f3db0570185d013f, commit a2fa28dc): /healthz?strict=1 ok, Home Assistant connected.
- HK Frontend 1.21.0 copied into custom_components (v1.21.0 on GitHub; wiki unchanged); Home Assistant restarted.
- The five kiosks reloaded; each drew its first screen in 2.7-3.7 s.
- TestFlight 0.1.94 (1034) not uploaded: Xcode's account needs signing in again (Failed to Use Accounts).

## Mantel 0.1.94 (1034) on TestFlight (2026-10-31)

- The iOS app 0.1.94, build 1034, uploaded to App Store Connect after Xcode's account was signed in again.

## Mantel 0.1.95 and HK Frontend 1.22.0 (2026-10-31)

- Mantel App 0.1.95 (build 38b5124bae8cd4c6, commit c321872f): /healthz?strict=1 ok, Home Assistant connected.
- HK Frontend 1.22.0 copied into custom_components (v1.22.0 on GitHub; wiki unchanged); Home Assistant restarted.
- The five kiosks reloaded; each drew its first screen in 2.2-3.2 s.
- iOS app 0.1.95 (1064) uploaded to TestFlight. Mantel Link unchanged at 0.1.8.
- ci full: 30 of 31 together; client_smoke failed once while running in parallel and passed alone.

## Mantel 0.1.96 and HK Frontend 1.23.0 (2026-10-31)

- Mantel App 0.1.96 (build 7127fddf95777e8d, commit b7589ecd): /healthz?strict=1 ok, Home Assistant connected.
- HK Frontend 1.23.0 copied into custom_components (v1.23.0 on GitHub; wiki unchanged); Home Assistant restarted.
- The five kiosks reloaded; each drew its first screen in 1.9-3.6 s.
- iOS app 0.1.96 (1089) uploaded to TestFlight. Mantel Link unchanged at 0.1.8.
- ci full: 30 of 31 together; tests/test_mantel_link.py failed once under load, passed 3 of 3 alone and in the pre-push main suite.

## Mantel 0.1.97 and HK Frontend 1.24.1 (2026-10-31)

- Mantel App 0.1.97 (build 315721f0d57d0a39, commit 3754dcc5): /healthz?strict=1 ok, Home Assistant connected.
- HK Frontend 1.24.1 copied into custom_components (v1.24.0 and v1.24.1 on GitHub; wiki unchanged); Home Assistant restarted. 1.24.1 adds the Music First fix found after 1.24.0 was published.
- The five kiosks reloaded; each drew its first screen in 2.5-5.3 s (just after Home Assistant's restart).
- iOS app 0.1.97 (1097) uploaded to TestFlight. Mantel Link unchanged at 0.1.8.
- ci full on 3754dcc5: 30 of 31 together; the main suite failed twice under load (test_mantel_link's handover, a photo upload's 20 ms event-loop limit at 23 ms), then passed alone and as its own step.

## Mantel 0.1.98 and HK Frontend 1.25.0 (2026-10-31)

- Every commit since 0.1.97 read first: two that ship (the Side Pane Clock's Under the Time strip and the weather beside the time, Home Energy's whole-screen blur, the Music block's speakers) and another session's three that don't (two steadier checks, build-tools' install, the Phase 12 plan).
- Mantel App 0.1.98 (build 53ad7a5ec265d144, commit 6bab0256): /healthz?strict=1 ok, Home Assistant connected.
- HK Frontend 1.25.0 copied into custom_components (v1.25.0 on GitHub; wiki unchanged); Home Assistant restarted.
- The five kiosks reloaded; each drew its first screen in 2.2-3.1 s.
- iOS app 0.1.98 (1107) uploaded to TestFlight. Mantel Link unchanged at 0.1.8.
- ci full on 6bab0256: 31 of 31.

## Mantel 0.1.99 and HK Frontend 1.26.0 (2026-10-31)

- Every commit since 0.1.98 read first; all ship: Virtual Pairs (5cb4f4cb, another session), the Side Pane's clock unclipped and Security at Less on one line, the room pages' Home pills, the camera badge's inset, and its CSS snapshot.
- Mantel App 0.1.99 (build ed61f2463c1c288c, commit 3de9d36f): /healthz?strict=1 ok, Home Assistant connected, Music Assistant 2.10.9 authenticated, no errors in its log.
- HK Frontend 1.26.0 copied into custom_components (v1.26.0 on GitHub; wiki unchanged); Home Assistant restarted.
- Kitchen, Living Room and Master Bathroom reloaded and drew their first screen in 1.5-2.8 s. Loft and Master Bedroom were offline (their kiosks unavailable in Home Assistant since 17:39, after drawing 0.1.98); they take 0.1.99 when they're back.
- iOS app 0.1.99 (1113) uploaded to TestFlight. Mantel Link unchanged at 0.1.8.
- ci full on 3de9d36f: 31 of 31.

## Mantel 0.1.100 (2026-11-01)

- Every commit since 0.1.99 read first: one ships (the Phase 12 MCP server, f8e2ee96: Assistants (MCP) in Mantel Settings → Advanced, the Audit Log's Through filter); the 0.1.99 record and two date-dependent checks fixed for the release (fc294204) don't. Nothing touches hk_core, web/hk or hosts/ha's component: HK Frontend stays 1.26.0, Mantel Link 0.1.8, no Home Assistant restart.
- Mantel App 0.1.100 (build c09b72c24144de87, commit fc294204): migration 0028_mcp applied; /healthz?strict=1 ok, Home Assistant connected; Mantel Link and HK Frontend relinked within a second; no "Traceback". The only "ERROR" hits are Music Assistant's `ClientConnectorError` warnings (its own machine refusing the connection), repeating since before the update.
- `/mcp` on the house through the proxy: the protected-resource metadata names `https://…/mcp`, no credential is 401 with `resource_metadata`, an unknown key is refused. Assistants stay off until the Owner turns them on.
- Kitchen, Living Room, Master Bedroom and Master Bathroom reloaded (Reload Page) onto the new pages; Kitchen drew its first screen in 3.4 s. Loft was offline, as at 0.1.99.
- ci full on fc294204: 31 of 31, nothing skipped (the browser checks with Playwright 1.62.1 and its Chromium and WebKit; the Caddy image with Docker). The first full run that day failed three checks that assumed a 24-hour day and Halloween's bats; fixed in fc294204 (a calendar day back; bats only on an occasion that has them).
- iOS app 0.1.100 (1118) uploaded to TestFlight (commit 4c86e0d7; the only local change, the project's development team, signs it).

## Mantel 0.1.101 and HK Frontend 1.27.0 (2026-11-01)

- Every commit since 0.1.100 read first; four ship: the Music block's choices as one tile (e2db60dc), its full-cover Small, scrolling playlists and Choose a Playlist (5cba3955), the Side Pane clock's weather weight (cd4477b6), and Beside the Time's four looks with one temperature on every screen (88c1156d). The 0.1.100 TestFlight record doesn't.
- Built, checked and staged from a clean checkout of 36697de4: another session's uncommitted Mantel Link and linked-camera edits in the working folder stayed out.
- Mantel App 0.1.101 (build 260ffd194a79f08a, commit 36697de4): /healthz?strict=1 ok, Home Assistant connected, Music Assistant 2.10.9 authenticated, no "Traceback"; the only warnings are two Music Assistant artwork requests it reset.
- HK Frontend 1.27.0 copied into custom_components (v1.27.0 on GitHub with its release; wiki unchanged); Home Assistant restarted; Mantel Link and HK Frontend relinked.
- Kitchen, Living Room, Master Bedroom and Master Bathroom reloaded and drew their first screen in 1.3-3.3 s. Loft was offline, as at 0.1.99 and 0.1.100.
- ci full on 36697de4: 31 of 31. A first run that day failed because the version files were bumped while it ran.

## Mantel 0.1.102, HK Frontend 1.28.0 and Mantel Link 0.1.9 (2026-11-01)

- Every commit since 0.1.101 read first; all three ship: the Side Pane's hour strip saying the temperature now at Now (d3cc6cac, another session), Live TV's channel cameras picking Home Assistant's live player again after the link returns with Mantel's Live TV page no longer linking to HK Frontend's integration (3d686df3), and the Side Pane's Dim, music drawer and never-stuck reads, the weather blocks filling their space, the Now Playing block's progress, Lock Up's word and the top band's parts left, center or right (82f8d079).
- Mantel App 0.1.102 (build d00c6749bd2b0475, commit 313f75be): /healthz?strict=1 ok, Home Assistant connected, Music Assistant 2.10.9 authenticated, Mantel Link and HK Frontend relinked, no "Traceback".
- HK Frontend 1.28.0 copied into custom_components (diff against the build: only the house's own runtime files); Mantel Link 0.1.9 copied from its published layout (entity.py and the manifest the only differences before; none after); Home Assistant restarted; `/mantel_link/mantel-link.js?v=0.1.9` 200. No errors from either in Home Assistant's log.
- Live TV checked on the house: before, `camera/webrtc/get_client_config` refused every channel ("Camera does not support WebRTC"). After the restart all four channels answered, and again after the Mantel App was restarted to drop the link (the channels unavailable 9:25:01-9:25:10), the case that broke them that morning.
- Kitchen, Living Room, Master Bedroom and Master Bathroom reloaded (Mantel's own Reload after its restart) and drew their first screen in 1.4-3.5 s. Loft was offline, as at 0.1.99-0.1.101.
- HK Frontend v1.28.0 on GitHub with its release, from 1bf80427 (the release commit plus a test-only fix: the Alarm PIN test's random hash had held its PIN, one in about a thousand); Mantel Link v0.1.9 on GitHub with its release (repository still private). Wikis unchanged.
- ci full on 313f75be: 31 of 31, nothing skipped. iOS app not uploaded to TestFlight for this release.

## Mantel 0.1.103 and HK Frontend 1.29.0 (2026-11-01)

- Every commit since 0.1.102 read first; all ship: the Screensaver editor, phases A-E (b96e2ac3, 455e6d14, 23125012, a3bf3ada, 3863d6e4) and Big Weather's planted time (be8b8a7c); from other sessions, Time Behind's How Strict with migration 0029 (78968d65), and the Side Pane's Dim slider, swipe fading and Now Playing drawer (9b8105d4). The rest change only the checks and the release tools (51d1002f, eb4b8608, e9b99bde, d427e65b, b00d3daa, 8485218f, 63289496, 11342fe4, 3d75a937). Mantel Link has no changes and stays 0.1.9.
- Mantel App 0.1.103 (build 2df1b0eba8f9a465, commit 8b0136e6), staged with stage_ha_app.py and updated through the Home Assistant MCP (no admin token for release_house.py yet): migration 0029_photo_cutout_cover applied, /healthz?strict=1 ok, /api/version the staged build, Home Assistant and Music Assistant 2.10.9 authenticated, no "Traceback".
- HK Frontend 1.29.0 built with build_ha.py and copied with rsync --inplace; diff -rq shows no difference beyond the house's own runtime files. Home Assistant restarted and serves `/hk/panels/hk-settings.js` and the new `/hk/panels/hk-saver-editor.js`; `/mantel_link/mantel-link.js?v=0.1.9` 200. No errors from either in Home Assistant's log.
- The five tablets' Reload Page buttons pressed: Kitchen, Living Room, Master Bedroom and Master Bathroom reloaded and drew their first screen in 2.8-3.9 s. Loft is offline, as at 0.1.99-0.1.102.
- ci full on 3863d6e4's tree (run before it was committed, with the same files): 36 of 36, nothing skipped; `ci.py versions` on the release commit: 5 of 5. iOS app not uploaded to TestFlight.
- Published the same day at the owner's word: HK Frontend v1.29.0 on jazzphone/hk-frontend's main as `d264bad` (from 61b06d6f), tagged `v1.29.0` with its GitHub release; its Wiki's Screensaver and Idle page gained Edit Screensaver (`9fb6f7c`). publish.py ran with --no-tests (both suites passed in the full run); GitHub's Tests and Validate (HACS, Hassfest) passed on `d264bad`.

## Mantel 0.1.104 and HK Frontend 1.29.1: a hotfix (2026-11-01)

- What broke: the owner saved an All Screens layout with the Battery widget in the row. The Energy page's summary woke the widget that had just read it, and the widget read it again at once with a new waker each time, forever: Settings' Screensaver page and Edit Screensaver froze (the screensaver preview runs in the page's own thread), and Kitchen's and Living Room's pages died about 22 minutes after 0.1.103's reload. Found in the house's own Settings (the last request before the freeze, then the same layout frozen on the gallery house in WebKit, zone by zone, down to Battery alone). Fixed in e4f446a9 (one waker per widget, its wake a moment later, a read a second at most; a test in test_saverwidgets.js).
- Mantel App 0.1.104 (build a853a6cfa1b326d7, commit 26fb95c3): /healthz?strict=1 ok once Home Assistant was back. HK Frontend 1.29.1 copied with rsync --inplace, no difference from the build; Home Assistant restarted and serves the fixed `hk-saverwidgets.js`; `/mantel_link/mantel-link.js?v=0.1.9` 200. Mantel Link unchanged.
- On the house afterwards: Settings' Screensaver page answers at once (a 100 ms timer 1 ms late) and Edit Screensaver opens with the saved layout, its plan and 9 places drawn. The five tablets' Reload Page buttons pressed; Kitchen, Living Room and Master Bathroom drew their first screen in 1.9-2.1 s. Master Bedroom's page was dropped while its screen was off (14:04-14:09) and drew again when it woke. Loft offline.
- HK Frontend v1.29.1 on jazzphone/hk-frontend's main as `77b211c`, tagged with its GitHub release (v1.29.0 had the same freeze). ci full on e4f446a9: 36 of 36; `ci.py versions` on 26fb95c3: 5 of 5.

## Mantel 0.1.105 and HK Frontend 1.30.0 (2026-11-01)

- What ships: ef282de9, the owner's notes on his first layout: things lined up by their letters (the time's top with the top corners' words, the bottom corners on one baseline, Time Behind's figures on the margin), the same Look (Size, Backdrop, Color) for every widget and card, the row on two lines and along the bottom, a card with nothing to show drawn dotted in the editor, and a browser check that a layout with Battery never holds the page. No other session pushed since 0.1.104.
- Checked in WebKit on the gallery house first: the owner's saved layout with its date's top and the time's top both at 48 px, the weather's and Home Status's last lines both ending at 751 px; the row along the bottom on two lines at a tablet and a phone, the bottom corners clear of it.
- Mantel App 0.1.105 (build 31f0187e8820bd9c, commit 5f545d49): /healthz?strict=1 ok. HK Frontend 1.30.0 copied with rsync --inplace, no difference from the build; Home Assistant restarted and serves it. Mantel Link unchanged.
- On the house: Edit Screensaver for All Screens opens at a desktop's size with the saved layout, the page answering at once; the date and the time on one line, the bottom corners on one baseline, Now Playing and Timers dotted with their names. Kitchen, Living Room, Master Bedroom and Master Bathroom reloaded and stayed up (11 minutes and on). Loft offline.
- ci full on ef282de9: 36 of 36; `ci.py versions` on 5f545d49: 5 of 5. Not yet published to jazzphone/hk-frontend: that waits until the owner has tried it.

## Mantel 0.1.106 and HK Frontend 1.31.0 (2026-11-01)

- What ships: Edit Screensaver as where the screensaver is laid out -- its Screensaver pages keep only the photos and how they show, the wallpaper, the slides and how often, Night Mode, the Side Pane and the timing (cf3686e2, the docs 1b13432b, a check 165a830c); a + after the row's last widget and a corner's stack; Save and Cancel leave in the page's own history entry (Back after the editor's frame had gone loaded its address, the screensaver alone, full screen, in Safari), and the Settings preview frame's new addresses go in its own history.
- Built and staged from a clean worktree of 6ab48841 (another session's uncommitted Side Pane work was in the shared checkout). ci full on 165a830c: 36 of 36. Mantel App 0.1.106 (build e3f98bbd774e98c8): /healthz?strict=1 ok. HK Frontend 1.31.0 copied, no difference from the build; Home Assistant restarted. On the house the All Screens Screensaver page has only those rows, and the editor opens with its +.

## Mantel 0.1.107 and HK Frontend 1.31.1 (2026-11-01)

- What ships: the editor's screen without the slides and the house's notifications, **Slides & Notifications** to see them (the preview's alone, off each time; a preview frame's notifications hushed, hkNotify.hush), and a corner's + by where its stack is (567c4028, e1d26f98) -- music playing in the house had put Music Full Screen over the layout being edited. Also another session's f11d50f7 (read first): swiping back to Home without the grid's snap behind the Side Pane, the Pages screen's blur no longer riding along.
- From the worktree at a478f24d; ci full on 567c4028: 36 of 36; `ci.py versions`: 5 of 5. Mantel App 0.1.107 (build b7565247e8f1708c): /healthz?strict=1 ok. HK Frontend 1.31.1 copied, no difference; Home Assistant restarted. On the house: the editor's frame has Music Full Screen off while the saved option stays on, notifications dropped (drop:hushed), the time drawn. Kitchen, Living Room, Master Bedroom and Master Bathroom reloaded and drew their first screen in 1.8-4.1 s; Loft offline. Published the same day at the owner's word: HK Frontend v1.31.1 on jazzphone/hk-frontend's main as `fbdc7c1` (from 74e03d54; 1.30.0 and 1.31.0 never went out on their own), tagged `v1.31.1` with its GitHub release; its Wiki's Screens and Screensaver and Idle pages pushed (`f6a773f`). publish.py ran with --no-tests (both suites passed in the full run); GitHub's Tests and Validate passed on `fbdc7c1`.

## Mantel 0.1.108 and HK Frontend 1.31.2 (2026-11-01)

- What ships: 8b705ec2, a slider drawn by hand no longer turns the page (the owner: "horizontal sliders like volume, cause the swipe page to trigger"): touch-action none or pan-y is a control's own sideways drag (as the Home Grid's pager read it), not pan-y on a list that scrolls up and down, a pager's parts, or a row that fits (fitPan's pan-y pinch-zoom); the Pages screen's Home pill says pan-x. Swept every page of the gallery's screens: the thermostat dials, every volume, the charts and the album rows keep their drags; chips and status rows that fit stay the page's. Also 927e09cf (a flaky gateway test). Read first: 74e03d54 and 4d41a5e9, records only.
- ci full on 4d41a5e9: 36 of 36; `ci.py versions` on 299f51c5: 5 of 5. Mantel App 0.1.108 (build 2b2e39275d57ea21, commit 299f51c5) through the HA MCP (store reload, update): /healthz?strict=1 ok, again once Home Assistant was back; no "Traceback" or "ERROR" in its log. HK Frontend 1.31.2 copied with rsync --inplace, no difference from the build; Home Assistant restarted and serves the new `hk-drag.js`; `/mantel_link/mantel-link.js?v=0.1.9` 200. Mantel Link unchanged. Not published to jazzphone/hk-frontend.
- The five tablets' Reload Page buttons pressed: Kitchen, Living Room, Master Bedroom, Master Bathroom and Loft each closed the old page normally and drew their first screen in 1.9-3.2 s.

## Mantel 0.1.109 and HK Frontend 1.32.0 (2026-11-01)

- What ships: 03352489 -- the Screensaver editor drags (a widget from the left onto a green place, or one on the screen to another, with a mouse; tap then place still for a finger); the forecast among the photos or in their place has its Layout again on the Screensaver page (The Forecast: Classic or Big, Big Number, Planted Numerals, Details), and with a layout Big Weather draws as the slide, the layout's big element and widgets stepping aside and the cards where Big Weather puts them (layoutCfg had forced Classic, bigWanted refused any layout); a screen's own Side Pane in the screensaver shown on its Screensaver Options, All Screens' naming the screens with their own (the Kitchen's own pane had shown while All Screens' said Off). Also, read first, another session's 43032b5b (swiping fades the background; a press under a short page swipes it) and f1bd75a8 (new speakers join the playing group in place). 0.1.108 / 1.31.2 was that session's.
- From a clean worktree; ci full on 03352489: 36 of 36; `ci.py versions` on 4f7e247c: 5 of 5. Mantel App 0.1.109 (build 3a6d85f214527fcb): /healthz?strict=1 ok. HK Frontend 1.32.0 copied, no difference from the build; Home Assistant restarted and serves the editor's drag. On the house: All Screens' Screensaver page has The Forecast and the Side Pane naming Test (Same as the Dashboard); the Kitchen's own pane, now Off, is not named. The five tablets' Reload Page buttons pressed.
- Published the same day at the owner's word: HK Frontend v1.32.0 on jazzphone/hk-frontend's main as `b248be9` (from 0cce9f9d), tagged `v1.32.0` with its GitHub release; its Wiki pushed (`51845a8`), every image it names served. publish.py ran with --no-tests (both suites passed in the full run); GitHub's Tests and Validate passed on `b248be9`.

## Mantel 0.1.110 and HK Frontend 1.33.0 (2026-11-01)

- What ships: f49b9593, Bright Glass's Brightness (Strength until now): past 50 the sheen, the rim, the glow and saturate() keep growing above the contrast cap while the wash under the words holds at it (over Ribbons in Blue the cap had stopped the slider at 57 %); the Side Pane's Bright Glass follows the same Brightness, its Dim a shade over it; HK Settings' glass sliders show in the preview as they move (hkSettings.previewAmount). Also, read first, other sessions' 80ffb7c2 and 6659aa79 (a preset's rooms read from its Music Assistant group's settings, the rooms it gave up grouped back before it plays), 39b144d2 (a wall tablet follows its Screen), eb432e72 (a finger swipes off the Pages screen) and c658ffd4 (presets write Music Assistant's groups: New Sync Group, a sync group's rooms; Mantel only, behind commands). Another session's uncommitted backup.py was in the shared checkout and does not ship.
- From a clean worktree of 1d41107d: ci full 35 of 36, side-pane-check-1180x820 failing on a WebKit fetch cancelled by the check's own navigation (icons.json "due to access control checks"), then passed alone; `ci.py versions` on 24c529ea: 5 of 5. Mantel App 0.1.110 (build b1bf04171ccf7447) through the HA MCP: /healthz?strict=1 ok, again once Home Assistant was back; no Traceback in its log. HK Frontend 1.33.0 copied with rsync --inplace, no difference from the build; Home Assistant restarted and serves the new hk-settings.js, hk-sidepane.js and hk-idle.js; `/mantel_link/mantel-link.js?v=0.1.9` 200. Mantel Link unchanged.
- The five tablets' Reload Page buttons pressed: Kitchen, Master Bedroom, Master Bathroom and Loft drew their first screen in 2.6-2.8 s; Living Room reloaded onto its screen. Not published to jazzphone/hk-frontend.

## Mantel 0.1.111 and HK Frontend 1.34.0 (2026-11-01)

- What ships: Bright Glass's Dim (3e06d456), Half Height tiles as the Home app's pill (a3731cc2, f5f8ce81), the screensaver's corners under a slide (7cc75f0a), presets as Mantel's own lists of rooms with the revert of c658ffd4 (ac699dc9, d0df133a, 2c083542), paused music staying paused after Music Assistant's 30-second stop (08f8aed7), the one-command Proxmox install (d2a8eb9a) and restore from another Mantel on Docker and the LXC (61eb51a5). The other sessions pushed to main and left the release to this one.
- From a clean worktree of 08f8aed7: ci full 36 of 36; `ci.py versions` on the release commit a716dce1: 5 of 5. Released by hand through the Home Assistant connection: App build 0f1d2fae8d76d54a, /healthz?strict=1 ok, no "Traceback" or "ERROR"; HK Frontend 1.34.0 copied with rsync --inplace, diff -rq clean, Home Assistant restarted, the integration loaded with nothing logged. All five tablets reloaded onto the new pages within two minutes.
- Tagged v0.1.111. HK Frontend published to jazzphone/hk-frontend (31c4194), tagged v1.34.0 with its GitHub Release, the Wiki pushed.
- Not published: the release workflow's first job failed (run 41373681665). build_static.py minifies with esbuild since 2026-10-29 and the runner had none; six packaging tests stopped. Fixed in 21a4dbce; the tag stays where it is, so 0.1.112 carries the fix.
- Music Assistant's sync groups made by 0.1.110's presets stay in Music Assistant; Mantel no longer reads them. Removing them is the owner's call.

## Mantel 0.1.112 (2026-11-01)

- 0.1.111 with the release workflow's esbuild fix and release_house.py's publishing (21a4dbce): the first published release. A build-only run of the fixed workflow from main passed every job first (run 41374347205).
- Release commit 4ee0f927, `ci.py versions` 5 of 5. App build 0f1d2fae8d76d54a (the code is 0.1.111's), /healthz?strict=1 ok, no "Traceback" or "ERROR"; the five tablets kept their pages and reported within a minute.
- Tagged v0.1.112 and published: release workflow run 41376851321 passed (the suite, mantel-server, mantel-transcode, mantel-caddy, the App and Connect App images for amd64 and aarch64, the ha-apps branch at 1e936a5d), then the GitHub Release v0.1.112 with 0.1.111's notes too.
- The seven ghcr.io packages came out public (linked to the public repository), so anonymous pulls work with no one-time step. Still for the owner, once: add `https://github.com/jazzphone/mantel#ha-apps` in a Home Assistant to check it installs.

## Mantel 0.1.113, HK Frontend 1.35.0 and Mantel Link 0.1.10 (2026-11-02)

- What ships: the third audit pass (docs/development/Audit-2026-11-third-pass.md: 4 P1 and 25 P2 fixed), the owner's list of 2026-11-01 (the screensaver editor's + and Temperature, Today's song line and its switch, a preset as Plays On, playlist covers, the Side Pane's volume speaker, a Room block's glyphs and Wide rows), the open items closed on 2026-11-02 and the iPhone app leaving notifications to the phone. Every commit since v0.1.112 is this work's.
- Release commit 3bdd9cd6: `tools/ci.py full` 36 of 36 on it. Released by hand through the Home Assistant connection (no admin token for release_house.py): App build da36d2c6fff8f629, /healthz?strict=1 ok with Home Assistant connected, no "Traceback" or "ERROR". HK Frontend 1.35.0 and Mantel Link 0.1.10 (its publish.py build) copied with rsync --inplace, diff -rq clean; Home Assistant restarted; both linked again within a minute, nothing logged by either.
- Tagged v0.1.113 and published: release workflow run 41428332847 passed every job (the suite, the three Docker images, the App and Connect App images for amd64 and aarch64, the ha-apps branch at 0.1.113), then the GitHub Release v0.1.113. All of them pull anonymously.
- HK Frontend published to jazzphone/hk-frontend, tagged v1.35.0 with its GitHub Release (the Wiki had no changes). Mantel Link published to jazzphone/mantel-link, tagged v0.1.10 with its GitHub Release; the repository was made public at the owner's request (its three commits scanned clean first), with a description and HACS topics, and its Validate workflow (HACS and hassfest) passed: HACS adds it as a custom repository, category Integration.

## Mantel 0.1.114, HK Frontend 1.36.0 and Mantel Link 0.1.11 (2026-11-02)

- What ships: phase 13's one screensaver (all six phases, the owner's OK on the phase 4 before/after), phase 13's cameras (UniFi Protect and RTSP on Docker and the LXC, direct talk with PyAV, low/high streams, the HTTPS check), phase 14's system alerts, update check and Mac notifications (Apprise 2.1.0), and the LXC install that always starts Mantel (`mantel-setup`, Caddy's `default_sni`, Set Up Mantel's Address and HTTPS step). Held until those three sessions finished, at the owner's request. Every commit since v0.1.113 is this work's. Migrations 0030_photo_taken_on, 0031_alerts and 0032_push_platform applied on the house.
- `tools/ci.py full` 37 of 37 on b60a32ec from a clean worktree; release commit 84c2e63d (versions and changelogs only), `ci.py versions` 5 of 5. A build-only run of the release workflow from main (41491147045) passed every job first, since PyAV and Apprise change the images.
- Released by hand through the Home Assistant connection (no admin token for release_house.py): App build e14732d35d314adb, /healthz?strict=1 ok with Home Assistant connected, no "Traceback"; the only "ERROR"-matching lines were Home Assistant's own restart. HK Frontend 1.36.0 and Mantel Link 0.1.11 (its publish.py build) copied with rsync --inplace, diff -rq clean apart from the house-only leftovers; Home Assistant restarted; both linked again within seconds, and all five tablets kept reporting.
- Tagged v0.1.114 and published: release workflow run 41495145438, then the GitHub Release v0.1.114. HK Frontend published to jazzphone/hk-frontend, tagged v1.36.0 with its GitHub Release (the Wiki had no changes). Mantel Link published to jazzphone/mantel-link (7161281), tagged v0.1.11 with its GitHub Release.
- For the owner, only for Mac notifications: on the push relay's D1 database `ALTER TABLE handles ADD COLUMN platform TEXT NOT NULL DEFAULT 'ios';`, then deploy the worker (wrangler.toml has `APNS_TOPIC_MAC`).

## Mantel 0.1.115 (2026-11-02)

- What ships: the Proxmox LXC follows a changed container address (4de92db0): `mantel-setup` on every run, `mantel-address.service` at each boot and `update`; the Proxmox install log no longer says Mantel isn't running. Found on the owner's first 0.1.114 LXC install, whose address changed after the install. The only commit since v0.1.114 besides its release record.
- `tools/ci.py full` 36 of 37 on 4de92db0: the main suite's event-loop timing test (`test_a_large_your_files_photo_upload_does_not_freeze_the_event_loop`) measured 26 ms against 20 ms under the full run's load; it passed three times alone and the main suite passed whole on a rerun. Release commit a5d9e06f, `ci.py versions` 5 of 5. The images didn't change, so no build-only run first.
- Released by hand through the Home Assistant connection: the App's build is 0.1.114's (e14732d35d314adb; the fix is in the LXC scripts). The App had been stopped since 13:09 (from Home Assistant, not by this release), and the update left it stopped; started at 13:40, /healthz?strict=1 ok with Home Assistant connected. No tablet or proxy request reached it after the start; why it was stopped is not yet known (asked the owner).
- Tagged v0.1.115 and published: release workflow run 41502809802, then the GitHub Release v0.1.115.

## Mantel 0.1.116 (2026-11-02)

- What ships: First start's **Restore From a Backup** and another Mantel's backup restored on Docker and the LXC by sealing its secrets again with this Mantel's own key (15ef52b2). Asked for by the owner on the first fresh LXC install. The only change since v0.1.115 besides that release's records.
- `tools/ci.py full` 36 of 37 on 15ef52b2: `side-pane-check-1180x820` failed once on a WebKit page error (`icons.json` "due to access control checks") and passed on its rerun. Release commit 64c81f89, `ci.py versions` 5 of 5. The images didn't change, so no build-only run first.
- The house: the owner stopped the Mantel App on purpose (moving to the LXC). It was updated to 0.1.116 and left stopped, so this release was not run on the house; the checks and the published images stand for it.
- Tagged v0.1.116 and published: release workflow run 41513780587, then the GitHub Release v0.1.116.

## Mantel 0.1.117, HK Frontend 1.37.0 and Mantel Link 0.1.12 (2026-11-02)

- What ships: Mantel Link by Mantel's address with its own certificate pinned (pairing protocol v3, 1f7d3fb5); discovery carrying the link address, and the LXC turning the announcer on (221aa260); features added and removed on Mantel itself (60bdb7fa); Live TV turned on once for Mantel's own go2rtc (a backup from the HA App brought it in off); a restore's progress and contents, and 4 GB for backups through Caddy (ea5a6419); ci.py's faster full runs (the release-speed session's commits); the Side Pane check no longer failing on WebKit's word for a load it cancelled.
- `tools/ci.py full` on 60bdb7fa: 49 of 51 at first. `hk-frontend-py`'s loop-resolution timing test passed on its rerun; `side-pane-check-1180x820` failed twice on WebKit's "icons.json due to access control checks" (a load the page catches, cancelled as the check moved on) and passed once the check ignored that (the commit before the release). Release commit f6c000b6, `ci.py versions` 5 of 5.
- The house: Mantel runs on the Proxmox LXC now (the owner moved it today, the HA App stopped on purpose). The App was updated to 0.1.117 and left stopped. HK Frontend 1.37.0 and Mantel Link 0.1.12 copied with rsync --inplace, diff clean, Home Assistant restarted: Mantel Link loaded with no errors. HK Frontend was still linked to the stopped App (`ws://local-mantel:8099`), from before this release. The LXC itself takes 0.1.117 with `update` in its console.
- Tagged v0.1.117 and published: release workflow run 41541839289, then the GitHub Release v0.1.117. HK Frontend published to jazzphone/hk-frontend, tagged v1.37.0 with its GitHub Release (the Wiki had no changes). Mantel Link published to jazzphone/mantel-link, tagged v0.1.12 with its GitHub Release.

## Mantel 0.1.118 and HK Frontend 1.38.0 (2026-11-02)

- What ships: Mantel's screens and Mantel Settings say Mantel Settings, not HK Settings (the host shell's settingsName()/settingsPlace(), a guard test for hard-coded names; 68021a8d, 2b9cbb7c, a8972698). Home Assistant's texts are unchanged. The only other commit since v0.1.117 is its release record.
- `tools/ci.py full` on 6c4ca54d: 8 passed and 43 unchanged since they passed. Release commit 13116cc0, `ci.py versions` 5 of 5. Images unchanged; no build-only run.
- The house: Mantel runs on the Proxmox LXC; the owner takes 0.1.118 there with `update`. The stopped HA App was updated to 0.1.118 (the first update call dropped its connection and left it on 0.1.117; the second went through). HK Frontend 1.38.0 copied (diff clean), Home Assistant restarted. HK Frontend is still linked to the stopped App until the owner relinks it.
- Tagged v0.1.118 and published: release workflow run 41544690626, then the GitHub Release v0.1.118. HK Frontend published to jazzphone/hk-frontend, tagged v1.38.0 with its GitHub Release (the Wiki had no changes).

## Mantel 0.1.119 and HK Frontend 1.39.0 (2026-11-02)

- What ships (every commit since v0.1.118 read): Swipe Between Pages on the wall tablets (the docked Now Playing bar no longer refuses swipes, the Calendar's month gives way, the bar the same each landing, flicks measured right; 3aa567a2, 79aaa5bc); music group leaders (28940730, 2d66f7bc); the screensaver's slide settings, the time kept on its Position and Align, and the editor's stacking and drops (680540ea, df86e7c0, ce5a596b, b2f305c5); Live TV's sound mixed to stereo (28ad4341) and its fall back from the GPU to the CPU, with the LXC install using Intel GPUs only (5e94ab6b); Advanced -> Features and Home Assistant's reason for a refused sign-in (14e35c0e); `/` opens the screens, not /dev (5675c547); and check-only commits (the faster saver Shows check, ci.py's growth note, f407215b untracking the tools/node_modules symlink 5e94ab6b had committed).
- `tools/ci.py full` on the release tree (680540ea + the version bump): 51 of 51, nothing skipped (a first run without PLAYWRIGHT_PATH skipped the 34 browser checks; run again with it). Release commit fdce5624, `ci.py versions` 5 of 5.
- Tagged v0.1.119 and published: release workflow run 41570757405, then the GitHub Release v0.1.119.
- The house (the Proxmox LXC): the hand-applied go2rtc.yaml (the stereo fix, now in the release) reverted, then `update` over SSH: 0.1.118 -> 0.1.119, build `1fc59e0e910989d6`; all three services healthy, `/healthz?strict=1` 200, no "Traceback" or "ERROR"; Mantel Link reconnected within seconds; the five wall tablets reporting. The stopped HA App staged to 0.1.119 too.
- HK Frontend 1.39.0 copied (diff clean), Home Assistant restarted; published to jazzphone/hk-frontend, tagged v1.39.0 with its GitHub Release, the Wiki pushed (Music.md). HK Frontend is still linked to the stopped App (`ws://local-mantel:8099`) until the owner relinks it to the LXC.
- Mantel Link unchanged at 0.1.12.

## Mantel 0.1.120 and HK Frontend 1.40.0 (2026-11-03)

- What ships (every commit since v0.1.119 read): Live TV's sound and picture starting together (the first 1.2 s dropped on every video template; measured with a flash-and-beep test broadcast through the house's go2rtc: audio 0.8 to 1 s late at the start before, 0.12 s and within 0.05 s by 9 s after; 5d9427d1); the screensaver's people over the time fading with their photo, a zoomed whole portrait staying centered, the slide corner below each slide's own words (74d89d84); Align (Auto, Left, Center, Right) for a piece's words, Home Status without its Title, a titled card with no backdrop on the margin (9fa14c39); and 0.1.119's release record.
- `tools/ci.py full` on the release tree (9fa14c39 + the version bump): 50 passed, the Caddy image test skipped (Docker not running here; nothing in it touches the image). The first `versions` run failed on a tools/node_modules symlink to the main checkout (its @esbuild unreadable over the share); the release tree got its own `npm ci`. Release commit d81a674d, `ci.py versions` 5 of 5.
- Tagged v0.1.120 and published: release workflow run 41643065587, then the GitHub Release v0.1.120.
- The house (the Proxmox LXC): `update` over SSH, 0.1.119 -> 0.1.120, build `0c27b5713597835c`; all three services healthy, `/healthz?strict=1` 200, no "Traceback" or "ERROR"; Mantel Link reconnected; the five wall tablets reporting; go2rtc.yaml carries the `-ss 1.2` templates. The stopped HA App staged to 0.1.120 too.
- HK Frontend 1.40.0 copied (diff clean), Home Assistant restarted; published to jazzphone/hk-frontend, tagged v1.40.0 with its GitHub Release (the Wiki had no changes). Still linked to the stopped App until the owner relinks it.
- Mantel Link unchanged at 0.1.12.

## Mantel 0.1.121 and HK Frontend 1.41.0 (2026-11-03)

- What ships (every commit since v0.1.120 read: phase 16 and the plans for phases 15 to 19): features turned on by themselves once the house has what they need (Music, Clean Areas, Energy, Live TV; two looks 2 minutes apart, a person's choice final, no command sent; hk_core/needs.py, features/auto.py; e5d1e614, 89d593c7), Advanced -> Features' Turn Features On Automatically and the rows' notes, the `feature.enabled` Info alert (5a48fec8, 6dc64e54), a home-network tuner's lineup read at the address checked with no redirects, and the reviews' fixes (233a4a47); docs/guide/Features.md.
- `tools/ci.py full` on the release tree (d10c2d3a): 51 of 51, nothing skipped (Docker running, the Caddy image test included). Release commit 1a4a4973, `ci.py versions` 5 of 5.
- Tagged v0.1.121 and published: release workflow run 41732488607, then the GitHub Release v0.1.121. Done by hand (Releasing.md): phase 15's new flow waits on main for this record.
- The house (the Proxmox LXC): `update` over SSH, 0.1.120 -> 0.1.121, build `a18d7a553db6323a`; the three services healthy, `/healthz?strict=1` 200, no "Traceback" or "ERROR"; Mantel Link reconnected. Two looks after the start, Mantel turned **Music** on by itself ("Music Assistant is connected."; `auto.decided.music` by `auto`); Clean Areas, Energy and Live TV were already on, and Live TV's `go2rtc_once` stands.
- HK Frontend 1.41.0 copied (diff clean), Home Assistant restarted (no errors; the old link to the stopped App still warns, as before); published to jazzphone/hk-frontend, tagged v1.41.0 with its GitHub Release (the Wiki had no changes).
- Mantel Link unchanged at 0.1.12.

## Mantel 0.1.122 and HK Frontend 1.42.0 (2026-11-04)

- What ships (every commit since v0.1.121 read): phase 19, the House Timeline (the page, the Home Grid block Recent, the camera sheet's strip, Settings → Timeline and Me's switches, the morning digest and the House alert group, two MCP tools, Include Timeline Pictures, migration 0033); phase 18's route table (Mantel refuses to start with an undeclared route; the socket's reads in the table), its review's fixes (`GET /api/stats` managers only, `GET /api/areas` filtered, a wall tablet never manages another person's sessions, an assistant tests an alert channel from home only), the type-checking ratchets and hk-grid-cards.js split into six parts; the screensaver's people staying over the time when the minute changes (127dd39c).
- `tools/ci.py full --all` on 72cba2e4 (the release tree but its version lines): 53 of 53, at `CI_JOBS=4`, from a worktree on this Mac's own disk (the same run from the SMB share timed out browser checks under the other sessions' load; main's tree from local disk passed the same way). Release commit 17e14082, `ci.py versions` 5 of 5.
- Tagged v0.1.122 and published: release workflow run 41814709990 (the `ha-apps` job failed on GitHub's incident that morning and passed when re-run), then the GitHub Release v0.1.122.
- The house (the Proxmox LXC): the first `update` waited for the published images (`.env` pins them) and kept 0.1.121; after the run, `update` over SSH, 0.1.121 -> 0.1.122, build `b71b80d83b2cec26`; the three services healthy, `/healthz?strict=1` 200, no "Traceback" or "ERROR"; migration 0033 applied; the Timeline records 111 entities (alarm 4, arrival 3, detection 58, door 11, doorbell 2, garage 1, lock 9, safety 23); Mantel Link reconnected.
- Found on the house: at the start the digest ran before Home Assistant gave the house's time zone (UTC until then) and stored an empty one for today (to no channel: House is off for every channel, and no person has Morning Summary on). Fixed on main after the release (the digest waits for the house's zone, and for a whole night watched); it ships with the next release.
- HK Frontend 1.42.0 built and copied with rsync --inplace (diff -rq clean), Home Assistant restarted through its MCP (no admin token here) and serves the new files, no new errors (the old link to the stopped App still warns, as before); published to jazzphone/hk-frontend `b091042`, tagged v1.42.0 with its GitHub Release.
- Mantel Link unchanged at 0.1.12.

## Mantel 0.1.123 (2026-11-04)

- Mantel 0.1.123, release commit `6fedd10`, tagged `v0.1.123`; the LXC 0.1.122 -> 0.1.123 (build `cefd0eca4e596530`).
- Images run 41855055196 (stage=images), promote run 41856265200, GitHub Release `v0.1.123`.
- Strict health 200, all services healthy, mantel-server built from `6fedd10`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit (retry) 0 s, images run started 4 s, images built and pushed 262 s, the LXC updated and healthy 151 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 83 s, GitHub Release 1 s; 8.5 minutes in all.
- The bundled release (the owner, 2026-11-04): phase 15 (faster releases: this tool), phase 17 (the Intercom, Message only) and phase 18 (the route table, type checks, three web splits; its B2 waits). Every commit since v0.1.122 read. `tools/ci.py full` on c66425b9, one group at a time (`CI_JOBS=4`): 53 of 53; edit-mode 1280x800 failed three times under the other sessions' load and passed in the final run.
- The first attempt (1f30a958) stopped after the release commit: GitHub answered 404 for the images run a second after the dispatch. Fixed (6fedd104: `run_view` asks again), `ci.py full` again, then `--retry`: the record above. Its 8.5 minutes are the whole release, house first.
- After HK Frontend 1.43.0's Home Assistant restart (below), Mantel reconnected at 15:27:39 UTC and stopped answering a second later at 100 % CPU; `docker compose restart mantel-server` at 15:30:18, healthy since (strict health 200, Home Assistant connected). Cause not found yet (see FASTER-RELEASES.md's Build log); the tool now checks Mantel after a component's restart.

## HK Frontend 1.43.0 (2026-11-04)

- hk-frontend 1.43.0, commit `4487afc`, tagged `hk-frontend/v1.43.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Published to jazzphone/hk-frontend main as `2e12009`, tagged `v1.43.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).

## Mantel 0.1.124 (2026-11-04)

- Mantel 0.1.124, release commit `f82ab39`, tagged `v0.1.124`; the LXC 0.1.123 -> 0.1.124 (build `95229e964d3f213e`).
- Images run 41909970817 (stage=images), promote run 41910956666, GitHub Release `v0.1.124`.
- Strict health 200, all services healthy, mantel-server built from `f82ab39`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 9 s, release commit on main 315 s, images run started 15 s, images built and pushed 211 s, the LXC updated and healthy 151 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 75 s, GitHub Release 3 s; 13.0 minutes in all.

- What ships: the fix for 0.1.123's hang after a Home Assistant restart (below), phase 18's B2 (hk-media.js in parts) and the screensaver's Date options. `tools/ci.py full` on 5cd6a283, one group at a time: 53 of 53 (some browser checks failed under the other sessions' load on a first try and passed on the next).
- The hang, found (the owner allowed Home Assistant restarts): with py-spy on the LXC host and a CPU watcher, the second restart reproduced it. Mantel reconnected while Home Assistant had no states yet, and each of the ~4500 first states that followed ran the notifications' `refresh()` over every entity (`Notifier.on_change` -> `accessories.members`). Now at most once every 2 s and once after the burst (f6e3a368, with a test that failed with 4500 reworks). On 0.1.124 two more restarts reconnected with 16 states: about 30 s near 100 % CPU while it caught up, then healthy, strict health 200. Before, it stayed there until restarted (3 and 2 minutes down on 2026-11-04).

## HK Frontend 1.44.0 (2026-11-04)

- hk-frontend 1.44.0, commit `892bfe5`, tagged `hk-frontend/v1.44.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (90 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (73 s).
- Published to jazzphone/hk-frontend main as `1ae1ccb`, tagged `v1.44.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.125 (2026-11-04)

- Mantel 0.1.125, release commit `c3adbbd`, tagged `v0.1.125`; the LXC 0.1.124 -> 0.1.125 (build `dd7f134703adfba8`).
- Images run 41932845676 (stage=images), promote run 41933829452, GitHub Release `v0.1.125`.
- Strict health 200, all services healthy, mantel-server built from `c3adbbd`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 7 s, release commit on main 237 s, images run started 4 s, images built and pushed 291 s, the LXC updated and healthy 149 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 12.9 minutes in all.

## Mantel 0.1.126 (2026-11-04)

- Mantel 0.1.126, release commit `6c8e50c`, tagged `v0.1.126`; the LXC 0.1.125 -> 0.1.126 (build `c0a1c298b13c7c7f`).
- Images run 41953205154 (stage=images), promote run 41953965636, GitHub Release `v0.1.126`.
- Strict health 200, all services healthy, mantel-server built from `6c8e50c`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 7 s, release commit on main 33 s, images run started 4 s, images built and pushed 242 s, the LXC updated and healthy 159 s, Linux suite passed 2 s, tagged 1 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 8.8 minutes in all.

## Mantel 0.1.127 (2026-11-05)

- Mantel 0.1.127, release commit `2df4e9b`, tagged `v0.1.127`; the LXC 0.1.126 -> 0.1.127 (build `c0a1c298b13c7c7f`).
- Images run 42015952546 (stage=images), promote run 42016935573, GitHub Release `v0.1.127`.
- Strict health 200, all services healthy, mantel-server built from `2df4e9b`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 6 s, release commit on main 36 s, images run started 5 s, images built and pushed 247 s, the LXC updated and healthy 159 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 84 s, GitHub Release 1 s; 9.1 minutes in all.

## Mantel 0.1.128 (2026-11-05)

- Mantel 0.1.128, release commit `03aeab6`, tagged `v0.1.128`; the LXC 0.1.127 -> 0.1.128 (build `9b39d08a0f6703f5`).
- Images run 42023262197 (stage=images), promote run 42024234917, GitHub Release `v0.1.128`.
- Strict health 200, all services healthy, mantel-server built from `03aeab6`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 6 s, release commit on main 40 s, images run started 5 s, images built and pushed 247 s, the LXC updated and healthy 170 s, Linux suite passed 3 s, tagged 3 s, promoted (latest, ha-apps) 69 s, GitHub Release 1 s; 9.1 minutes in all.

## Mantel 0.1.129 (2026-11-05)

- Mantel 0.1.129, release commit `1f24c52`, tagged `v0.1.129`; the LXC 0.1.128 -> 0.1.129 (build `170eeb722787dda4`).
- Images run 42032205385 (stage=images), promote run 42033220496, GitHub Release `v0.1.129`.
- Strict health 200, all services healthy, mantel-server built from `1f24c52`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 34 s, images run started 6 s, images built and pushed 232 s, the LXC updated and healthy 171 s, Linux suite passed 3 s, tagged 3 s, promoted (latest, ha-apps) 83 s, GitHub Release 1 s; 9.0 minutes in all.

## HK Frontend 1.45.0 (2026-11-05)

- hk-frontend 1.45.0, commit `e1c8b36`, tagged `hk-frontend/v1.45.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (67 s).
- Published to jazzphone/hk-frontend main as `45310fd`, tagged `v1.45.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.130 (2026-11-05)

- Mantel 0.1.130, release commit `27b7017`, tagged `v0.1.130`; the LXC 0.1.129 -> 0.1.130 (build `ffe17ed02cb2b9e2`).
- Images run 42037135258 (stage=images), promote run 42038173470, GitHub Release `v0.1.130`.
- Strict health 200, all services healthy, mantel-server built from `27b7017`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 29 s, release commit on main 32 s, images run started 4 s, images built and pushed 259 s, the LXC updated and healthy 157 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 98 s, GitHub Release 1 s; 9.7 minutes in all.

## Mantel 0.1.131 (2026-11-05)

- Mantel 0.1.131, release commit `c6d72c7`, tagged `v0.1.131`; the LXC 0.1.130 -> 0.1.131 (build `ffe17ed02cb2b9e2`).
- Images run 42043405604 (stage=images), promote run 42044589422, GitHub Release `v0.1.131`.
- Strict health 200, all services healthy, mantel-server built from `c6d72c7`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 6 s, release commit on main 34 s, images run started 5 s, images built and pushed 276 s, the LXC updated and healthy 154 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 98 s, GitHub Release 1 s; 9.6 minutes in all.

## Mantel 0.1.132 (2026-11-05)

- Mantel 0.1.132, release commit `96154e0`, tagged `v0.1.132`; the LXC 0.1.131 -> 0.1.132 (build `ffe17ed02cb2b9e2`).
- Images run 42079682294 (stage=images), promote run 42080706013, GitHub Release `v0.1.132`.
- Strict health 200, all services healthy, mantel-server built from `96154e0`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 33 s, images run started 5 s, images built and pushed 227 s, the LXC updated and healthy 154 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 84 s, GitHub Release 1 s; 8.5 minutes in all.

## Mantel 0.1.133 (2026-11-05)

- Mantel 0.1.133, release commit `a21c6a9`, tagged `v0.1.133`; the LXC 0.1.132 -> 0.1.133 (build `ffe17ed02cb2b9e2`).
- Images run 42085154352 (stage=images), promote run 42086568061, GitHub Release `v0.1.133`.
- Strict health 200, all services healthy, mantel-server built from `a21c6a9`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 35 s, images run started 15 s, images built and pushed 357 s, the LXC updated and healthy 154 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 98 s, GitHub Release 1 s; 11.1 minutes in all.

## Mantel 0.1.134 (2026-11-05)

- Mantel 0.1.134, release commit `f1c843f`, tagged `v0.1.134`; the LXC 0.1.133 -> 0.1.134 (build `8a27caa9ac7b7073`).
- Images run 42103130701 (stage=images), promote run 42104225866, GitHub Release `v0.1.134`.
- Strict health 200, all services healthy, mantel-server built from `f1c843f`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 34 s, images run started 4 s, images built and pushed 259 s, the LXC updated and healthy 155 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 129 s, GitHub Release 1 s; 9.9 minutes in all.

## Mantel 0.1.135 (2026-11-05)

- Mantel 0.1.135, release commit `913fb28`, tagged `v0.1.135`; the LXC 0.1.134 -> 0.1.135 (build `8a27caa9ac7b7073`).
- Images run 42107998832 (stage=images), promote run 42109092130, GitHub Release `v0.1.135`.
- Strict health 200, all services healthy, mantel-server built from `913fb28`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 32 s, images run started 4 s, images built and pushed 243 s, the LXC updated and healthy 175 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 9.1 minutes in all.

## Mantel 0.1.136 (2026-11-05)

- Mantel 0.1.136, release commit `a865e1a`, tagged `v0.1.136`; the LXC 0.1.135 -> 0.1.136 (build `883a0903781bdc19`).
- Images run 42121005842 (stage=images), promote run 42121941028, GitHub Release `v0.1.136`.
- Strict health 200, all services healthy, mantel-server built from `a865e1a`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 34 s, images run started 4 s, images built and pushed 242 s, the LXC updated and healthy 154 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 81 s, GitHub Release 1 s; 8.7 minutes in all.

## Mantel 0.1.137 (2026-11-05)

- Mantel 0.1.137, release commit `df3559c`, tagged `v0.1.137`; the LXC 0.1.136 -> 0.1.137 (build `df2a1eabcd3bd92b`).
- Images run 42127319126 (stage=images), promote run 42128278121, GitHub Release `v0.1.137`.
- Strict health 200, all services healthy, mantel-server built from `df3559c`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 6 s, release commit on main 33 s, images run started 4 s, images built and pushed 270 s, the LXC updated and healthy 152 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 66 s, GitHub Release 1 s; 8.9 minutes in all.

## HK Frontend 1.46.0 (2026-11-05)

- hk-frontend 1.46.0, commit `b079ca7`, tagged `hk-frontend/v1.46.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (46 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (69 s).
- Published to jazzphone/hk-frontend main as `10c5a53`, tagged `v1.46.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).

## Mantel 0.1.138 (2026-11-05)

- Mantel 0.1.138, release commit `875fd10`, tagged `v0.1.138`; the LXC 0.1.137 -> 0.1.138 (build `12de03d2cc91c0f7`).
- Images run 42133898259 (stage=images), promote run 42134774406, GitHub Release `v0.1.138`.
- Strict health 200, all services healthy, mantel-server built from `875fd10`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 32 s, images run started 4 s, images built and pushed 258 s, the LXC updated and healthy 158 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 104 s, GitHub Release 6 s; 9.5 minutes in all.

## Mantel 0.1.139 (2026-11-05)

- Mantel 0.1.139, release commit `2bc1c14`, tagged `v0.1.139`; the LXC 0.1.138 -> 0.1.139 (build `bf004d1d68762c4d`).
- Images run 42157082460 (stage=images), promote run 42157591896, GitHub Release `v0.1.139`.
- Strict health 200, all services healthy, mantel-server built from `2bc1c14`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit (retry) 0 s, images run started 3 s, images built and pushed 81 s, the LXC updated and healthy 149 s, Linux suite passed 67 s, tagged 2 s, promoted (latest, ha-apps) 65 s, GitHub Release 1 s; 6.2 minutes in all.

## HK Frontend 1.47.0 (2026-11-05)

- hk-frontend 1.47.0, commit `daa1813`, tagged `hk-frontend/v1.47.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (68 s).
- Published to jazzphone/hk-frontend main as `bcfb99d`, tagged `v1.47.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.140 (2026-11-05)

- Mantel 0.1.140, release commit `c7ccea8`, tagged `v0.1.140`; the LXC 0.1.139 -> 0.1.140 (build `bf004d1d68762c4d`).
- Images run 42159025085 (stage=images), promote run 42159622561, GitHub Release `v0.1.140`.
- Strict health 200, all services healthy, mantel-server built from `c7ccea8`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 29 s, images run started 4 s, images built and pushed 226 s, the LXC updated and healthy 145 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 98 s, GitHub Release 1 s; 8.5 minutes in all.

## Mantel 0.1.141 (2026-11-06)

- Mantel 0.1.141, release commit `3d21113`, tagged `v0.1.141`; the LXC 0.1.140 -> 0.1.141 (build `932837e78e9d972c`).
- Images run 42208602019 (stage=images), promote run 42209527285, GitHub Release `v0.1.141`.
- Strict health 200, all services healthy, mantel-server built from `3d21113`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 33 s, images run started 5 s, images built and pushed 275 s, the LXC updated and healthy 158 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 66 s, GitHub Release 1 s; 9.1 minutes in all.

## Mantel 0.1.142 (2026-11-06)

- Mantel 0.1.142, release commit `60f4720`, tagged `v0.1.142`; the LXC 0.1.141 -> 0.1.142 (build `55da5ff9bf41cffe`).
- Images run 42243859180 (stage=images), promote run 42244952918, GitHub Release `v0.1.142`.
- Strict health 200, all services healthy, mantel-server built from `60f4720`, Home Assistant connected for 64 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 33 s, images run started 5 s, images built and pushed 260 s, the LXC updated and healthy 153 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 2 s; 9.0 minutes in all.

## Mantel 0.1.143 (2026-11-06)

- Mantel 0.1.143, release commit `6298107`, tagged `v0.1.143`; the LXC 0.1.142 -> 0.1.143 (build `08b1249121874da9`).
- Images run 42253116134 (stage=images), promote run 42254208281, GitHub Release `v0.1.143`.
- Strict health 200, all services healthy, mantel-server built from `6298107`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 35 s, images run started 6 s, images built and pushed 259 s, the LXC updated and healthy 146 s, Linux suite passed 2 s, tagged 3 s, promoted (latest, ha-apps) 98 s, GitHub Release 1 s; 9.2 minutes in all.

## Mantel 0.1.144 (2026-11-06)

- Mantel 0.1.144, release commit `a16c70e`, tagged `v0.1.144`; the LXC 0.1.143 -> 0.1.144 (build `44dc6af12d51d16c`).
- Images run 42263527574 (stage=images), promote run 42264530533, GitHub Release `v0.1.144`.
- Strict health 200, all services healthy, mantel-server built from `a16c70e`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 31 s, images run started 5 s, images built and pushed 243 s, the LXC updated and healthy 148 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 66 s, GitHub Release 1 s; 8.4 minutes in all.

## Mantel 0.1.145 (2026-11-06)

- Mantel 0.1.145, release commit `81734f7`, tagged `v0.1.145`; the LXC 0.1.144 -> 0.1.145 (build `d926d58e0be0d89e`).
- Images run 42300728157 (stage=images), promote run 42301617731, GitHub Release `v0.1.145`.
- Strict health 200, all services healthy, mantel-server built from `81734f7`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 7 s, release commit on main 31 s, images run started 4 s, images built and pushed 227 s, the LXC updated and healthy 176 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 98 s, GitHub Release 1 s; 9.1 minutes in all.

## Mantel 0.1.146 (2026-11-07)

- Mantel 0.1.146, release commit `f816541`, tagged `v0.1.146`; the LXC 0.1.145 -> 0.1.146 (build `eed240b706f23c22`).
- Images run 42357341724 (stage=images), promote run 42358165501, GitHub Release `v0.1.146`.
- Strict health 200, all services healthy, mantel-server built from `f816541`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed when run again (it failed once).
- Times: preflight 3 s, release commit on main 29 s, images run started 3 s, images built and pushed 256 s, the LXC updated and healthy 170 s, Linux suite passed when run again (it failed once) 273 s, tagged 1 s, promoted (latest, ha-apps) 97 s, GitHub Release 1 s; 13.9 minutes in all.

## HK Frontend 1.48.0 (2026-11-07)

- hk-frontend 1.48.0, commit `1127f12`, tagged `hk-frontend/v1.48.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (46 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (63 s).
- Published to jazzphone/hk-frontend main as `92f88bc`, tagged `v1.48.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).

## Mantel 0.1.147 (2026-11-07)

- Mantel 0.1.147, release commit `9f077be`, tagged `v0.1.147`; the LXC 0.1.146 -> 0.1.147 (build `d083c166ccd21fef`).
- Images run 42386171955 (stage=images), promote run 42386695152, GitHub Release `v0.1.147`.
- Strict health 200, all services healthy, mantel-server built from `9f077be`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 34 s, images run started 4 s, images built and pushed 241 s, the LXC updated and healthy 152 s, Linux suite passed 2 s, tagged 4 s, promoted (latest, ha-apps) 81 s, GitHub Release 1 s; 8.7 minutes in all.

## HK Frontend 1.48.1 (2026-11-07)

- hk-frontend 1.48.1, commit `d0babf6`, tagged `hk-frontend/v1.48.1`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (45 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (62 s).
- Published to jazzphone/hk-frontend main as `db94126`, tagged `v1.48.1` and released on GitHub.
- The Wiki had no changes.

## Mantel Link 0.1.13 (2026-11-07)

- mantel-link 0.1.13, commit `1944961`, tagged `mantel-link/v0.1.13`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/mantel_link/mantel-link.js?v=0.1.13` (35 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (70 s).
- Published to jazzphone/mantel-link main as `d7e55f3`, tagged `v0.1.13` and released on GitHub.

## Mantel 0.1.148 (2026-11-07)

- Mantel 0.1.148, release commit `1c44ba5`, tagged `v0.1.148`; the LXC 0.1.147 -> 0.1.148 (build `ed88f2cd4dc398d3`).
- Images run 42411815841 (stage=images), promote run 42412307088, GitHub Release `v0.1.148`.
- Strict health 200, all services healthy, mantel-server built from `1c44ba5`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit (retry) 0 s, images run started 3 s, images built and pushed 224 s, the LXC updated and healthy 150 s, Linux suite passed 2 s, tagged 1 s, promoted (latest, ha-apps) 81 s, GitHub Release 1 s; 7.8 minutes in all.

## HK Frontend 1.48.2 (2026-11-07)

- hk-frontend 1.48.2, commit `87cf8b3`, tagged `hk-frontend/v1.48.2`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (67 s).
- Published to jazzphone/hk-frontend main as `3ee1781`, tagged `v1.48.2` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).

## Mantel 0.1.149 (2026-11-07)

- Mantel 0.1.149, release commit `effd6fb`, tagged `v0.1.149`; the LXC 0.1.148 -> 0.1.149 (build `6ddd2c4b842efb16`).
- Images run 42415764282 (stage=images), promote run 42416251446, GitHub Release `v0.1.149`.
- Strict health 200, all services healthy, mantel-server built from `effd6fb`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit (retry) 0 s, images run started 4 s, images built and pushed 212 s, the LXC updated and healthy 150 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 85 s, GitHub Release 1 s; 7.7 minutes in all.

## HK Frontend 1.48.3 (2026-11-07)

- hk-frontend 1.48.3, commit `54d8204`, tagged `hk-frontend/v1.48.3`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (71 s).
- Published to jazzphone/hk-frontend main as `7904427`, tagged `v1.48.3` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.150 (2026-11-07)

- Mantel 0.1.150, release commit `af1b577`, tagged `v0.1.150`; the LXC 0.1.149 -> 0.1.150 (build `09c3f17eb6cd4960`).
- Images run 42433019442 (stage=images), promote run 42433573053, GitHub Release `v0.1.150`.
- Strict health 200, all services healthy, mantel-server built from `af1b577`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 3 s, release commit on main 34 s, images run started 4 s, images built and pushed 257 s, the LXC updated and healthy 177 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 66 s, GitHub Release 1 s; 9.1 minutes in all.

## Mantel 0.1.151 (2026-11-08)

- Mantel 0.1.151, release commit `acf53a7`, tagged `v0.1.151`; the LXC 0.1.150 -> 0.1.151 (build `7203dc24ed8d50ce`).
- Images run 42477724650 (stage=images), promote run 42478166335, GitHub Release `v0.1.151`.
- Strict health 200, all services healthy, mantel-server built from `acf53a7`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 3 s, release commit on main 30 s, images run started 3 s, images built and pushed 224 s, the LXC updated and healthy 148 s, Linux suite passed 2 s, tagged 1 s, promoted (latest, ha-apps) 97 s, GitHub Release 1 s; 8.5 minutes in all.

## Mantel 0.1.152 (2026-11-08)

- Mantel 0.1.152, release commit `27ea48e`, tagged `v0.1.152`; the LXC 0.1.151 -> 0.1.152 (build `c811242322e829e8`).
- Images run 42494903048 (stage=images), promote run 42495421164, GitHub Release `v0.1.152`.
- Strict health 200, all services healthy, mantel-server built from `27ea48e`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 3 s, release commit on main 29 s, images run started 3 s, images built and pushed 208 s, the LXC updated and healthy 151 s, Linux suite passed 2 s, tagged 1 s, promoted (latest, ha-apps) 65 s, GitHub Release 1 s; 7.7 minutes in all.

## HK Frontend 1.49.0 (2026-11-08)

- hk-frontend 1.49.0, commit `2526bb8`, tagged `hk-frontend/v1.49.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (45 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (63 s).
- Published to jazzphone/hk-frontend main as `16966a5`, tagged `v1.49.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.153 (2026-11-08)

- Mantel 0.1.153, release commit `ca96004`, tagged `v0.1.153`; the LXC 0.1.152 -> 0.1.153 (build `4eff91c7c68e54ba`).
- Images run 42507010512 (stage=images), promote run 42507538464, GitHub Release `v0.1.153`.
- Strict health 200, all services healthy, mantel-server built from `ca96004`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 3 s, release commit on main 35 s, images run started 3 s, images built and pushed 239 s, the LXC updated and healthy 147 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 81 s, GitHub Release 1 s; 8.5 minutes in all.

## HK Frontend 1.50.0 (2026-11-08)

- hk-frontend 1.50.0, commit `edb0078`, tagged `hk-frontend/v1.50.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (64 s).
- Published to jazzphone/hk-frontend main as `e692151`, tagged `v1.50.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.154 (2026-11-08)

- Mantel 0.1.154, release commit `14caf6f`, tagged `v0.1.154`; the LXC 0.1.153 -> 0.1.154 (build `8e16abbbc3fd60e8`).
- Images run 42533325271 (stage=images), promote run 42533934334, GitHub Release `v0.1.154`.
- Strict health 200, all services healthy, mantel-server built from `14caf6f`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 40 s, images run started 4 s, images built and pushed 257 s, the LXC updated and healthy 158 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 66 s, GitHub Release 1 s; 8.9 minutes in all.

## HK Frontend 1.51.0 (2026-11-08)

- hk-frontend 1.51.0, commit `1196714`, tagged `hk-frontend/v1.51.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (67 s).
- Published to jazzphone/hk-frontend main as `03b36e9`, untagged.
- The Wiki had no changes.

## Mantel 0.1.155 (2026-11-08)

- Mantel 0.1.155, release commit `e71be9e`, tagged `v0.1.155`; the LXC 0.1.154 -> 0.1.155 (build `ab68ae0da1f346ce`).
- Images run 42545685615 (stage=images), promote run 42546297245, GitHub Release `v0.1.155`.
- Strict health 200, all services healthy, mantel-server built from `e71be9e`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 34 s, images run started 4 s, images built and pushed 258 s, the LXC updated and healthy 164 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 65 s, GitHub Release 1 s; 8.9 minutes in all.

## HK Frontend 1.52.0 (2026-11-08)

- hk-frontend 1.52.0, commit `b3ece82`, tagged `hk-frontend/v1.52.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (62 s).
- Published to jazzphone/hk-frontend main as `d82837d`, tagged `v1.52.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.156 (2026-11-08)

- Mantel 0.1.156, release commit `09f8662`, tagged `v0.1.156`; the LXC 0.1.156 -> 0.1.156 (build `c7eaa4ba1a60bb59`).
- Images run 42555422506 (stage=images), promote run 42555878758, GitHub Release `v0.1.156`.
- Strict health 200, all services healthy, mantel-server built from `09f8662`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit (retry) 0 s, images run started 4 s, images built and pushed 114 s, the LXC updated and healthy 134 s, Linux suite passed 35 s, tagged 2 s, promoted (latest, ha-apps) 81 s, GitHub Release 1 s; 6.3 minutes in all.

## HK Frontend 1.53.0 (2026-11-08)

- hk-frontend 1.53.0, commit `c1049b2`, tagged `hk-frontend/v1.53.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (68 s).
- Published to jazzphone/hk-frontend main as `01c67c5`, tagged `v1.53.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.157 (2026-11-09)

- Mantel 0.1.157, release commit `aa56fc0`, tagged `v0.1.157`; the LXC 0.1.156 -> 0.1.157 (build `53de663521bd2216`).
- Images run 42678390124 (stage=images), promote run 42679467062, GitHub Release `v0.1.157`.
- Strict health 200, all services healthy, mantel-server built from `aa56fc0`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 38 s, images run started 5 s, images built and pushed 248 s, the LXC updated and healthy 155 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 84 s, GitHub Release 1 s; 9.0 minutes in all.

## HK Frontend 1.54.0 (2026-11-09)

- hk-frontend 1.54.0, commit `f1ed678`, tagged `hk-frontend/v1.54.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (64 s).
- Published to jazzphone/hk-frontend main as `19f55ac`, tagged `v1.54.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.158 (2026-11-09)

- Mantel 0.1.158, release commit `412c91c`, tagged `v0.1.158`; the LXC 0.1.157 -> 0.1.158 (build `6cc7a16657c550f0`).
- Images run 42691328678 (stage=images), promote run 42692486763, GitHub Release `v0.1.158`.
- Strict health 200, all services healthy, mantel-server built from `412c91c`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit on main 36 s, images run started 5 s, images built and pushed 275 s, the LXC updated and healthy 152 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 9.3 minutes in all.

## HK Frontend 1.54.1 (2026-11-09)

- hk-frontend 1.54.1, commit `6f2fda7`, tagged `hk-frontend/v1.54.1`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (66 s).
- Published to jazzphone/hk-frontend main as `433cbcf`, tagged `v1.54.1` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.159 (2026-11-09)

- Mantel 0.1.159, release commit `de7d2ce`, tagged `v0.1.159`; the LXC 0.1.158 -> 0.1.159 (build `a0a2560dd0f02702`).
- Images run 42721584569 (stage=images), promote run 42722459901, GitHub Release `v0.1.159`.
- Strict health 200, all services healthy, mantel-server built from `de7d2ce`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 34 s, images run started 4 s, images built and pushed 226 s, the LXC updated and healthy 159 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 8.6 minutes in all.

## HK Frontend 1.55.0 (2026-11-09)

- hk-frontend 1.55.0, commit `45ad32f`, tagged `hk-frontend/v1.55.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (69 s).
- Published to jazzphone/hk-frontend main as `37f60b7`, tagged `v1.55.0` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.160 (2026-11-09)

- Mantel 0.1.160, release commit `d0861a5`, tagged `v0.1.160`; the LXC 0.1.159 -> 0.1.160 (build `5908b9de335adda8`).
- Images run 42735880877 (stage=images), promote run 42736782203, GitHub Release `v0.1.160`.
- Strict health 200, all services healthy, mantel-server built from `d0861a5`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 32 s, images run started 4 s, images built and pushed 255 s, the LXC updated and healthy 197 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 83 s, GitHub Release 1 s; 9.7 minutes in all.

## HK Frontend 1.56.0 (2026-11-09)

- hk-frontend 1.56.0, commit `a9db333`, tagged `hk-frontend/v1.56.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (69 s).
- Published to jazzphone/hk-frontend main as `91232ec`, tagged `v1.56.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).

## Mantel 0.1.161 (2026-11-10)

- Mantel 0.1.161, release commit `5daf426`, tagged `v0.1.161`; the LXC 0.1.160 -> 0.1.161 (build `883bd41e05cb0d4a`).
- Images run 42822145294 (stage=images), promote run 42823208602, GitHub Release `v0.1.161`.
- Strict health 200, all services healthy, mantel-server built from `5daf426`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 11 s, release commit on main 140 s, images run started 4 s, images built and pushed 260 s, the LXC updated and healthy 148 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 10.8 minutes in all.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## HK Frontend 1.57.0 (2026-11-10)

- hk-frontend 1.57.0, commit `63033ef`, tagged `hk-frontend/v1.57.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (64 s).
- Published to jazzphone/hk-frontend main as `6ed415a`, untagged.
- The Wiki had no changes.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## Mantel 0.1.162 (2026-11-10)

- Mantel 0.1.162, release commit `8eb774b`, tagged `v0.1.162`; the LXC 0.1.161 -> 0.1.162 (build `9bc0b8437c5df283`).
- Images run 42890576935 (stage=images), promote run 42891744778, GitHub Release `v0.1.162`.
- Strict health 200, all services healthy, mantel-server built from `8eb774b`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 8 s, release commit on main 33 s, images run started 15 s, images built and pushed 246 s, the LXC updated and healthy 150 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 83 s, GitHub Release 1 s; 9.0 minutes in all.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## HK Frontend 1.58.0 (2026-11-10)

- hk-frontend 1.58.0, commit `0c6fc7c`, tagged `hk-frontend/v1.58.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (64 s).
- Published to jazzphone/hk-frontend main as `666dfb6`, tagged `v1.58.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## Mantel 0.1.163 (2026-11-11)

- Mantel 0.1.163, release commit `5077af2`, tagged `v0.1.163`; the LXC 0.1.162 -> 0.1.163 (build `503ab4c0b0802d51`).
- Images run 43056939033 (stage=images), promote run 43058083526, GitHub Release `v0.1.163`.
- Strict health 200, all services healthy, mantel-server built from `5077af2`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 145 s, images run started 4 s, images built and pushed 246 s, the LXC updated and healthy 158 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 90 s, GitHub Release 1 s; 10.9 minutes in all.

## HK Frontend 1.59.0 (2026-11-11)

- hk-frontend 1.59.0, commit `cdf45b6`, tagged `hk-frontend/v1.59.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (293 s).
- Published to jazzphone/hk-frontend main as `8f1eafa`, tagged `v1.59.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).

## Mantel Link 0.1.14 (2026-11-11)

- mantel-link 0.1.14, commit `b1a41b1`, tagged `mantel-link/v0.1.14`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/mantel_link/mantel-link.js?v=0.1.14` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (308 s).
- Published to jazzphone/mantel-link main as `ecfddc9`, tagged `v0.1.14` and released on GitHub.

## Mantel 0.1.164 (2026-11-11)

- Mantel 0.1.164, release commit `61603b3`, tagged `v0.1.164`; the LXC 0.1.163 -> 0.1.164 (build `fd22f8a72c419cc1`).
- Images run 43067159859 (stage=images), promote run 43068279520, GitHub Release `v0.1.164`.
- Strict health 200, all services healthy, mantel-server built from `61603b3`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 3 s, release commit on main 41 s, images run started 15 s, images built and pushed 229 s, the LXC updated and healthy 161 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 83 s, GitHub Release 1 s; 9.0 minutes in all.

## HK Frontend 1.59.1 (2026-11-11)

- hk-frontend 1.59.1, commit `130f7bb`, tagged `hk-frontend/v1.59.1`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (41 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (327 s).
- Published to jazzphone/hk-frontend main as `464d1c4`, tagged `v1.59.1` and released on GitHub.
- The Wiki had no changes.

## Mantel 0.1.165 (2026-11-11)

- Phase 25 (docs/phase25/PLAN.md). The owner's OK, in the building session: "Ok sounds good, so i'm good with 1-9 (or 2-9 once the full run finishes)" (item 8 was this release), then "Yes I am good with a new release to the house".
- The first attempt (release commit `deb2b88`) put 0.1.165 on the LXC healthy, then stopped before its tag: the Linux suite failed twice (two tests read the pinned TypeScript the runner does not install; move_py's proof left `__pycache__`). Fixed in `b33bd85`, a whole `tools/ci.py full --release` passed on it, and `--retry` finished the release from it. (The release's full runs before that: one `media-card-check` timing failure that passed alone twice, one Docker Hub timeout in `caddy-image`.)
- Mantel 0.1.165, release commit `b33bd85`, tagged `v0.1.165`; the LXC 0.1.165 -> 0.1.165 (build `76bbe114f6555b20`).
- Images run 43120056520 (stage=images), promote run 43120884939, GitHub Release `v0.1.165`.
- Strict health 200, all services healthy, mantel-server built from `b33bd85`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit (retry) 0 s, images run started 4 s, images built and pushed 131 s, the LXC updated and healthy 135 s, Linux suite passed 116 s, tagged 2 s, promoted (latest, ha-apps) 114 s, GitHub Release 1 s; 8.5 minutes in all.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## HK Frontend 1.59.2 (2026-11-11)

- hk-frontend 1.59.2, commit `71e87c8`, tagged `hk-frontend/v1.59.2`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (40 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (302 s).
- Published to jazzphone/hk-frontend main as `ed048b6`, tagged `v1.59.2` and released on GitHub.
- The Wiki had no changes.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## Mantel 0.1.166 (2026-11-11)

- Phase 25's follow-ups (docs/phase25/PLAN.md, round four): the old module paths dropped, `connect_proof` in `network/`, HK's three biggest settings files split. The owner's OK, in the building session: "Ok, so lets do connect_proof, we should also do hk-settings and hk-library while we are here" (with 0.1.166 among the steps agreed earlier: "I'd like to these after step 6 please", "Yes I am good with a new release to the house").
- Its first release run failed 16 browser checks on one real bug (the library card registered before its methods came with its parts), fixed and split again (`da890d6`); one fictional-house flake after it (`e1d2895`). The first attempt (release commit `5e91ad3`) put 0.1.166 on the LXC healthy and stopped before its tag on a test that read the pinned TypeScript the Linux runner lacks; fixed in `3687dbd`, and `--retry` finished from it. The release checks were trimmed the same night (`87ed730`): the last full run, 10 min 20 s.
- Mantel 0.1.166, release commit `3687dbd`, tagged `v0.1.166`; the LXC 0.1.166 -> 0.1.166 (build `12b406544b0b2e0c`).
- Images run 43135361248 (stage=images), promote run 43136996719, GitHub Release `v0.1.166`.
- Strict health 200, all services healthy, mantel-server built from `3687dbd`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit (retry) 0 s, images run started 4 s, images built and pushed 114 s, the LXC updated and healthy 170 s, Linux suite passed 573 s, tagged 2 s, promoted (latest, ha-apps) 66 s, GitHub Release 1 s; 15.6 minutes in all.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## HK Frontend 1.59.3 (2026-11-11)

- hk-frontend 1.59.3, commit `0e2c1cc`, tagged `hk-frontend/v1.59.3`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (37 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (307 s).
- Published to jazzphone/hk-frontend main as `f5a13e0`, tagged `v1.59.3` and released on GitHub.
- The Wiki had no changes.
- The 5 Kiosk Satellite tablets: cache cleared (5) and the page reloaded (kitchen, living room, loft, master bathroom, master bedroom).

## Mantel Link 0.1.15 (2026-11-14)

- mantel-link 0.1.15, commit `913a9e3`, tagged `mantel-link/v0.1.15`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves Mantel Link 0.1.15.
- `release_house.py` stopped at its last check: Mantel on the LXC runs another session's hotfix (`37be924d`), not the
  checkout's `3687dbd2`, so the revision check could not pass. Checked by hand instead: mantel-server healthy, strict
  health 200, Home Assistant connected again 349 s after the restart, no errors in its log; then tagged by hand.
- What it carries: phase 31's Apple TV camera, its motion sensor and the HomeKit Bridge entry (nothing happens until
  Mantel has phase 31), and phase 28's HomePod next-alarm timestamp sensors. Mantel itself was held back (the owner).
- Not published to jazzphone/mantel-link (the release's default).
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (living room, master bathroom, master bedroom, office).

## HK Frontend 1.60.0 (2026-11-15)

- The owner's OK, in this session: "Release it" (after the iPhone Duo fix, `5e15738c`).
- hk-frontend 1.60.0, commit `c27a400`, tagged `hk-frontend/v1.60.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (the new `hk-base.js` checked too: it carries the fix).
- `release_house.py` stopped at its last check, as Mantel Link 0.1.15's did: Mantel on the LXC runs hotfix
  `3bd980482`, not the checkout's `3687dbd2`, so the revision check could not pass. Checked by hand instead:
  mantel-server healthy, strict health 200, Home Assistant connected again about 6.5 min after the restart, Mantel Link
  and HK Frontend linked, no "Traceback" or "ERROR" in its log; then tagged and published with the tool's own steps.
- What it carries: the iPhone Duo's two tiles across in the Home Assistant app (Home Assistant 2026.11 pads its views by
  the side safe area itself), and the web app the house's Mantel tablets already run (Motion's own switch, the Home
  block, HomeView's Glyphs and no wells, the AirPlay-style speakers, the swipe and Pre-rendered glass fixes).
- The release's full runs (57faa807): `types-py` first failed on `hk_core/music/airplay_groups.py` (fixed in
  `57faa807`); `music-pane-check-webkit` failed twice under load (two different waits; passed alone and in the third
  run), `test_live_tv.py::test_a_quick_retune_keeps_the_stream` once (passed alone 3 of 3); the fourth whole run passed.
- Published to jazzphone/hk-frontend main as `fdef2c3`, tagged `v1.60.0` and released on GitHub.
- The Wiki had no changes.
- The tablets' refresh failed in the tool (Home Assistant's entity registry list is 4.2 MB, past aiohttp's 4 MB
  message cap; the cap raised in `tools/release_house.py`), then `refresh-kiosks`: the 4 Kiosk Satellite tablets'
  cache cleared (4) and the page reloaded (living room, master bathroom, master bedroom, office).

## Mantel 0.1.167 (2026-11-15)

- The owner's OK, in this session: "We probably should push new releases of everything, mantel, mantel-link, and hk frontend if they all need it. Please put them on the house as well!" Mantel Link was left at 0.1.15: nothing it ships changed since (`release_house.py plan`).
- Before the release, two of the owner's fixes from the same session: a Large or Extra Large Now Playing block's drifting title passed over the cover (`cc79e937`), and the confirm and choose dialogs were the dark alert gray under Flat Light's dark ink (`1133e335`). The release's full run (`full --release`, from a worktree on local disk) passed on `1133e335`: 98 passed, 1 unchanged.
- Mantel 0.1.167, release commit `3f77fcd`, tagged `v0.1.167`; the LXC 0.1.166 -> 0.1.167 (build `996858a1df89cf82`).
- Images run 43749543218 (stage=images), promote run 43750258385, GitHub Release `v0.1.167`.
- Strict health 200, all services healthy, mantel-server built from `3f77fcd`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 4 s, release commit on main 228 s, images run started 3 s, images built and pushed 259 s, the LXC updated and healthy 183 s, Linux suite passed 2 s, tagged 4 s, promoted (latest, ha-apps) 76 s, GitHub Release 2 s; 12.7 minutes in all.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (living room, master bathroom, master bedroom, office).

## HK Frontend 1.61.0 (2026-11-15)

- hk-frontend 1.61.0, commit `2754276`, tagged `hk-frontend/v1.61.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (49 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (86 s).
- Published to jazzphone/hk-frontend main as `ab14ef3`; the release ran without `--github-release`, so `v1.61.0` was tagged on `ab14ef3` and released on GitHub by hand afterward, with publish.py's own steps (an annotated tag as jazzphone, the changelog's 1.61.0 section as the notes), as 1.60.0 was.
- The Wiki had no changes.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (living room, master bathroom, master bedroom, office).

## Mantel 0.1.168 (2026-11-15)

- The owner's OK, in this session: "can you push all of these fixes over the current release and re-release it?" (a tag is never moved: 0.1.168 and HK Frontend 1.61.1 after 0.1.167 / 1.61.0), and "We should probably look into that before this new release goes out" for the Side Pane's calendar.
- What it carries, all already on the house as hotfixes except the last two: the screensaver wears no Appearance (`22333d21`), no gray squares behind the speakers in Flat Light (`de357ca2`), Flat's page grounds fade in a swipe and the Pages screen has no blur in Flat (`6be7edef`), the Side Pane's calendar asks again by itself (`1571d6f1`), and Flat's values blanked on the screensaver only while the screen is Flat (`62fe3ec9`; `22333d21` had blanked eleven of the Glass looks' own values on it too).
- Its full runs: `music-pane-check-webkit` failed twice in a row under load (the music slide's speaker line, then the screensaver gone before a second drag of Up Next) and passed alone and in the next two runs; `SAVER-STATE.md` (generated, by line) written again twice.
- Before it, 2026-11-15 ~17:30: Docker on the LXC could start no container (its `/dev/null` was proxmox2's deleted one); the owner recreated the host's `/dev/null` and rebooted CT 103.
- Mantel 0.1.168, release commit `16399f8`, tagged `v0.1.168`; the LXC 0.1.167 -> 0.1.168 (build `a495f0317aad425d`).
- Images run 43774580041 (stage=images), promote run 43775240614, GitHub Release `v0.1.168`.
- Strict health 200, all services healthy, mantel-server built from `16399f8`, Home Assistant connected for 64 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 3 s, release commit on main 224 s, images run started 3 s, images built and pushed 257 s, the LXC updated and healthy 165 s, Linux suite passed 3 s, tagged 3 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 12.4 minutes in all.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (living room, master bathroom, master bedroom, office).

## HK Frontend 1.61.1 (2026-11-15)

- hk-frontend 1.61.1, commit `c970ce1`, tagged `hk-frontend/v1.61.1`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (53 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (62 s).
- Published to jazzphone/hk-frontend main as `8c8d415`, tagged `v1.61.1` and released on GitHub.
- The Wiki had no changes.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (living room, master bathroom, master bedroom, office).

## Mantel 0.1.169 (2026-11-21)

- Mantel 0.1.169, release commit `ab368ce`, tagged `v0.1.169`; the LXC 0.1.168 -> 0.1.169 (build `5b9f06432c9b8515`).
- Images run 44984594288 (stage=images), promote run 44985092619, GitHub Release `v0.1.169`.
- Strict health 200, all services healthy, mantel-server built from `ab368ce`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 5 s, release commit (retry) 0 s, images run started 4 s, images built and pushed 221 s, the LXC updated and healthy 174 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 82 s, GitHub Release 1 s; 8.2 minutes in all.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master bedroom).

## HK Frontend 1.61.2 (2026-11-21)

- hk-frontend 1.61.2, commit `a59b712`, tagged `hk-frontend/v1.61.2`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (48 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (64 s).
- Published to jazzphone/hk-frontend main as `642903c`, tagged `v1.61.2` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master bedroom).

## Mantel 0.1.170 (2026-11-25)

- Mantel 0.1.170, release commit `5fd0c7c`, tagged `v0.1.170`; the LXC 0.1.169 -> 0.1.170 (build `413657ffd929567a`).
- Images run 45724354622 (stage=images), promote run 45725343346, GitHub Release `v0.1.170`.
- Strict health 200, all services healthy, mantel-server built from `5fd0c7c`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 8 s, release commit on main 33 s, images run started 4 s, images built and pushed 329 s, the LXC updated and healthy 166 s, Linux suite passed 2 s, tagged 2 s, promoted (latest, ha-apps) 83 s, GitHub Release 2 s; 10.5 minutes in all.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master bedroom).

## HK Frontend 1.61.3 (2026-11-25)

- hk-frontend 1.61.3, commit `5ad800d`, tagged `hk-frontend/v1.61.3`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (47 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (67 s).
- Published to jazzphone/hk-frontend main as `b842a87`, untagged.
- The Wiki pushed (publish.py had committed changes to it).
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master bedroom).

## Mantel Link 0.1.16 (2026-11-25)

- mantel-link 0.1.16, commit `24b3970`, tagged `mantel-link/v0.1.16`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/mantel_link/mantel-link.js?v=0.1.16` (38 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (65 s).
- Published to jazzphone/mantel-link main as `55d70bb`, tagged `v0.1.16` and released on GitHub.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master bedroom).

## Mantel Link 0.1.17 (2026-11-25)

- mantel-link 0.1.17, commit `8973ca0`, tagged `mantel-link/v0.1.17`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/mantel_link/mantel-link.js?v=0.1.17`.
- Mantel on the LXC reconnected to Home Assistant (authenticated 01:27:49 UTC, Mantel Link and HK Frontend linked by 01:28:02) and answered strict health; the tool stopped at its revision check -- the house runs hotfix 0.1.170-main.21611adb7 (the Live TV switches this release pairs with), not the release commit 5fd0c7c -- so the tag, the publish and this record were finished by hand with the tool's own functions (tag_product, publish.py --release, record).
- Published to jazzphone/mantel-link main as `f2fd428`, tagged `v0.1.17` and released on GitHub.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master bedroom).

## Mantel Link 0.1.18 and hotfix 0.1.170-main.8e549b5a5 (2026-11-26)

- The owner: "Yes, release both, and any other sessions that have commited changes since the last hotfix!" The house ran
  hotfix 0.1.170-main.6ce2359fe; main since then: 217e0894 (HomeView apps, round 3: steady scrolling, a floating switch,
  one-column speakers, a timer as the sheet's, rooms as checked rows; also hk-menu.js room glyphs and the vacuum block),
  8d24a50a + 07a12d83 (Live TV in the Home app as a TV for each screen), 8e549b5a (Mantel Link 0.1.18's version). All ship.
- Before: `tools/ci.py full --release` on `07a12d83`: 98 passed, media-card-check-webkit failed "the Side Pane's volume
  sets every room of the group: [0.3,0.83]" (the flake recorded at 0.1.17), passed alone; a second whole run passed
  (10 passed, 89 unchanged).
- mantel-link 0.1.18, commit `8e549b5`, tagged `mantel-link/v0.1.18`, copied with rsync --inplace; diff -rq shows no
  difference. Home Assistant restarted; Mantel on the LXC reconnected and answered strict health; the tool stopped at its
  revision check (the house runs a hotfix, as at 0.1.17), and the rest was finished by hand with its own steps
  (tag_product, publish.py --release --no-tests). Published to jazzphone/mantel-link main as `474bd3c`, tagged `v0.1.18`
  and released on GitHub. With Mantel still on the switches, 0.1.18 mirrored the 8 switches and left their bridge alone.
- Hotfix `0.1.170-main.8e549b5a5` (packaging/lxc/mantel-hotfix.sh from 8e549b5a): healthy (strict health, Home Assistant
  connected), no error or warning in the stack's log, disk 45%. Home Assistant changed over by itself: the 8 switches
  and the "Mantel Live TV" bridge gone; `media_player.kitchen_homeview_live_tv` and
  `media_player.master_bathroom_homeview_live_tv` (inputs NBC, CBS, ABC, FOX), each in its own HomeKit entry ("Mantel
  Kitchen HomeView Live TV", "Mantel Master Bathroom HomeView Live TV"), loaded. HK Frontend's linked mode warns
  "ignored a linked entity Mantel Server described badly" for the two media players on each hello (it has no such
  platform; it mirrors nothing while Mantel Link holds the bridge). Not turned on (would play sound).
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master
  bedroom).

## Mantel Link 0.1.19 and hotfix 0.1.170-main.8bbd294bb (2026-11-26)

- The owner: "Yes, release both". The house ran hotfix 0.1.170-main.8e549b5a5; main since then is this session's
  only: 79af5924 (the record above), ded7f23d (Live TV's TVs: volume through the screen's music speaker, the Remote's
  arrows, Back and Select), 7996a0b8 (a square screen's Picture: Fill, Zoom, Fit, Stretch, with Blurred Edges),
  db8de672 (one Unreleased section in Mantel Link's changelog), 8bbd294b (Mantel Link 0.1.19's version). All ship.
- Before: `tools/ci.py full --release` on `7996a0b8`: 94 passed, 5 unchanged, 0 failed. Every picture's ffmpeg filter
  was probed on the house's go2rtc 1.9.9 first, as streams read from NBC's (720 x 720 each; about two thirds of a core
  while watched).
- mantel-link 0.1.19, commit `8bbd294`, tagged `mantel-link/v0.1.19`, copied with rsync --inplace; Home Assistant
  restarted; Mantel reconnected and stayed healthy; the tool stopped at its revision check (the house runs a hotfix),
  and the tag and public release were finished by hand with its own steps. Published to jazzphone/mantel-link main as
  `cc5c177`, tagged `v0.1.19` and released on GitHub.
- Hotfix `0.1.170-main.8bbd294bb` (from 8bbd294b): healthy (strict health, Home Assistant connected), no error or
  warning in the stack's log, disk 45%. Both TVs (Kitchen and Master Bathroom HomeView) now offer volume
  (VOLUME_STEP: each found its music speaker by name); both HomeKit entries loaded, none re-paired; no HomeKit warning
  in Home Assistant's log. Not played (sound): volume and the pictures are still to be seen on a HomeView.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master
  bedroom).

## Hotfix 0.1.170-main.1d8db7836 (2026-11-26)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.8bbd294bb (which already carried phase 36's round 3,
  217e0894); main since then: c8169c3a (the record above) and a62d26c8 (HomeView Lights and Climate in one frame: the
  glance on top, each lit room's lights as Home pills, the all-off rooms as a list; Climate matched; Power's levels as
  long sliders; a scrolled HomeView page keeps its place through a shorter redraw), merged as 1d8db783. All ship.
- Before: `tools/ci.py quick` 7/7 and `full --only hk-frontend-js` 2/2 on `1d8db783`; Lights, Climate and Power drawn
  on the house twin in WebKit and Chromium; a forced short draw while scrolled kept the page in place (without the hold
  it landed at the top, as in the owner's video).
- Hotfix `0.1.170-main.1d8db7836`: healthy (strict health, Home Assistant connected), no error in the log, disk 45%.
- The 4 Kiosk Satellite tablets: cache cleared (4) and the page reloaded (kitchen, living room, master bathroom, master
  bedroom). The HomeView itself reloads on its next visit; not yet seen on it.

## Hotfix 0.1.170-main.d348ab55f (2026-11-26)

- The owner: "feel free to hotfix the house when you are done". The house ran hotfix 0.1.170-main.1d8db7836; main since
  then: a2f8270e (the record above) and c224450e (the registry overlays keep their entries in place), merged as
  d348ab55. All ship.
- What it fixes: every open page read the registry again every 5 minutes and redrew every card. Protect's camera-list
  refresh (`REFRESH_S`, 300 s) put its detection sensors at the end of the entity list, and the direct cameras' 30 s
  tick then put `camera.mantel_*` at the end: the same entries in another order, a new digest, a `registry` frame to
  every page. The house's access log showed it: 139,692 bytes (gzipped) at 16:44:03, after the refresh; 139,694 at
  16:44:30, after the tick.
- Before: `tools/ci.py quick` 7/7 on `d348ab55` from a /private/tmp worktree (on the share, six slow tests and another
  session's untracked `docs/mockups/homegrid-touch/study.js` failed it).
- Hotfix `0.1.170-main.d348ab55f`: healthy (strict health 200; Home Assistant, Music Assistant, Mantel Link and HK
  Frontend connected), no error in the log, disk 45%.
- `refresh-kiosks` reported 4 Kiosk Satellite tablets reloaded, but their entities in Home Assistant had been
  unavailable since 14:59 UTC (before this hotfix), and no page connected in the first 13 minutes, so the fix was not
  yet seen on a page.

## Hotfix 0.1.170-main.cba750c95 (2026-11-26)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.d348ab55f (the registry flap fix); main since then:
  9f5ced8c (its record) and cba750c9 (the Cameras page: a summary row -- how many cameras, the latest detection --
  names and detection badges on the live tiles, the camera's own light and lock in its sheet). All ship.
- Before: `tools/ci.py quick` 7/7 (the push hook) and `full --only hk-frontend-js` 2/2; the Cameras page drawn on the
  house twin at 1280 x 800 and 390 x 844 in WebKit and Chromium, the badge and the sheet's keys with a device stood in
  for one (the twin's registry has none).
- Hotfix `0.1.170-main.cba750c95`: healthy (strict health, Home Assistant connected), no error in the log, disk 45%.
  The house's 14 cameras each have 4-5 detection sensors on their device (badges and the row's latest detection); none
  has a light or a lock on its device, so no sheet shows those keys yet. No wall tablets to reload (HomeViews now).

## Hotfix 0.1.170-main.a998685d9 (2026-11-26)

- The owner: "yes, hotfix it". The house ran hotfix 0.1.170-main.cba750c95; main since then: fdd42e02 (its record)
  and 408f516f (where the music comes from on every player: the sending speaker by its own name, "Music on Living Room
  HomeView"; an AirPlay session led by the speaker it comes from; the screensaver, Side Pane, widgets and Playing in the
  House; the app API's contexts carry `from` / `outside`). 04900665 (no rooms added to or moved from music that isn't
  Music Assistant's) was already on the house with d348ab55f. All ship.
- Before: `tools/ci.py quick` 7/7 from local disk; HK Frontend's music, saver, Side Pane, picker and CSS suites; the
  Music page drawn on the house twin at 1280 x 800 in WebKit from the live states.
- Hotfix `0.1.170-main.a998685d9`: healthy, no error in the log, disk 45%. Pairs with ma-airplay-groups 0.3.27 on the
  Music Assistant computer (not yet installed there).

## Hotfix 0.1.170-main.550a6556d (2026-11-26)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.a998685d9; main since then: 557ae0bf (its record) and
  550a6556 (a virtual pair's second player is its room's in Music Assistant's groups -- the settings page's false "isn't
  one of Music's speakers" for the Office and Master Bedroom right HomePods, and an announcement's hidden rooms; a 64-hex
  apple-device id, pyatv's fallback hash, is no AirPlay session, so two devices playing one song stay two). All ship.
- Before: `tools/ci.py quick` 7/7 from local disk (it first caught an announcement test's config without `partners`).
- Hotfix `0.1.170-main.550a6556d`: healthy, no error in the log, disk 45%; Music Assistant's three groups now list no
  problems on the settings page. Pairs with ma-airplay-groups 0.3.29 on the Music Assistant computer (not yet installed).

## Hotfix 0.1.170-main.1debdea38 (2026-11-26)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.550a6556d; main since then: fd61d6b3 (its record),
  90d28121 and 1debdea3 (a music request over Mantel Link answers within the link's time and is never cut off: the
  owner's Everywhere from a Home Assistant screen "errored, although it started playing" -- the link's 8 s wait_for had
  canceled a play still starting 18 speakers). All ship.
- Before: `tools/ci.py quick` 7/7 from local disk; the link's tests.
- Hotfix `0.1.170-main.1debdea38`: healthy, no error in the log, disk 45%.


## Hotfix 0.1.170-main.35fe10b51 (2026-11-27)

- The owner: "Yes, hotfix Mantel". The house ran hotfix 0.1.170-main.1debdea38; main since then: bb092247 (its record)
  and 35fe10b5 (from the multiroom audit: a music request the link answers "still going" carries a request id and its
  outcome arrives on the music feed, so a page shows "Starting..." / "Moving..." until it ends and a library pick moves
  only after it played; a linked music answer is the engine's own, not Home Assistant's {context, response}; two
  speakers sending one session id through their own apps fold no rooms). All ship.
- Before: `tools/ci.py quick` 7/7 and `full --only hk-frontend-js --only hk-frontend-py` from local disk.
- Hotfix `0.1.170-main.35fe10b51`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%.
  Pairs with ma-airplay-groups 0.3.34 (9ae0a6d) on the Music Assistant computer (not yet installed).

## Hotfix 0.1.170-main.fbdc6959a (2026-11-27)

- The owner: "Yes, hotfix Mantel". The house ran hotfix 0.1.170-main.35fe10b51; main since then: 8a2cc493 (its record)
  and fbdc6959 (Codex's validation of 35fe10b5: a library pick for several rooms is one request that claims them all
  from the start and brings in only those nobody asked for since; an AirPlay session id folds rooms only when one room
  of the house sends it). All ship. The optional `rooms` field reaches Home Assistant screens only with the next HK
  Frontend and Mantel Link releases, together; until then they send the two steps, which Mantel still takes.
- Before: `tools/ci.py quick` 7/7 and `full --only hk-frontend-js --only hk-frontend-py` 3/3 from local disk.
- Hotfix `0.1.170-main.fbdc6959a`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%.
  Pairs with ma-airplay-groups 0.3.35 (6895b53) on the Music Assistant computer (not yet installed).

## Hotfix 0.1.170-main.46bf9cf28 (2026-11-27)

- The owner: "Yes". The house ran hotfix 0.1.170-main.fbdc6959a; main since then: 6cf32c4c (its record) and 46bf9cf2
  (Codex's follow-up: AirPlay rooms are one session by the group each speaker advertises -- `airplay_group_id`, which
  ma-airplay-groups 0.3.36 publishes -- not by the item). All ship. Until 0.3.36 is on the Music Assistant computer no
  speaker has the attribute, so each AirPlay room is its own player with its own Play/Pause.
- Before: `tools/ci.py quick` 7/7 and `full --only hk-frontend-js --only hk-frontend-py` 3/3 from local disk.
- Hotfix `0.1.170-main.46bf9cf28`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%.

## Hotfix 0.1.170-main.266c206ac (2026-11-27)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.46bf9cf28; main since then: c9481812 (its record) and
  266c206a (Live TV looks keep the sound with the picture: `-fps_mode passthrough` on every re-encoded look). All ship.
  Measured on the house's go2rtc with a flash and beep test channel: every look (Fill, a HomeView's default) played the
  sound 0.9 s before the picture; after, +0.05 to +0.10 s, as Fit without the blur always was. Server only: no web
  change, no kiosk reload.
- Before: `tools/ci.py quick` 7/7 from local disk.
- Hotfix `0.1.170-main.266c206ac`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%.
  The owner, watching Live TV on a HomeView after it (Fill): "Lines up".

## Hotfix 0.1.170-main.4edd747c0 (2026-11-28)

- The owner: "please hotfix the house when you are done!". The house ran hotfix 0.1.170-main.266c206ac; main since
  then: ba6ad729 (its record) and 4edd747c (upright wall tablets: the Calendar page upright with its controls under the
  panels, the Calendar block's Full Width Tall size, the bottom band's clock and weather, the screensaver's pane as the
  band when upright). All ship. Web and the Home Grid catalog; landscape screens draw as before.
- Before: `tools/ci.py quick` 7/7 from local disk; `full --only hk-frontend-js` passed.
- Hotfix `0.1.170-main.4edd747c0`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%. No
  Kiosk Satellite tablet to reload. Not yet seen on the new upright tablet.

## Hotfix 0.1.170-main.54738b377 (2026-11-28)

- The owner asked for every Side Pane option checked on the upright tablet, and to hotfix when done. The house ran hotfix
  0.1.170-main.4edd747c0; main since then: fc26ac2a (its record), 91599b6e (in a band each Size its own width and form,
  Tiny a glance tile, whole rows and "N more", Full in columns), 6f10ae25 (even 20 px band margins, Where says Bottom of
  the Screen on an upright screen, Now Playing shows the last song or a drawn empty state), 8d9357ad (the band clock's
  128 px cap), 54738b37 (a bigger cover in the band). All ship. Web only; landscape panes draw as before.
- Before: `tools/ci.py quick` 7/7 and `full --only hk-frontend-js --only side-pane` 5/5 from local disk.
- Hotfix `0.1.170-main.54738b377`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%.

## Hotfix 0.1.170-main.50f140900 (2026-11-28)

- The owner: "When you are done, please push to github, and hotfix the house." The house ran hotfix
  0.1.170-main.54738b377; main since then: 7576dc62 and this session's work, all of which ships. Web, `hk_core` settings
  and one test file:
  - Side Pane on upright screens: the band at the bottom or the top (Where -> Place), Switch To on a section, a TV
    section, Now Playing as a player at every Size in a band, Browse/Speakers/Queue rising from the band over most of
    the screen, and taps in the screensaver's band (a camera, the weather, an event wake it and open their page).
  - Flat: Landscapes fade as a page swipes (the incoming page's own accent tints its photo), speaker pills keep a
    hairline over a full volume fill.
  - Upright pages and slides: the iPad's page layouts at 1,024-1,400 px upright (`data-hk-tall`), the Music page's
    player across the foot, Live TV two across, the music, timer, weather and energy slides laid out for upright.
- Before: `tools/ci.py full` 98/99 from local disk (types-py was over its ruff baseline since 35fe10b5; fixed in
  50f14090, then 1/1), quick 7/7 at the push.
- Hotfix `0.1.170-main.50f140900`: healthy, no error in the log, Mantel Link and HK Frontend reconnected, disk 45%. No
  Kiosk Satellite tablet to reload. DESIGN.md could not be read (/Volumes/config not mounted). Not yet seen on the
  upright tablet itself.

## Hotfix 0.1.170-main.f9c409840 (2026-11-29)

- The owner: "lets hotfix the house with all the changes that have been made!" and "There have been multiple sessions so
  we need to include everything." The house ran hotfix 0.1.170-main.50f140900; everything on main since then ships (35
  commits, every session's):
  - Upright screens, controls at the bottom (953eebaf): Back in the tab bar; the Music page's player with its search and
    Plays on inside it, the cover large or Up Next beside the controls by the queue, Compact as a choice
    (`look.music_player`), the last song when nothing plays (shared with the Side Pane); Energy's range bar and
    Security's taller keypad docked above the tab bar, with the cameras, doors and windows under Security's locks.
  - The Laundry page as a built-in page, its controls, notifications and the HomeView page (033842f6 .. 5dd119c4).
  - The family calendar: people by keyword, Week in columns, People and 4 Days, chores, meals and family blocks
    (138df599, 3381da8c, 5970203b, 66954cf0, f9c40984), and the upright kitchen tablet's calendar (9971cbf5, 50207853).
  - Home Grid up to 7 rows and Full Width Medium (318ac108, 6eb3f7fa); the Side Pane and TV section on DESIGN.md's
    values (ab2b588d, b446a9b5, 70cc5f73).
- Before: quick 7/7 and HK Frontend's suites all green on f9c40984 itself, from a /private/tmp worktree.
- Hotfix `0.1.170-main.f9c409840`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 46%. No Kiosk Satellite tablet to reload. The announcer's read-only airplay.json warning, as before. House
  settings v279 the same day: the cars' 16 door and window sensors hidden (undo: settings_restore 278). Not yet seen on
  the upright tablet itself.

## Hotfix 0.1.170-main.e8c1d370e (2026-11-29)

- The owner: "Yes, hotfix it", after asking that the clock be lined up first. The house ran hotfix
  0.1.170-main.f9c409840 (read on the LXC before building); main since then ships, two commits and that hotfix's record:
  - The Clock block's time and date share one left edge, by ink (they were each centered, so the time sat right of
    the date); the clock's Left and Right alignment place the time by its own ink in the face's px (2f582103).
  - Chores in Small and Tall, Wide's slimmer rows, and a person's own chore list to tick done (2f582103).
- Before: quick 7/7 on e8c1d370 (the pre-push run), HK Frontend's suites all green, the clock drawn at 10:08 in WebKit
  and Chromium on the house twin.
- Hotfix `0.1.170-main.e8c1d370e`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 46%. No Kiosk Satellite tablet to reload. The announcer's read-only airplay.json warning, as before.

## Hotfix 0.1.170-main.0cbe0e4db (2026-11-29)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.e8c1d370e (read on the LXC before building); main since
  then ships, two commits and that hotfix's record:
  - Chores: a week of them (today's, the next six days', last week's not done as Overdue), each with its day as its
    complete-by and done kept for that day; read again every 5 minutes; words match singular and plural; Show On Main
    Calendar (calendar.off_main) on each keyword's page and each meal and chore word's page; the event sheet's glyph keys
    in a light look (0588c6ec).
  - The upright tab bar centered on Home, where Back is not drawn (0cbe0e4d).
- Before: quick 7/7 on 0588c6ec and 0cbe0e4d (the pre-push runs), HK Frontend's JS and Python suites all green, the Chores
  block drawn at every size and the upright bar on Home and Pages on the house twin.
- Hotfix `0.1.170-main.0cbe0e4db`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 47%. Show On Main Calendar is off for no word until the owner turns it off in Settings -> Calendar.

## Hotfix 0.1.170-main.0e267045c (2026-11-29)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.0cbe0e4db (read on the LXC before building); main since
  then ships, seven commits and that hotfix's record, all from the upright kitchen tablet's list:
  - Music's upright player on any upright screen wider than a phone (the tablet's ~720 px drew a phone's page) (5b216bc4).
  - The person sheet's map caption, day bar and members' keys legible in a light look (8ff0696c).
  - The upright Calendar's New Event on the controls' row (0e524f4c).
  - Upright Security without the cameras, doors and windows hidden behind the docked keypad (d0c79329).
  - More and Rooms over the bar while Back shows at its left (3d69dea0).
  - No Header pages: the first row 20 px further from the top edge (43699b15).
  - Chores ticked off from a wall tablet: RBAC feature "chores" (0e267045). The house's own Wall Tablet override (view,
    control, control.sensitive, history on all) allows it; checked against that override.
- Before: quick 7/7 on each (the pre-push runs), HK Frontend's JS suites all green, each change drawn on the house twin
  at 720 x 1280 (and 1080 x 1920 where it moves).
- Hotfix `0.1.170-main.0e267045c`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 47%.

## Hotfix 0.1.170-main.afa366e29 (2026-12-01)

- The owner: "Yes hotfix it", and the Dishwasher on the generated dashboard as "the HomeKit Style Pill and tall Pill",
  in the Kitchen. The house ran hotfix 0.1.170-main.5a522dcbe (read on the LXC before building); main since then carries
  its record (822a7661) and ships phase 39, the Dishwasher (docs/phase39/DISHWASHER.md):
  - Its runs read from the circuit's watts, learned and held Done on the server; Laundry's Done latch shared (c51040f9).
  - The block, sheet, room tile, chip, Accessories -> Dishwasher, Notifications -> Dishwasher and its drawing (c5d58680).
  - A washer's, dryer's or dishwasher's room tile follows its accessory's Size: a Regular pill or Tall (c3d82d3e).
  - The history read at start asked again when Home Assistant couldn't answer yet (afa366e2).
- Before: quick 7/7 on afa366e2 (from a local-disk worktree); HK Frontend's jsc suites all green on c3d82d3e plus the
  dishwasher tests on afa366e2; the house's own screens drawn with `house_twin.py --dishwasher` (Chromium).
- Hotfix `0.1.170-main.afa366e29`: healthy in about 10 s, migration 0042_dishwasher applied, the dishwasher found
  (the circuit's watts through its energy sensor, the Kitchen from its leak sensor) and 10 runs learned from the
  recorder's history (usual 71 min, 4 heats, 0.66 kWh); no traceback in the log, disk 46%.

## Hotfix 0.1.170-main.5a522dcbe (2026-11-30)

- The owner: "please push all the commits that have been made since the last hotfix". The house ran hotfix
  0.1.170-main.ecdd990c8 (read on the LXC before building); main since then carries its record (35b53df2) and ships:
  - Timeline: a new entity's first state works out its own member only, not the whole catalog on every batch while Home
    Assistant starts (9d7f82c2; the stall the last hotfix met).
  - Music page: the Library buttons first, above Your Playlists and the shelves (612c8b4d).
  - Water: a room's other fixtures (Flowprint 0.2.16, on the house since 22:07 UTC) show and teach by their own name in
    Not Found Yet (5a522dcb).
- Before: quick 7/7 (the pre-push run on 5a522dcb); HK Frontend's jsc suites (hk-frontend-js) on the Water change.
- Hotfix `0.1.170-main.5a522dcbe`: healthy in about 30 s (healthz 200), 4,563 states at start, Mantel Link and HK
  Frontend linked, no traceback in the log, disk 46%.

## Hotfix 0.1.170-main.ecdd990c8 (2026-11-30)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.5adde1156 (read on the LXC before building); main since then
  carries its record (44be5335) and this, which ships:
  - App routes for the HomeView pages' last gaps: energy's This Week and This Month (/api/app/energy/period), Flowprint's
    fixtures (/api/app/water), Device Care's low batteries (/api/app/batteries), a camera's own light and lock (``keys`` in
    /api/app/cameras), and a fan's presets, a water heater's modes and away mode, an alarm's code in the app's attributes
    (ecdd990c).
- Before: quick 7/7 (the pre-push run); the routes' own tests (test_app_carplay_parts), against a fictional house only.
- The first start (20:50 UTC) met Home Assistant's own restart that minute (its fault log's time): 327 initial states, then
  the rest trickling in, the server at 100-180% CPU and not answering /healthz for four minutes. Rolled back to 5adde1156
  (healthy in 35 s, 4,559 states), then the same image again once Home Assistant was up: healthy in 35 s. The house's
  pages were down about five minutes. The stall on a start during Home Assistant's own start is older than this change.
- Hotfix `0.1.170-main.ecdd990c8`: healthy (healthz 200), 4,559 states at start, no traceback in the log, disk 46%; the new
  routes answer 401 without the app's credential. No Kiosk Satellite tablet to reload.

## Hotfix 0.1.170-main.5adde1156 (2026-11-29)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.790e14f05 (read on the LXC before building); main since then
  carries its record (b85ab5e1) and these, which ship:
  - The CarPlay app's routes on a HomeView: cameras and stills, TV remotes, calendar and to-dos, weather, timers, people,
    the Timeline, recent alerts and their mute, vacuums and Clean Areas; /api/app/command with no entity (44649ca7).
  - The timers route's HomePod timers as a list (78937ffe).
  - Laundry and vacuum history and the vacuum's water tank report (5adde115).
- Before: quick 7/7 on each of the three (the pre-push runs); the routes' own tests (test_app_carplay_routes,
  test_hk_core_tv_remote, test_hk_core_runs). Weather, the calendar and camera stills were tested against stand-ins only.
- Hotfix `0.1.170-main.5adde1156`: healthy (strict healthz 200), no traceback in the log, disk 47%; the 19 new app routes in the
  image; the Kitchen tablet's camera stills 200 through the reworked still route right after the start.

## Hotfix 0.1.170-main.790e14f05 (2026-11-29)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.3dca69113 (read on the LXC before building); main since then
  carries only its record (f8722f64) and this, which ships:
  - Calendar fits again after a swipe back (its week fitted again when it comes into view), and the TV keys' glyphs centered
    (790e14f0).
- Before: hk-frontend-js, quick 7/7 on 790e14f0 (the pre-push run); on the Kitchen tablet with this build: Calendar, away,
  Weather, a real swipe back, at 720, 800 and 900 px wide -- every day inside its panel; the TV keys 37 px, glyphs 0,0 off center.
- Hotfix `0.1.170-main.790e14f05`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log, disk 47%;
  web build 05e0d41b0aa75b2f, the one tried on the tablet.

## Hotfix 0.1.170-main.3dca69113 (2026-11-29)

- The owner: "Yes hotfix it with all the other changes too!" The house ran hotfix 0.1.170-main.1b39c6d17 (read on the
  LXC before building); main since then carries only these, and all ship:
  - Sleep Screen powers a Mantel for Android tablet's display itself when it has no Kiosk device in Home Assistant: the
    app's own `screen` and `brightness` commands, each audited as `device.app_command` (9e328d33).
  - The 720 x 1280 sweep: the Side Pane band whole on a tall tablet, round TV keys, Music's next row peeking, the
    Calendar at Scale 80/90 % (c6ecdfa1, another session's; the same change as 374deca0, merged in 3dca6911).
- Before: quick 7/7 on 3dca6911 from a local-disk worktree (the pre-push run), hk-frontend-js on 9e328d33.
- Hotfix `0.1.170-main.3dca69113`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 47%. The Kitchen Tablet's Sleep Screen read the app as its kiosk at once and sent the app `screen: false` on its
  first sleep (audit 43808).

## Hotfix 0.1.170-main.1b39c6d17 (2026-11-29)

- The owner: "Yes go ahead and hotfix". The house ran hotfix 0.1.170-main.7ec361c46 (read on the LXC before building); main
  since then carries only these, and all ship:
  - Menu: the Timeline can be placed -- Top of Menu, Categories, Not in Menu (480ed20b).
  - Upright: the Security keypad 60 px shorter, clear of the locks; Plays on's speakers open upward at the player's foot
    (1b39c6d1).
- Before: hk-frontend-js on each, quick 7/7 on both (the pre-push runs); both upright fixes checked in the twin at 720 x 1280.
- Hotfix `0.1.170-main.1b39c6d17`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log, disk 47%.

## Hotfix 0.1.170-main.7ec361c46 (2026-11-29)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.ec429361c (read on the LXC before building); main since then
  carries only its record (8693af97) and this, which ships:
  - Page swipe: nothing moves once a page lands (7ec361c4) -- Energy's range bar and Security's keypad no longer drop 94 px,
    Home waits at its landed size with its Side Pane band riding in beside it, Weather's forecast lines hold their room.
- Before: hk-frontend-js, quick 7/7 on 7ec361c4 (the pre-push run); every page swiped both ways on the Kitchen tablet with
  the build served to its page, 18 points each followed for 3.5 s: none moved.
- Hotfix `0.1.170-main.7ec361c46`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 47%; web build 1c1e904d7fc5f9bd, the one swept on the tablet.

## Hotfix 0.1.170-main.ec429361c (2026-11-29)

- The owner: "Yes, hotfix it". The house ran hotfix 0.1.170-main.02fdd3a01 (read on the LXC before building); main since then
  carries only these, and all ship:
  - The family calendar blocks reviewed: Meals under their day, Countdowns legible on narrow blocks, a person's chores
    without their name; Show On Main Calendar in the Side Pane, the screensaver's calendar and HomeView's (89f982ac).
  - Water: Not Found Yet in the review, each to Teach (0642639d, the Water session's; Flowprint 0.2.9 is on the house).
  - Page swipe: a No Header page no longer drops 31 px after it lands (c549d4cf), measured on the Kitchen tablet.
  - Calendar (upright week): fits the page again, each day's cards fit (a43957ff, ec429361), measured on the Kitchen tablet.
- Before: hk-frontend-js on each commit, quick 7/7 on f7e52940 and ec429361 (the pre-push runs); the swipe and the Calendar
  fit tried on the Kitchen tablet with the build served to its page.
- Hotfix `0.1.170-main.ec429361c`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 47%; web build 4df286a7f19f762e, the one tried on the tablet.

## Hotfix 0.1.170-main.02fdd3a01 (2026-11-29)

- The owner: "Yes, both" (Flowprint 0.2.7 and this hotfix). The house ran hotfix 0.1.170-main.87b0120e3 (read on the
  LXC before building); main since then carries only these, and all ship:
  - A recent use that was another fixture is moved from its fixture's sheet (a035ad14).
  - Running Now in the Water page's day card and its sheet, and Teach Flowprint on a fixture's sheet (02fdd3a0); both
    read Flowprint 0.2.7 (installed in Home Assistant just before, with a restart).
- Before: quick 7/7 and hk-frontend-js on the commits, quick 7/7 on 02fdd3a0 (the pre-push run).
- Hotfix `0.1.170-main.02fdd3a01`: healthy (both containers), Home Assistant, HK Frontend and Mantel Link connected,
  no traceback in the log, disk 47%. The Water page drawn from the house's live states (house_twin.py).

## Hotfix 0.1.170-main.87b0120e3 (2026-11-29)

- The owner: "yes hotfix the house and all the other commits since the last hotfix!" The house ran hotfix
  0.1.170-main.0e267045c (read on the LXC before building); everything on main since ships:
  - Remove Tablet signs its devices out and forgets their page health; Wall Tablets' "Signed In, Not on a Tablet" gets
    Sign Out All (3794ffff, d78ce602).
  - The Laundry session's hk-laundry.js onDevice() (its controls and settings read the laundry's own entities, not the
    whole registry on each redraw), swept into 3794ffff from the shared checkout; that session meant it to ship.
  - The Water page with Flowprint (phase 38, 7a6049a9, another session's): its day by kind, Where It Went, fixtures by
    room, leak checks, the fixture and review sheets; without Flowprint the page is as it was.
- Before: quick 7/7 on 87b0120e (the pre-push run, after two runs slowed past the 60 s test limit by the Mac's load).
- Hotfix `0.1.170-main.87b0120e3`: healthy (strict healthz 200, Home Assistant connected), no traceback in the log,
  disk 47%.

## Hotfix 0.1.170-main.0ace3ae6d and Mantel Link 0.1.20 (2026-12-01)

- The owner: "Yes, ship all three" (the hotfix, Mantel Link 0.1.20, HK Frontend 1.62.0), then "we probably should also
  do a new release of mantel". The house ran hotfix 0.1.170-main.afa366e29 (read on the LXC first); main since then:
  25f2679e (its record), 07d834f2 and 0ace3ae6 (the Dishwasher's and the Laundry's Done mirrored into Home Assistant
  through Mantel Link, Clear as `mantel.clear_done`). All ship.
- Before: quick 7/7 on 0ace3ae6 (from a local-disk worktree); Mantel Link's Home Assistant suite 90 passed.
- Hotfix `0.1.170-main.0ace3ae6d`: healthy (strict healthz 200, Home Assistant connected), no traceback or error in the
  log, disk 46%. Home Assistant had `sensor.hk_dishwasher` (off, the one dishwasher) and `sensor.laundry_done` at once,
  through Mantel Link 0.1.19.
- Before the components and the release: `tools/ci.py full --release` on 02d17932, 58 passed, 41 unchanged, 0 failed,
  after 3cc8c7cd put types-py back under its baseline (five hk_core files over it since the last whole run) and taught
  the Music page check the upright player (Plays on at the foot, 953eebaf).
- mantel-link 0.1.20, commit `f4c8660`, tagged `mantel-link/v0.1.20`, copied with rsync --inplace (diff clean);
  Home Assistant restarted; Mantel reconnected (strict health ok, connected again 321 s later). The tool stopped at its
  revision check (the house ran a hotfix, not v0.1.170), as for 0.1.19; the tag and the public release were finished
  by hand with its own functions: jazzphone/mantel-link main `004b441`, tagged `v0.1.20` and released on GitHub.
- After all three (Mantel 0.1.171, HK Frontend 1.62.0 below): Home Assistant serves `/hk/modules/hk-dishwasher.js`
  (with `clearCall`); `mantel.clear_done {kind: dishwasher, machine: dishwasher}` from Home Assistant reached Mantel and
  answered `{cleared: false, reason: not_done}` (nothing held). Not yet seen on a Home Assistant dashboard by eye.
- Mantel 0.1.171's first attempt stopped at `tools/ci.py versions` (the Mantel Link suite passed but took 73 s, over the
  60 s limit, under load), before anything was pushed; run again from origin/main, it went through.

## Mantel 0.1.171 (2026-12-01)

- Mantel 0.1.171, release commit `caf67b9`, tagged `v0.1.171`; the LXC 0.1.170 -> 0.1.171 (build `881a5323d1a1cd79`).
- Images run 46653223652 (stage=images), promote run 46654571561, GitHub Release `v0.1.171`.
- Strict health 200, all services healthy, mantel-server built from `caf67b9`, Home Assistant connected for 63 s; no "Traceback" or "ERROR" in Mantel's log.
- Linux suite passed.
- Times: preflight 11 s, release commit on main 78 s, images run started 5 s, images built and pushed 284 s, the LXC updated and healthy 180 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 101 s, GitHub Release 1 s; 11.1 minutes in all.
- No Kiosk Satellite tablet found: nothing reloaded.

## HK Frontend 1.62.0 (2026-12-01)

- hk-frontend 1.62.0, commit `a1e728a`, tagged `hk-frontend/v1.62.0`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (47 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (84 s).
- Published to jazzphone/hk-frontend main as `298beae`, tagged `v1.62.0` and released on GitHub.
- The Wiki pushed (publish.py had committed changes to it).
- No Kiosk Satellite tablet found: nothing reloaded.

## Hotfix 0.1.171-main.dd4812685 (2026-12-01)

- The owner: "Go ahead and hotfix the camera route to the house". `packaging/lxc/mantel-hotfix.sh dd48126` over the
  release 0.1.171 (`caf67b9`, read from `docker ps` first): `POST /api/app/camera/stream`, a camera live as HLS under
  its own key for Mantel for Apple TV (phase 40 B3). Main beyond the release carried only release records and HK
  Frontend's version note besides it.
- Healthy about 25 s after the recreate; no "Traceback" or "ERROR" in Mantel's log; disk 46%. The route's module is in
  the running image (and Mantel does not start with an undeclared route). Not yet played by an Apple TV: step 0.

## Hotfix 0.1.171-main.38fad96b2 (2026-12-01)

- The owner: "Yes, ship both" (this hotfix and a TestFlight build). `packaging/lxc/mantel-hotfix.sh 38fad96b` over
  `0.1.171-main.dd4812685` (read from `docker ps` first; main beyond it carried only that hotfix's record): the
  iPhone app's routes for the HomeView pages -- `/api/app/cameras` leaves out Mantel Link's own cameras (the Live TV
  channels and the Apple TV alerts camera), `/api/app/vacuums` follows Hidden Accessories (Status & Chips' vacuums),
  `/api/app/power`'s circuits carry their glyph and color.
- Healthy about 35 s after the recreate; no "Traceback" or "ERROR" in Mantel's log; disk 49%.

## Hotfix 0.1.171-main.4e7a86e89 (2026-12-01)

- The owner: "yes, push to main, and hotfix to the house". `packaging/lxc/mantel-hotfix.sh 4e7a86e8` over
  `0.1.171-main.38fad96b2` (read from `docker ps` first; main beyond it carried only that hotfix's record): the
  performance pass -- whole-house walks once a snapshot, the Side Pane keeping a drawing that would come out the same,
  the sky's textures and the icon tables under the build's id, and three holders of pages that had been left (a row's
  document listeners, the sky's re-aim timer, the art data's callbacks). `tools/ci.py full` passed on the commit.
  The measures are in [Performance baseline](Performance-baseline.md); none yet from a tablet.
- Healthy about 30 s after the recreate; Home Assistant, Music Assistant, HK Frontend and Mantel Link connected; no
  "Traceback" or "ERROR" in Mantel's log; disk 49%, build cache empty.

## Hotfix 0.1.171-main.a82f8174b (2026-12-02)

- The owner: "hotfix it to the house once it's pushed". `packaging/lxc/mantel-hotfix.sh a82f8174` over
  `0.1.171-main.4e7a86e89` (read from `docker ps` first; main beyond it carried only that hotfix's record): Show
  When's new condition, The Dishwasher Is Running (`dishwasher_running`: sensor.hk_dishwasher washing, filling,
  heating, drying or paused). `tools/ci.py quick` and HK Frontend's jsc suites passed on the commit.
- Healthy about 34 s after the recreate; no "Traceback" or "ERROR" in Mantel's log; disk 49%.
- Then, as the owner asked, Kitchen HomeView's House Status block got a sixth rule: while the dishwasher runs, a Swipe
  of the Dishwasher block and House Status (screen version 778; undo: restore 777). The house twin drew it mid-run.

## Hotfix 0.1.171-main.58b5e4943 (2026-12-02)

- The owner: "hotfix it to the house before 10pm". `packaging/lxc/mantel-hotfix.sh 58b5e494` over
  `0.1.171-main.a82f8174b` (read from `docker ps` first; 58b5e494 merges it): the performance follow-up -- a live camera
  streams only on the screen (the Cameras page beside Music played nine streams on the Kitchen tablet), the Side Pane
  keeps its drawing across its camera still's refresh, Flat keeps its last three treated pictures (no recolor at every
  swipe), the timer ring's sound made as each engine allows (the owner's choice), and the soak's leftovers let go
  (hk-glass's anchor listeners and picture chain, its freePic timers, the cards' list). `tools/ci.py full` passed on
  the commit. The measures are in [Performance baseline](Performance-baseline.md), "The follow-up".
- Healthy about 30 s after the recreate; Home Assistant, Music Assistant, HK Frontend and Mantel Link connected; no
  "Traceback" or "ERROR" in Mantel's log; disk 49%, build cache pruned.

## Hotfix 0.1.171-main.078281794 (2026-12-02)

- The owner, asked whether to put it on the house tonight: "Yes, hotfix it". `packaging/lxc/mantel-hotfix.sh 07828179`
  over `0.1.171-main.58b5e4943` (read from `docker ps` first; main beyond it carried only this session's commits): a
  live camera's video wears a see-through poster until its first frame (the owner saw Android's gray play button on the
  Kitchen tablet's Cameras page while the tiles' streams connected again, since 58b5e494 waits for the screen), and the
  Side Pane keeps a group's members through a moment with no answer from the music (402f3e5e). `tools/ci.py quick`
  (the push's), HK Frontend's jsc suites, and the media card and Side Pane checks passed on the commits.
- Healthy about 33 s after the recreate; Home Assistant, Music Assistant, HK Frontend and Mantel Link connected; no
  "Traceback" or "ERROR" in Mantel's log; disk 49%, build cache pruned.

## Hotfix 0.1.171-main.9c8dbae04 (2026-12-02)

- The owner: "If no other sessions are going when you are done...please hot fix the house."
  `packaging/lxc/mantel-hotfix.sh 9c8dbae0` over `0.1.171-main.078281794` (read from `docker ps` first; 9c8dbae0 is
  that pin with only acdb0abf on it, merged to main in 726c5f8a), run after the Kitchen tablet's soak had ended: a
  Swipe block or paged block turns its page from a sideways drag on a list that scrolls up and down (House Status's
  rows, the Music block's covers), not only from its edges. `pagerControl` no longer counts `touch-action: pan-y` as a
  slider on an element that scrolls itself; sliders, the thermostat's dial and Now Playing's volume row keep their
  drags. `tools/ci.py quick`, HK Frontend's jsc suites (test_pager.js's new case fails on the old code) and the pager,
  page swipe and swipe motion checks passed.
- Healthy about 37 s after the recreate; no "Traceback" or "ERROR" in Mantel's log; the served hk-layout-pager.js is the
  fixed one; disk 49%, build cache pruned.

## Hotfix 0.1.171-main.11ae1d044 (2026-12-02)

- The owner, asked what on main was not on the house: "Yes please do!" `packaging/lxc/mantel-hotfix.sh 11ae1d04` over
  `0.1.171-main.9c8dbae04` (read from `docker ps` first; that build is on main): a page's first visit after a load is
  drawn from the states it read before, not the whole house (b06588f0, `web/shim/page-reads.js`); the Side Pane's Up
  Next keeps where it was scrolled and is not drawn again under a finger (7af1ea1d); the screensaver puts a forecast
  entered late under a music slide already up (8992182a). Full runs passed on each before it reached main.
- Healthy within a minute; Home Assistant (Mantel Link) and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%.

## Hotfix 0.1.171-main.6828c6c74 (2026-12-02)

- The owner: "we should schedule a tablet restart at 12am every night." The scheduled restart pressed only Home
  Assistant buttons, and the Kitchen tablet (Mantel for Android, no ESPHome device in Home Assistant) has none, so it
  would have restarted nothing. 6828c6c7: a Mantel for Android tablet whose page is connected, with no planned tablet
  in its room, gets its app's `clear_cache`, then its `restart` (a new WebView in place), each audited
  `device.app_command`. `packaging/lxc/mantel-hotfix.sh 6828c6c7` over `0.1.171-main.11ae1d044`; `tools/ci.py quick`
  passed.
- House settings v301: `tablets.restart` on, `tablets.restart_times` ["00:00"] (undo: settings_restore house settings
  v300); v302: the All Tablets alerts (offline, not charging, not back after a restart) off, as they were never on (undo:
  v301). The schedule then still ran only with Mantel's tablets piece on, which Mantel's Features page has no row for.
- Healthy in about 30 s; Home Assistant (Mantel Link) and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%.

## Hotfix 0.1.171-main.a7e665f5c (2026-12-02)

- The owner: "There is no option to turn on Wall Tablets in features." a7e665f5: the scheduled restart and its
  Service grants follow Wall Tablets' Scheduled Restart (`tablets.restart` and its times) alone, not the tablets piece
  (off on this house, and on any Mantel that didn't import it from Home Assistant). The alerts still need the piece.
  `packaging/lxc/mantel-hotfix.sh a7e665f5` over `0.1.171-main.6828c6c74`; `tools/ci.py quick` passed.
- Healthy within a minute; Home Assistant (Mantel Link) and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%.
  The first scheduled run is 00:00 on 2026-12-03.

## Hotfix 0.1.171-main.79daf711d and Mantel Link 0.1.21 (2026-12-02)

- The owner: "Please fix all 3! Mantel settings should show the api key for easy integration into HA." Over
  `0.1.171-main.a7e665f5c` (read from `docker ps` first): Wall Tablets' Alerts and Restart All follow their own switches,
  not the tablets piece Mantel's Features page has no row for (71a11418); a Mantel for Android tablet's Advanced page
  shows In Home Assistant, its ESPHome address, port and encryption key with Copy the Key (d30e6099, b637b642); Mantel
  Link offers Home Assistant's Delete on a device Mantel no longer lists (342861cb). `tools/ci.py full --release` passed
  on 79daf711 (11 run, 88 unchanged; the first run's one failure was ruff's count in tests/test_feature_ports.py).
- Hotfix healthy within a minute; Home Assistant (Mantel Link) and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%.
- mantel-link 0.1.21, commit `b4dff36`, copied with rsync --inplace; Home Assistant restarted (11:57:48 UTC) and Mantel
  Link reconnected to Mantel at 11:58:39. `release_house.py` stopped at its revision check (the house runs a hotfix,
  not v0.1.171), as for 0.1.19 and 0.1.20; the tag `mantel-link/v0.1.21` and the public release were finished by hand
  with its own functions: jazzphone/mantel-link main `acf4eeb`, tagged `v0.1.21` and released on GitHub.
- Mantel for Android 0.1.20 (the key in its status) through 0.1.24 (one code: a refused update kept and installed with
  the screen on) published to the house's `latest.json`; the Kitchen Tablet runs 0.1.24. Its Android (Apolosign) refuses
  every non-vendor install while dreaming (doze, whenever the screen is off): dreams and doze turned off on it, 30 unused
  packages removed for its user, then restarted at the owner's ask (back and drawn in 6.0 s).

## Hotfix 0.1.171-main.66597fbd2, and go2rtc UDP-only by hand (2026-12-02)

- The owner: "fix the camera decoder crash ... the camera page needs to show all the cameras live at once." Over
  `0.1.171-main.79daf711d` (read from `docker ps` first): 66597fbd, live camera streams on Android start and close in
  turn (a start's turn ends when its video plays, then 0.3 s). Reproduced first on the Kitchen Tablet: its decoder
  service (Rockchip codec2) crashed destroying a decoder while another was half made, within 23 fast passes on and off
  the Cameras page; a stream closed mid-draw also lost the app its GPU under Vulkan ("Non owned context lost").
- The Kitchen Tablet draws with OpenGL now (its Mantel settings v33, `app_options.renderer: opengl`; undo v32), through
  Mantel for Android 0.1.25, which restarts itself after a renderer switch (a device owner can't be force-stopped).
- On the house's build: 60 fast passes, no crash of the app or the decoder service; all nine cameras play in 8.5 s on a
  first visit, 4.2 s on a warm one (5.3 s before).
- go2rtc 1.9.9 crashed twice under the same passes (`fatal error: concurrent map writes`, pion `TCPMuxDefault`), Docker
  restarting it each time. Its WebRTC listener is UDP only now: `/opt/mantel/packaging/compose/go2rtc/go2rtc.yaml`
  changed BY HAND on the LXC (the hotfix script uses the release checkout's compose files), the same change as main's
  (its commit below); the original kept at `/root/go2rtc.yaml.before-udp`. **Before the next `update`:** put that
  file back (`git -C /opt/mantel checkout packaging/compose/go2rtc/go2rtc.yaml`), as the release carries the change.
  No restart and no fatal error in the 60 passes after it.
- Hotfix healthy within a minute; Home Assistant (Mantel Link) and HK Frontend linked; no "Traceback" or "ERROR".

## Hotfix 0.1.171-main.d2c15f8e1 (2026-12-02)

- The owner: "Falling snow and christmas effects would be nice to have this time of year" (off for their cost). Over
  `0.1.171-main.66597fbd2` (read from `docker ps` first): d2c15f8e, Flat's seasonal snow (and leaves, petals) paused and
  stepped by a timer 20 times a second instead of drawn every frame. On the Kitchen Tablet (OpenGL, at rest on Home,
  kernel CPU counters, the screen held on): no snow 0.85 cores; snow as it was 54 frames a second, 1.26 cores; stepped
  21 frames a second, 0.98 cores (two runs each).
- Healthy within a minute; Home Assistant (Mantel Link) and HK Frontend linked; no "Traceback" or "ERROR"; go2rtc still
  UDP-only (by hand) and up since its change. The tablet back to its own files, DevTools off.

## Hotfix 0.1.171-main.108a0b94f (2026-12-03)

- The owner: "You can hotfix" (the night survey's fixes). Over `0.1.171-main.d2c15f8e1` (read from `docker ps` first;
  nothing else on main since): 5a973693 person portraits kept an hour when asked by their version, the Calendar page
  writes its body only when it changed; 05591df8 four overlays check the house settings' version before reading the
  document; 74df3118 the sky's seasonal and front art asked for under the build's id; 6e227e05 Mantel reconnects to
  Home Assistant as soon as HA's own integration reaches it. `tools/ci.py full` 99/99 on 108a0b94.
- The LXC had rebooted at 03:01 by itself (not the hotfix); the night watch log ends there.
- Healthy within a minute, Home Assistant connected 2 s after start; Mantel Link and HK Frontend linked; no
  "Traceback" or "ERROR"; disk 48%; go2rtc still UDP-only (by hand). No Kiosk Satellite to reload; the Kitchen Tablet
  takes the web changes at its next page load (its 00:00 restart at the latest). One Sleep Screen "has not confirmed
  HK's black" warning 25 s after start, the page reconnecting.

## Hotfix 0.1.171-main.5951909de (2026-12-04)

- The owner: "Yes that would be great!" (the evening's two tablet speedups). Over `0.1.171-main.108a0b94f` (read from
  `docker ps` first; nothing else on main since): 72f42ee2 dates and times written with kept formatters (hkLocale keeps
  its tag and one `Intl.DateTimeFormat` per options); ef87d41e Flat's tinted landscape recolored from the picture's
  kept brightness. `tools/ci.py full` passed on 5951909d but now-playing-page-check-webkit's corner ink (1-2 px), which
  passed alone.
- Healthy within a minute; no "Traceback" or "ERROR"; go2rtc still UDP-only (by hand).
- The Kitchen Tablet did not reload by itself; reloaded over DevTools onto build 4945526c. Seen there: before that
  reload its page, loaded at 00:00 with the screen dark, said `hidden`, and a reload stayed in `loading` (its HTML
  received, not parsed) until the screen woke. A reload with the screen dark today stayed `visible`, so how it got
  there is not known yet.

## Hotfix 0.1.171-main.205e308a7 (2026-12-04)

- The owner: "Yes please" (the swipe landing fixes, with Mantel for Android 0.1.27). Over `0.1.171-main.5951909de` (read
  from `docker ps` first; nothing else on main since): b7ad8e35 the tab bar's highlight slide starts from a style, not a
  layout, and marks the landing on its pill; a new radar map is sized by its ResizeObserver. `tools/ci.py full` 93/93
  on b7ad8e35.
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand). The Kitchen Tablet reloaded over DevTools onto build ef92d468.
- Mantel for Android 0.1.27 (1055, the touch boost: fixed performance mode while somebody is at the screen, on tablets
  whose own adb is paired) published to the house's latest.json; the Kitchen Tablet already ran it.

## Hotfix 0.1.171-main.278240490 (2026-12-04)

- The owner: "Yes, hot fix the house please" (the rest of the swipe's landing). Over `0.1.171-main.205e308a7` (read
  from `docker ps` first; nothing else on main since): a3a8fb6d the Side Pane's band height off `<html>`
  (`hkSidePane.published()`); dd71624a a page two away from the one shown stays in the document, parked and unfed;
  bedd0e4b the tab bar no longer builds itself again at every page swipe (its key named the page). On the Kitchen
  Tablet, long frames a swipe from ~200 ms to 12-36, most swipes none. `tools/ci.py full` 99/99 on 1ae57c1c; the
  swipe check's wait fixed after (27824049).
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand). The Kitchen Tablet reloaded over DevTools onto build 18c59483.

## Hotfix 0.1.171-main.9f097de1e (2026-12-05)

- The owner: "Yes hotfix the house" (taps, sheets and Back). Over `0.1.171-main.278240490` (read from `docker ps`
  first; nothing else on main since): 1f9f0b6f a state come or gone is a change only for the cards that read it;
  86be38d1 a card made with its states draws once, Flat's tokens in one `cssText` once placed, the look kept a task;
  14515477 nothing measured mid-build (tab bar, Home Grid put back, Weather hero, Home sheet column); 9cc41d66 the
  registry before the states (People sheet, vacuum, TV remotes); fcccf685 hk-stats' zone offsets kept a quarter hour;
  9f097de1 an overlay toned at once. On the Kitchen Tablet, twelve taps' long frames 8,955 -> 7,935 ms, Back after them
  3,190 -> 2,639. `tools/ci.py full` 98/99 on 54894561 (side-pane-check, fixed in 9f097de1, then 3/3).
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand). The Kitchen Tablet reloaded over DevTools onto build 3ee90730.

## Hotfix 0.1.171-main.aeeaebac1 (2026-12-05)

- The owner: "when you are done, hotfix the house" (the Home sheet). Over `0.1.171-main.9f097de1e` (read from
  `docker ps` first; nothing else on main since): 0fd23ef4 the Home sheet makes only the sections near the screen and is
  as tall as the screen less its side margin; aeeaebac held upright it leaves 120 px above and below to tap out of it
  (1,360 px on the Kitchen Tablet). On the Kitchen Tablet an opening's long frames ~1,050 -> ~610 ms, its longest
  ~250 -> ~155. home-sheet-check (both engines, five sizes, a tap above it closes it), the HK Frontend suites and
  `tools/ci.py quick` passed; `full` last on 54894561 (98/99, the side-pane check fixed in 9f097de1).
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand). The Kitchen Tablet reloaded over DevTools onto build 5e4fc355.

## Hotfix 0.1.171-main.637a14fb8 and Mantel for Android 0.1.28 (2026-12-05)

- The owner: "Yes that would be great!" (publish the app and hotfix the page side). Over `0.1.171-main.aeeaebac1` (read
  from `docker ps` first; nothing else on main since): 637a14fb the page asks Mantel for Android to hold the processor
  at full speed when someone is about to be at the screen -- HK's black lifting, the screensaver ending, a pop-up
  opening, a notification coming up (`mantelNative.boost`). `tools/ci.py quick` and tests/test_native_boost.py passed.
- Mantel for Android 0.1.28 (1056; mantel-android 8aa4fb1 on rotation-holds): the touch boost also comes on with the
  display (a walk-in), its curtain lifting and the page's word, and holds 15 s after the last instead of 3. Published to
  the house's latest.json; the Kitchen Tablet had it by adb. On the Kitchen Tablet: the display on -> the big cores'
  floor 2.2 GHz within 2 s, back to 408 MHz 19 s later untouched; a notification on the house's build -> "ready: page",
  2.2 GHz. The app's GraphicsTest restart case fails on 0.1.27's commit too (not this change).
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand). The Kitchen Tablet reloaded over DevTools onto build ce454a3f.

## Hotfix 0.1.171-main.f318879c3 (2026-12-05)

- The owner: "Yeah that would be great!" (the round after taps and sheets). Over `0.1.171-main.637a14fb8` (read from
  `docker ps` first; nothing else on main since): cfdf19aa a narrowed page's next set of states comes as only what
  changed (`delta`: the server's view.select_delta, the page's applyDelta); a687cd62 Back to Home measures less (the
  Big Clock once, the Side Pane's size kept); eab6da20 a page made ready beside another stays made; c55b97e4 a tile from
  one template; 812f4a8a a kept search is no card's whole-house look. `tools/ci.py full` 98/99 on 812f4a8a, the
  side-pane check fixed before the commit and then 3/3; quick on f318879c.
- Measured on the house, the Kitchen Tablet: sixteen page changes (Climate, Lights, Weather, Energy and Back, twice)
  brought 84 KB of snapshots against 4,301 KB with the page's code before (served over DevTools, same server), the page's
  time on them 184 ms against 289.
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand). The Kitchen Tablet reloaded over DevTools onto build b3962895.

## Hotfix 0.1.171-main.3761dd4cf (2026-12-09, evening)

- The owner: "yes, hotfix it, then clear cache and restart the kitchen tablet." Over `0.1.171-main.897b7c5e6` (read from
  `docker ps` first; on main since, only its record and 3761dd4c): Follow the Screensaver after a music slide -- the
  owner saw no background when the screensaver had opened on the music slide (it never listed its photos, so after a
  page load there was nothing to follow). It lists them when it opens on music too, and ends on one of the album's when
  it showed none. Checked in Chromium and WebKit on the gallery house with music playing; `tools/ci.py full` 50 passed +
  49 unchanged on 3761dd4c.
- Healthy within a minute; no "Traceback" or "ERROR"; disk 49%; go2rtc still UDP-only (by hand). The Kitchen tablet's
  caches cleared (`pm trim-caches`, the sign-in kept) and the tablet restarted.

## Hotfix 0.1.171-main.897b7c5e6 (2026-12-09)

- The owner: "Yes, hotfix it". Over `0.1.171-main.b28d50204` (read from `docker ps` first; on main since, only its record,
  0e1939c8 and 897b7c5e): a Photo background from a Mantel album (Choose from Mantel Photos: an album, then a photo,
  stored as /api/photos/<id>/screen) or Follow the Screensaver ("saver": the photo the screensaver was showing when the
  screen woke, drawn under its fade); HK Frontend keeps upload only (the host's hkShell.photoUrl). Checked in Chromium and
  WebKit at 1280 x 800, 820 x 1180 and 390 x 844 on the gallery house with a seeded album. `tools/ci.py full` 93 passed +
  5 unchanged on 0e1939c8, the main suite's two rule checks fixed in 897b7c5e; the pre-push quick 7/7.
- Healthy within a minute; no "Traceback" or "ERROR"; disk 49%; go2rtc still UDP-only (by hand). The Kitchen tablet's
  caches cleared (`pm trim-caches`, the sign-in kept) and the tablet restarted, at the owner's word.

## Hotfix 0.1.171-main.b28d50204 (2026-12-09)

- The owner: "Yes, hotfix it". Over `0.1.171-main.c31832f79` (read from `docker ps` first; on main since, only its
  record and b28d5020): the sky's one clock (`hk-sky-api.js`) -- in Chromium every animation in a sky held at
  playbackRate 0 and stepped when its keyframes say it has moved about a pixel, on one shared beat. Sky Lab in Chromium,
  frames a second: a cloudy day, a clear night, fog 70 -> 10, overcast 72 -> 5, snow, fall, the holidays 70 -> 16-20;
  rain and a flock in sight as before; a screensaver scene ~5. WebKit unchanged. `tools/ci.py full` 98/99 on b28d5020
  (side-pane-check-1180x820's cross-fade once under load, then passed alone); the pre-push quick 7/7.
- Healthy within a minute; no "Traceback" or "ERROR"; disk 49%; go2rtc still UDP-only (by hand). mantel-announce healthy.
  The Kitchen tablet (paired again on 2026-12-09) reloaded over DevTools, with no taps: `hkSky.clock()` on, keeping time
  for its page's sky and a screensaver scene. Not yet measured on the tablet: its pages show no moving sky (Flat,
  weather and decorations off), so only its screensaver's forecast and holiday slides gain.

## Hotfix 0.1.171-main.c31832f79 (2026-12-05, night)

- The owner: "Yes, go ahead and hot fix the house". Over `0.1.171-main.e2485f528` (read from `docker ps` first; on main
  since, only c31832f7 and three docs commits): at rest each part works again only when what it read has changed --
  hkShell.watched, House Status's sections, the Side Pane's tick, the kit's in-place drawing, the Pages screen's size
  from its observer, the sky's picture color kept. The Kitchen tablet at rest, two minutes, alternated: script 4,890 /
  4,906 -> 3,365 / 3,338 ms (-31 %). `tools/ci.py full` 94 passed + 5 unchanged on the tree (the pre-push quick on
  c31832f7).
- Healthy within a minute; Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%; go2rtc still
  UDP-only (by hand). mantel-announce healthy (it logs a read-only /data warning every 39 s, as it did before: its mount
  is read-only).
- The Kitchen tablet's adb pairing had dropped (TLS CERTIFICATE_UNKNOWN), so no reload over DevTools: the scheduled
  restart was set to 19:01 as well (house settings v303), fired (cache cleared, the app restarted: first screen 3.0 s,
  then 2.2 s, the new build's files), and set back to 00:00 (v304). Its page came back on its last address, a test's
  `?hk_saver=off`: no HK screensaver or black there until the next navigation. Left on the tablet until it is paired again:
  the app's own files off (pages from the server) and DevTools on.

## Hotfix 0.1.171-main.e2485f528 (2026-12-05)

- The owner: "Let's do all of it" and "You can reinstall and hotfix the house if it needs it." Over
  `0.1.171-main.f318879c3` (read from `docker ps` first; nothing else on main since): 793dc4b5/312529ba the Home sheet
  kept from one load to the next (its first opening after a load 1,338 KB and 1,787 ms of long frames -> 27 KB and 904);
  7fcf1ce1 shared base and Flat sheets; bb052d01 icons and plates from a template; 64e1b717 Flat's read-back kept by
  address; 9edd645b zone offsets a day at a time; ef3cf1f9 kept neighbors fed one a task; e9e38887 no ownKeys trap on the
  states (the day's gate had cost a warm start ~45 % in Chromium, perf_matrix); d9ed977b the chips' walks once a
  snapshot. The day against the morning's tree: a start -44 % warm / -29 % cold in Chromium at 4x CPU, taps -6 to -16 %,
  swipes and WebKit level. `tools/ci.py full` 99/99 on e2485f52 (main suite 166 s).
- Healthy within a minute (strict health 200); Mantel Link and HK Frontend linked; no "Traceback" or "ERROR"; disk 48%;
  go2rtc still UDP-only (by hand; the next release with --save-and-revert-hand-changes). The Kitchen Tablet reloaded over
  DevTools onto build beaf9304; its reloads' long frames 3,045 -> 2,986 ms (noise). An hour's memory soak follows.

## Hotfixes 0.1.171-main.89dc79c24 through 0.1.171-main.366dde348 (2026-12-10)

- The owner: "make those smaller cuts if they are feasible, and then hotfix the house", then "make it as close to 0 as
  you can without breaking functionality", then "keep going, hotfix again when it's done". Over
  `0.1.171-main.3761dd4cf` (read from `docker ps` before each one; each one built on the last): Live TV played over
  AirPlay on the Master Bathroom HomeView stopped whenever Home Assistant's registries changed (a helper made, an
  integration reloaded: the owner reproduced it by reloading one). Each change froze Mantel's event loop for about
  1.9 s (py-spy on the house); the HomeView's playlist request gave up in it and its player stopped. The media proxy
  logged the request the HomeView gave up on as "go2rtc did not answer", which it was not.
- Five rounds, each on main and hotfixed in turn: `89dc79c24` (one house walk per notifications pass, entity views per
  load, one visibility pass per gate, one page resolve per burst, a request given up on logged as 499), `610711902`
  (each kind worked out once per pass, each side's grants listed once), `daac13778` (state views kept, Protect's
  devices indexed, only the Timeline's members named), `b44c13c00` (entity views kept across loads, a 2 ms breath
  before a registry change's reload), `366dde348` (Protect reads the registry once per recompute).
- Measured on the house with `/healthz` asked every 20 ms through a helper made and deleted: the worst reply went
  1.9 s -> 0.46 -> 0.30 -> 0.28 -> 0.12 s -> 0.10-0.14 s (after a warm-up run, which fills the kept views). Busy
  main-thread time through two changes went 4.2 s -> 1.1 s. What is left is the JSON decode of Home Assistant's
  registry answer (~50 ms, the C decoder holds the GIL) and Home Assistant's hook chain.
- `tools/ci.py quick` or `full --only main-suite --only hk-frontend-py` passed on each. Healthy within a minute each
  time; no "Traceback" or "ERROR"; disk 49%; go2rtc still UDP-only (by hand).

## Mantel 0.1.172 (2026-12-10)

- Mantel 0.1.172, release commit `354acb6`, tagged `v0.1.172`; the LXC 0.1.171 -> 0.1.172 (build `81ef0c5f23382f6f`).
- Images run 48568958401 (stage=images), promote run 48570488073, GitHub Release `v0.1.172`.
- Strict health 200, all services healthy, mantel-server built from `354acb6`, Home Assistant connected for 62 s; no "Traceback" or "ERROR" in Mantel's log.
- Hand changes on the LXC saved and reverted first: packaging/compose/go2rtc/go2rtc.yaml.
- Linux suite passed.
- Times: preflight 8 s, release commit on main 33 s, images run started 5 s, images built and pushed 282 s, the LXC updated and healthy 159 s, Linux suite passed 3 s, tagged 2 s, promoted (latest, ha-apps) 100 s, GitHub Release 1 s; 9.9 minutes in all.
- No Kiosk Satellite tablet found: nothing reloaded.

## HK Frontend 1.63.0 (2026-12-10)

- hk-frontend 1.63.0, commit `e29f6f0`, tagged `hk-frontend/v1.63.0`, copied with rsync --inplace; diff -rq shows no difference (checked again against a fresh build after the outage below).
- Home Assistant restarted at 14:45 UTC and serves `/hk/panels/hk-settings.js`.
- Stopped after the restart: about a minute later the Proxmox host's guests (the LXC, Home Assistant, Music Assistant, the proxy) all went down at once, twice, and Home Assistant's add-ons did not start again until the owner started them. The release's Mantel check could not reach the LXC, so the tag and the publish were done by hand with the tool's own functions (release_component has no --retry).
- Mantel 0.1.172 on the LXC came through healthy; HK Frontend and Mantel Link linked to it again at 15:21 UTC.
- Published to jazzphone/hk-frontend main as `05872ab`, untagged. The Wiki had no changes.

## Hotfixes 0.1.172-main.29550bdbc through 0.1.172-main.5bfc4d41a (2026-12-10 to 2026-12-11)

- Pages drawn by the app (phase 41), the page's side, one hotfix each as it was found on the Kitchen tablet:
  `29550bdbc` (a finger after a landing), `c76141e2a` (a sky write that changes nothing), `1affa3e99` (a block the
  drawing lacks), `9dedc1529` (a card in a long animation), `1c13b1e55` (the screensaver's Side Pane), `de2fd076b`
  (a scaled text's optical size), `25fca14c9` (a drawing without its page), `2ec9ff80c` (a picture or a card filled
  after the drawing), `b9598b2dc` (a canvas painted by script), `5bfc4d41a` (a navigation the swipe does not land;
  includes `9e488e9b`, a drawing without its page made again). `docs/phase41/PLAN.md` has each.
- Each read the pin first (`docker ps`), went on with `/root/mantel-hotfix.sh <sha>`, healthy within a minute.
  `app_sky_check` (three sizes) and `tests/test_appdraw.py` passed on each; `quick` on each push.
- Mantel for Android 0.1.34 (1069) published to the house (`latest.json`), so every Mantel for Android tablet is
  offered it; on the Kitchen tablet by adb.

## Hotfixes 0.1.172-main.f5253f242 through 0.1.172-main.ef4f9428b (2026-12-11)

- Pages drawn by the app, from the Kitchen tablet lit in daylight: `f5253f242` (another site's picture, a card moving
  by script, a fade in a card), `80e6a629a` (a card read again alone -- none had been -- and the tab icons' inherited
  color), `67623185f` (a card's endless loop leaves the page at rest), `0764a8716` (what is under a pixel), `bcb0f8ce1`
  (a notification's banner shows the page).
- Fast swipes on the Kitchen tablet (the owner: a page swiped to with nothing on it, a swipe stopped half-way):
  `2e563249c` (the page says when it is there and painted), `56fa04c18` (the page beside drawn where it lands: every
  app swipe had stopped 138 px short), `1487e21a2` (a kept block with its pictures; the Side Pane's slide waited for),
  `ef4f9428b` (each line of text on the page's baseline). `docs/phase41/PLAN.md` has each.
- Mantel for Android 0.1.35 published to the house as 1074 (one above a 1073 test build on the Kitchen tablet; the
  commit count gives 1072, so the next publish needs `--code` above 1074 till the count passes it); on the Kitchen by
  adb.
- Each read the pin first, went on with `/root/mantel-hotfix.sh <sha>`, healthy within a minute; the Kitchen page
  reloaded after each. `app_sky_check` (three sizes) and `hk-frontend-js` passed on each, `quick` on each push.

## Hotfix 0.1.172-main.c8c4ff245 (2026-12-11): pages drawn by the app removed

- The owner, after fast swipes on the Kitchen tablet with every fix above: still hitching, and text and elements
  changing as a swipe went from the page to the app's drawing and back ("Remove it"). `c8c4ff24` takes phase 41 out:
  every file it touched back to how it was before `5084aebc`; `docs/phase41/PLAN.md` says why. Pages Drawn by the App
  had been switched off on the Kitchen tablet first, and its Energy Rings screensaver slide (the rings glitched).
- Read the pin first (`ef4f9428b`; nothing else on main since), `/root/mantel-hotfix.sh`, healthy in about 30 s, disk
  52%. The Kitchen page reloaded: no `hkAppDraw`, no painter. `full` passed 93 of 93 on the commit (`hk-frontend-py`
  on a second run: PyAV crashed the interpreter in `test_talk_live` once, which the commit doesn't touch).
- Mantel for Android 0.1.36 published to the house as 1075 (jazzphone/mantel-android `cfcea00`, the app's side taken
  out the same way); on the Kitchen by adb. The next publish needs `--code` above 1075 until the commit count passes it.

## Hotfix 0.1.172-main.b97a3ed46 (2026-12-11): Energy rings without a filter

- The owner: the Energy Rings screensaver slide's rings glitched, in the app's drawing and in Chrome's. Lossless
  screenshots on the Kitchen tablet showed garbage tiles across the rings (with a photo behind and with Plain), gone
  with the `drop-shadow` on each ring's lap circle taken off. `b97a3ed4` shades a lap's end cap with three soft discs
  under the lap instead, no filter anywhere on a ring (the Energy page and the Energy Rings block share `ringSvg`),
  and keeps the slide's rings, their dots and that shadow unseen until the rings sweep in (each ring had been a dot at
  the top through the fade, and the dots up early).
- Read the pin first (`c8c4ff245`; on main since only `1eb58ac1`, a record), `/root/mantel-hotfix.sh`, healthy in about
  30 s, disk 52%. The Kitchen page reloaded: `ringSvg` draws `capsh`, no `drop-shadow`; the image's saver module hides
  the ticks. `full` passed 91 of 93 on the commit and the other two on a second run (`page-swipe-check-chromium-1280x800`'s
  quick short flick, `now-playing-page-check-webkit`'s corner ink by a pixel; neither reads the rings).
- The Energy slide stays off on the Kitchen board (v792) until the owner turns it back on.

## Hotfix 0.1.172-main.7a5745a82 (2026-12-12): the Laundry page, one layout in every state

- The owner: the Laundry page looked different while laundry ran and while it did not, "The layout should remain the
  same", and asked whether it followed DESIGN.md. `b39e1344` keeps the same plates in the same places in every state
  (the machine two columns wide with its readings; Controls or Next Load beside it, one height; This Load, or Last Load
  while nothing runs, in the history row), Next Load as a cell per setting that opens its list, and the type, label and
  padding roles DESIGN.md names; `7a5745a8` gives Next Load's Start word the key's own color.
- Read the pin first (`b97a3ed46`, my own; on main since only `278fe4d3`, a record), `/root/mantel-hotfix.sh`, healthy
  in about 30 s, disk 52%. `full` passed 92 of 93 on `b39e1344` and the other (`house-status-check-chromium-sheet`, a
  page error at 800 x 1280; it reads no laundry) on two runs alone.

## HK Frontend 1.63.1 (2026-12-12)

- hk-frontend 1.63.1, commit `b39d7fd`, tagged `hk-frontend/v1.63.1`, copied with rsync --inplace by release_house.py; Home Assistant restarted and served it. The release stopped at its Mantel check, which compared the image Mantel runs (the hotfix 7a5745a82) with the LXC's release pin (354acb6a6) and so refuses while any hotfix runs; Mantel had reconnected to Home Assistant (strict health 200, connected for 711 s) and was healthy. The tag, the publish and this record were done by hand with release_house.py's own functions.
- Published to jazzphone/hk-frontend main as `16c1a7f`, untagged.
- The Wiki had no changes.

## HK Frontend 1.63.2 (2026-12-12)

- hk-frontend 1.63.2, commit `c85a05c`, tagged `hk-frontend/v1.63.2`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (36 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (62 s).
- Published to jazzphone/hk-frontend main as `c6cf51e`, untagged.
- The Wiki had no changes.
- No Kiosk Satellite tablet found: nothing reloaded.

## Hotfix 0.1.172-main.d919bac11 (2026-12-12): a photo background without a screensaver, the Climate glance's dots

- The owner asked for the Apple HomeView screen to look like the Kitchen's: Flat, its pages a photo from the album in the
  page's color. Its board was set as the Kitchen's (v43: Flat Automatic, Clear, every page Photo, the photo
  following the screensaver). The HomeViews run no screensaver, so there was nothing to follow: `d919bac1` shows a
  random photo of the screen's album (its own, else the house's) until the screensaver has shown one in that browser,
  a new one each wake. The same commit draws only the coldest and warmest rooms on the HomeView Climate glance's bar
  (eleven dots before, one a room).
- Carries `51ac3767` (Mantel follows entities renamed in Home Assistant), another session's, on main before it; the
  owner: "which will include the other sessions fixes".
- Read the pin first (`7a5745a82`, an ancestor of main), `/root/mantel-hotfix.sh`, healthy in about 30 s, Home Assistant
  and both components linked, disk 52%. `quick` passed on the commit (from local disk); HK Frontend's settings suites
  passed. Checked on the house by a preview of the Apple HomeView in WebKit: an album photo under the Climate page, two
  dots.

## Hotfix 0.1.172-main.416e7f51a (2026-12-14): the idle return's retired helper

- The owner asked about Spook's repair "HK Frontend uses entities that are gone" for
  `input_number.tablet_room_idle_default` (the helper deleted on 2026-11-26), then: "Yes, fix it" and "Yes ship it to
  the house". `cdeb22c2` (with `ab3f4a88`, `9effdb00`) retires `idle.default`: HK Frontend's entry 1.18 -> 1.19 drops
  it from the options Spook reads, Mantel drops it from house/settings once at start-up (it would hand it back if the
  link ended), and an Auto room with no idle time of its own returns after 60 s. `416e7f51` adds the changelogs.
- Read the pin first (`d919bac11`; on main since only this fix and `036fea26`, a record), `/root/mantel-hotfix.sh`,
  healthy in about 30 s, its log "house settings: the idle return's retired helper dropped (version 309)", no errors,
  disk 34%. `full` passed 98 of 99 on `416e7f51` and `now-playing-page-check-webkit`'s corner ink (the known 1-2 px
  flake) alone; `full --release` then passed whole.
- With HK Frontend 1.63.3 below, the house's HK Frontend entry is 1.19 with no `idle` section.

## Hotfix 0.1.172-main.506f9b85f (2026-12-31): AirPlay Screens lists what is on the network

- The owner, offered it with the next update or now: "Install it now". `d95af503` and `506f9b85`: the announcer writes the AirPlay
  screens it sees to a volume of its own, `mantel-found`, which Mantel only reads; its `airplay.json` had never been
  written, the data volume being read-only to it.
- Read the pin first (`4781f19fc`; the commits since were these two and a record). **The compose files changed too, and a hotfix changes only
  the image**: `compose.found.yaml`, added by hand beside them and to COMPOSE_FILE in `.env` (the `.env` before it:
  `/root/env.before-found-volume`), has what compose.yaml and compose.announce.yaml have from the next release on. Take it
  out of COMPOSE_FILE and delete it after that release's `update`.
- `/root/mantel-hotfix.sh`, both healthy in under a minute, disk 47% before. `quick` passed on the commit; a run before it failed
  once on `test_tv_alerts.py`'s add to HomeKit (timed out waiting), which passed three times alone.
- After: 15 screens listed about ten seconds after the start, the five paired ones marked paired, Mantel refused a write to
  `/found`, and the notifications' AirPlay screens as they were.

## Hotfix 0.1.172-main.4781f19fc (2026-12-31): notifications fill a HomeView

- The owner approved the mockups ("this look great ... lets implement it!"), then the update and its tests ("sure!"). `4781f19f`, with
  `77b9eb0c`..`dd06c874` before it: a notification may name AirPlay screens, which show it red (emergencies), as its
  camera live with the words on it, or black (`hk_core/notifications/airplay.py`, `features/airplay_alerts.py`).
- Read the pin first (`841b572aa`; every commit since was this work), `/root/mantel-hotfix.sh`, healthy in about a minute, disk
  47% before. `quick` passed; the rest of `full` was not run.
- Turned on for two HomeViews: smoke, leaks, the alarm, the garage doors, and a new notification for the door camera's person
  sensor, taken out of the Cameras one. A fifth HomeView was paired, its alerts left off.
- Run: the door camera's alert by Send Test, on two HomeViews at once and then on the newly paired one ("Yes, it worked, but it did take
  about 10 seconds"). From the log, seconds after the test was sent: taken by the screens in about 1.7, the first playlist
  answered 8.3 to 8.6 s after it was asked for, the wait for the stream's first whole picture.
- The first run lasted 46 s, not 30: Mantel answered nothing for 19 s (04:00:29 to 04:00:48 UTC), so the timer that ends a show
  ran late. An assistant's `house_find` came in as it began and was answered as it ended; whether it was the cause is not
  known. The second run ended at 30 s.
- NOT run: the red alert. Send Test also goes wherever the notification does (other screens with a chime, Apple TVs, phones, where
  nothing says it is a test), so it waits for a test that plays on the AirPlay screens alone.

## Hotfix 0.1.172-main.841b572aa (2026-12-31): a camera pulled only while a screen shows it

- The owner: "Go ahead" to the update and a run. `841b572a`: `hk_tv/camera_ready` gone, the quick stream started when a
  screen asks, and go2rtc's streams changed one at a time.
- Read the pin first (`3a8e069c5`; on main since only this and its record), `/root/mantel-hotfix.sh`, healthy in about 30 s,
  both components linked. `quick` passed (from local disk).
- Run on two HomeViews at once for 30 s, nothing running before: both had their first whole picture 4.7 s after the ask
  (8.2 and 9.9 with the copied stream, 0.9 and 1.2 kept ready), and both ended by themselves.

## Hotfix 0.1.172-main.3a8e069c5 (2026-12-31): the camera's quick stream, kept ready

- The owner, of the 10 s below: "speed it up!", then "Go ahead" to the update and a run on two HomeViews. `3a8e069c`: a
  camera on a screen plays its quick stream (a key frame every half second, `cameras/camera_ready.py`), and
  `hk_tv/camera_ready` (Owner and Admin, audited) keeps it running for a set time. No rule starts either yet.
- Read the pin first (`7c4434f07`; on main since only this and two records), `/root/mantel-hotfix.sh`, healthy in about
  30 s, both components linked. `quick` passed (from local disk).
- Measured on the house's go2rtc with a player like a HomeView's, seconds to a whole picture: nothing kept 4.3 to 8.3, the
  copied stream kept 3.1 to 3.6, the quick one kept 0.05 to 0.5. Kept ready it costs about a quarter of a core (VAAPI).
- Run on two HomeViews at once for 30 s ("Holy cow that was quick"): each had its first whole picture 0.9 and 1.2 s after the
  ask (8.2 and 9.9 to the same point before), and both ended by themselves.
- The owner then said no to a stream kept running ("I don't like the idea of pulling camera streams 24x7"): turned off on the
  house the same day, and `hk_tv/camera_ready` is gone from main. The quick stream started only when a screen asks: 1.9 to
  7.7 s to a whole picture (14 starts, median 4.4), most of it the wait for the camera's own first key frame.
- Timing that restarted the house's go2rtc once (15:10 EST, back in seconds): the test changed its streams from two threads
  at once, and go2rtc 1.9.9 ends on that ("fatal error: concurrent map writes"). Mantel could have done the same, so on main
  it changes them one at a time (`live_tv.streams_lock`): the hotfix above.

## Hotfix 0.1.172-main.7c4434f07 (2026-12-31): a camera on a HomeView, the test

- The owner asked whether a sensor could AirPlay a camera to the HomeViews, then "Build the test". `7c4434f0`:
  `hk_tv/camera_on` (Owner and Admin, audited) shows one direct camera on one or more paired screens for some seconds
  (`cameras/airplay_out/camera.py`). Nothing starts it by itself.
- Read the pin first (`09bd00df`; on main since only this and that hotfix's record), `/root/mantel-hotfix.sh`, healthy in
  under a minute, Mantel Link and HK Frontend linked, disk 45%. `quick` passed (from local disk).
- Run once, the Front Door on a HomeView for 30 s: the picture showed ("It worked!"), about 10 s after AirPlay started, and
  the show ended by itself at 30 s. Where the time went, from the log (seconds after the ask): taken by the screen 0.3,
  its first fetch 1.2, the playlist answered 3.5 (go2rtc opening the camera), the first segment 6.1, the first segments
  with a whole picture 9.2 and 10.2. The camera's key frames look to be about 4 s apart, and the stream is copied, so each
  step waits for the next one.
- Run again on two HomeViews at once: both took it within 0.33 s, each read its own playlist of the one stream (143 and 134
  requests), and both ended at 30 s. The second whole segments reached them 8.2 and 9.9 s after the ask, so the two start
  up to a couple of seconds apart: nothing keeps them in step.

## Hotfix 0.1.172-main.09bd00df (2026-12-20): the Music page held upright

- The owner, on the upright Kitchen tablet: the player sometimes drew behind Browse's sections, the volume slider swiped the
  page, and several speakers playing at once looked poor; then "Hotfix the house". `17ac2d39`: the page watches its own
  Plays on button (in Browse's search row, drawn after the page's first layout), so the row arriving lays the player's room
  out before that frame paints, and the room is the plate less the row's room as it was set; Browse's see-through plate
  takes no touches in foot mode, so every player key and the volume work (all were dead upright). `09bd00df`: upright,
  "Also Playing" lists the other speakers two a line above a room line and the player; a row tap hands the player to it.
- Read the pin first (`43bb794d`; on main since only these two and the record `6ae3746c`), `/root/mantel-hotfix.sh`,
  healthy in about a minute, disk 42%. `quick` and the 11 music and now-playing browser checks passed (from local disk).
  The running image serves both fixes.

## Hotfix 0.1.172-main.43bb794d (2026-12-20): HomeView, no room kept above the page for Safari's bar

- The owner, with photos: "The page is locked now and doesn't move side to side"; then "quite a bit space above the
  header ... Between the safari top bar and the header", and on the Apps page a band of sharp photo under the bar; then
  "Yes, hotfix it". `43bb794d`: the shim's TOP 15 -> 0 (Safari's buttons no longer float over the page: the document
  never scrolls, so the bar stays whole above it); the room is only what Safari says (env()).
- Read the pin first (`5a0e279a`; on main since only this and the record `a0985ba9`), `/root/mantel-hotfix.sh`, healthy
  in about a minute, disk 40%. `quick` passed (from local disk). Checked on the house by a preview of the Apple HomeView:
  `--hk-safe-top` 0, every page's frame at 4.9 pt and its title's text at 18.8 pt (from 23.5 / 37.3), the Apps page's
  date at 22.3 pt (from 40.8) with its blur from the top.

## Hotfix 0.1.172-main.5a0e279a (2026-12-20): HomeView up and down only, never left zoomed

- The owner, after the margins hotfix: "the whole page now shifts left and right ... I can drag the page left and right
  and it moves..like it's too big for the frame"; then "Yes, hotfix it". No page is wider than the screen (every HomeView
  page measured 440 of 440): since the pages scroll in their own frame (`1d393ac4`) the body's pan-y lock stopped at the
  frame, so Safari took sideways pans, pinches and double taps inside a page, and a zoomed page drags sideways.
  `5a0e279a`: the frame says `touch-action: pan-y` itself, the Apps page takes no pinch on a HomeView, and the shim takes
  a page Safari zoomed anyway back to its own size once let go (a maximum scale at the fit, set and let go; not while a
  field is typed in).
- Read the pin first (`594d40f3`; on main since only this and the record `d7ad43cd`), `/root/mantel-hotfix.sh`, healthy
  in about a minute, disk 39%. `quick` passed (from local disk). Checked on the house by a preview of the Apple HomeView:
  Weather's frame and the Apps page's screens both `pan-y`. The zoom's way back is a unit test (a Chromium preview can't
  zoom as iOS does); on the device, to be seen.

## Hotfix 0.1.172-main.594d40f3 (2026-12-20): HomeView even side margins, Safari's bar in Flat's colors

- The owner, with a photo of Weather: "the gap between the content and the left edge is different than the gap between
  the content and the right edge ... happening on all pages"; "when using the flat appearance, are we not coloring the
  safari address bar? Sometimes it's black?"; then "Yes, hotfix it". `594d40f3`: the shim sets `--hk-safe-left` /
  `--hk-safe-right` to 0 on a HomeView (its Safari may report a side safe area on one side only: a 10 px left one put
  Weather's frame at 5-445, the photo's proportions); in Flat the shim colors the bar from Flat's ground (its color, or
  its picture's top edge under its Fade), told by the sky as it changes (`hk-flat-ground`).
- Read the pin first (`c940089a`; on main since only this and the record `6b20791f`), `/root/mantel-hotfix.sh`, healthy
  in about a minute, disk 37%. `quick` passed (from local disk). Checked on the house by a preview of the Apple HomeView
  with Flat forced in the page: the bar's color within 2 of the page's top pixels on Weather, Music, Lights and Apps,
  the first page colored too; Glass unchanged. The side margins can only be seen on the device (no emulator reports
  its safe areas).

## Hotfix 0.1.172-main.c940089a (2026-12-20): HomeView Home clear of the corner, the Music player's columns

- The owner, with a photo of the HomeView: "it works way better!"; scrolled "before the page fully loads ... it does move
  the whole frame"; the Home button "is really close to the left edge"; the speakers button "should probably be the same
  width as the album art and that would make the volume slide with icons the same width as the progress bar above it";
  then "Yes, hotfix it". `c940089a`: Home 28 pt in (2 pt from the display's 70 pt corner before, 11 now); the speakers
  capsule the cover's width, the volume the progress bar's length with a speaker at each end on its ends, both bars 6 pt,
  Up Next's key on the title row; the shim turns off the document's up-and-down bounce on a HomeView.
- Read the pin first (`1d393ac4`; on main since only this and the record `bf5cdc31`), `/root/mantel-hotfix.sh`, healthy
  in about a minute, disk 35%. `quick` passed (from local disk). Checked on the house by a preview of the Apple HomeView
  at 440 x 380 with music playing: the capsule and the cover both 11.3-195.7 px, the progress bar and the volume's ink
  both 213.5-422.2, Home 22.6 px in, the root's overscroll none.

## Hotfix 0.1.172-main.1d393ac4 (2026-12-20): HomeView pages scroll in their own frame

- The owner: "the tabs scroll with the page...and even disappear when you scroll past them", then, on scrolling a page
  inside itself, "make it as solid as possible!" and "Yes, hotfix it". Safari 26-27 misplaces fixed elements while its
  bar folds on a scroll (WebKit bug 297779). `1d393ac4`: on a HomeView a page is the small window's height and scrolls
  inside itself, so the document never scrolls and Safari's bar never folds; a redraw keeps the frame and its place, a
  step deeper starts at its top, a page that leaves goes back to its top. Cameras takes the kit's float (it had no Home)
  and the Timeline's load-more margin is its frame's.
- Read the pin first (`8f57e2fcc`; on main since only this and the record `ac513d0e`), `/root/mantel-hotfix.sh`, healthy
  in about a minute, disk 35%. `quick` passed (from local disk). Checked on the house by a preview of the Apple
  HomeView at 440 x 380: Lights, Music and Cameras each scroll in a 354-362 px frame with the window at 0 and the bar
  at 329 px. Not yet seen on the HomeView itself.

## Hotfix 0.1.172-main.8f57e2fcc (2026-12-20): HomeView tabs locked in place, with Home

- The owner: the tabs go away "when you scroll down ... until you slightly scroll up. I'd like the tabs to be locked in
  their location the whole time", a Home button "on the lower left or right" that floats with the tabs or alone, room at
  a page's foot so everything clears the bar, then "lower it with the home button as well" and "Yes, hotfix it".
  `6f737eea`: the bar is held to the small window's foot, measured once with Safari's bar out (footY; 100svh came out in
  the screen's size on the scaled page), a Home button at its lower left on every HomeView page (to the screen's Home:
  the Apps page on this Launcher screen), the page's foot clears it. `8f57e2fc`: 16 pt above the foot, not 34 px.
  `001265b6` (speakers in a shared room by their own names) and its revert `76ece8fb` cancel out: the owner tells them
  apart by their glyphs.
- Read the pin first (`ef454fc11`; on main since only these), `/root/mantel-hotfix.sh`, healthy in about 30 s, Home
  Assistant, Music Assistant and both components linked, disk 35%. `quick` passed on each commit (from local disk).
  Checked on the house by a preview of the Apple HomeView at 440 x 380: the bar at 328-367 px with Home and the tabs,
  the Music speakers row ending at 310. Not yet seen on the HomeView itself, whose Safari folds its bar.

## Hotfix 0.1.172-main.ef454fc11 (2026-12-20): the HomeView Music page

- The owner: the Music page should make sense on a HomeView "and keeps all the functionality necessary", "the speaker
  button is conflicting with the floating tab bar", then "Yes, hotfix it". `5ea6963f`: the Playing tab lists the other
  music in the house (a paused 13-room group could not be reached), a tap follows it, its own key plays or pauses it;
  Up Next only when Music Assistant holds a queue. `500a3b13`: the cover and its controls fit above the floating tabs
  (228 pt at most, 170 at least), so the speakers capsule is never under them. `ef454fc1` is the record above.
- Read the pin first (`09bf19449`; on main since only these), `/root/mantel-hotfix.sh`, healthy in about 30 s, Home
  Assistant, Music Assistant and both components linked, disk 35%. `quick` passed on each commit (from local disk).
  Checked on the house by a preview of the Apple HomeView at 440 x 380: the speakers row ends at 293 px, the tabs start
  at 307; the house list shows the paused group; no Up Next for it.

## Hotfix 0.1.172-main.09bf19449 (2026-12-20): HomeView tabs at the foot

- The owner: "the text on the selected tab doesn't show" (a HomeView page in Flat), "move the tabs to the bottom of the
  screen and make them floating", then "Yes, hotfix it". `09bf1944`: a HomeView page's switch floats at the screen's
  foot above the Home pill while the page is shown, its words the look's ink and the chosen one the other way round
  (Flat Light's floating copy had been white on white).
- Read the pin first (`416e7f51a`, an ancestor of main), `/root/mantel-hotfix.sh`, healthy in about 30 s, Home Assistant,
  Music Assistant and both components linked, disk 35%. `quick` passed on the commit (from local disk); HK Frontend's
  jsc suites passed. Checked on the house's own Apple HomeView screen (twin, WebKit) in Flat Light, Flat Dark and Glass.

## HK Frontend 1.63.3 (2026-12-14)

- hk-frontend 1.63.3, commit `cc44103`, tagged `hk-frontend/v1.63.3`, copied with rsync --inplace; diff -rq shows no difference.
- Home Assistant restarted and serves `/hk/panels/hk-settings.js` (58 s from the restart).
- Mantel on the LXC reconnected to Home Assistant and was still healthy a minute later (62 s).
- Published to jazzphone/hk-frontend main as `79ef03f`, untagged.
- The Wiki had no changes.
- No Kiosk Satellite tablet found: nothing reloaded.

## Hotfix 0.1.172-main.ba161d2fc (2027-01-01): a photo first, and a test on chosen screens alone

- `ba161d2f` by `mantel-hotfix.sh`, from `0.1.172-main.506f9b85f`. Before: `tools/ci.py quick` 7 of 7, and of `full` only `types-py`, `admin_page_check` and `settings_viewports`; the joined stream played in AVPlayer on a Mac from go2rtc 1.9.9 (photo 0.7 s, live about 2 s after the camera), and the photo made in the server's own image (0.8 s).
- After: healthy, both links back at once, no "ERROR" or "Traceback".
- On one HomeView, by `hk_notify/test` with `screens`: a camera's alert asked for at 14:24:29.9 UTC, its photo fetched at 14:24:32.9, the live parts from 14:24:36.9, every part answered 200 until its 30 s were up. Then an emergency's test, 10 s with the alarm, asked for at 14:25:57.3 and playing about 2 s later. The camera's stream was gone from go2rtc after.

## Hotfix 0.1.172-main.c067f41e6 (2027-01-01): an assistant's notification tools

- `c067f41e` by `mantel-hotfix.sh`, from `0.1.172-main.ba161d2fc`. Before: `tools/ci.py quick` 7 of 7, and of `full` only `types-py`.
- After: healthy, both links back 16 s after the start, no "ERROR" or "Traceback".
- Through `/mcp`: the six tools are listed, `airplay_screens` and `notifications_list` answer, and one notification was planned and added (Dishwasher, on two screens), nothing else in the document changed. `notification_test` was not run on a screen.

## Hotfix 0.1.172-main.76fb009fa (2027-01-01): up to four cameras in one AirPlay alert

- `76fb009f` by `mantel-hotfix.sh`, from `0.1.172-main.c067f41e6`. Before: `tools/ci.py quick` 7 of 7, and of `full` only `types-py`.
- Before, too: Apple's player on a Mac showed an alert of one to four generated cameras for 34 s, no stall, read through a throwaway go2rtc of the house's version.
- After: healthy, no "ERROR" or "Traceback", and `/api/stream.ts` of the house's go2rtc answers the server.
- Through `/mcp`: three cameras' person sensors have notifications of their own, on the screens the first one had, and are left out of the Cameras category; the other notifications are as they were.
- On one HomeView, by `hk_notify/test` with `screens`: four real cameras asked for about 6 s apart joined one alert, each live in 4.1-4.2 s, every request answered 200, the alert over after about 47 s and every camera let go. Mantel used about 0.9 of a core with four. The owner: "Looked good".
- Its memory was 290 MB after that first alert, from 120; twelve alerts in a row on a Mac level off at about 310 MB.

## Hotfix 0.1.172-main.667a79af6 (2027-01-01): walk-in slides on AirPlay screens

- `667a79af` by `mantel-hotfix.sh`, from `0.1.172-main.76fb009fa`. Before: `tools/ci.py quick` 7 of 7, and of `full` only `hk-frontend-js`, where `test_calendar` fails in January with or without this change; the settings page used by hand in Chromium and WebKit, and the three slides drawn from the house's own data.
- After: healthy, no "ERROR" or "Traceback".
- Through `/mcp`: each of the six paired screens was suggested its own room's sensor, and `walk_in_slides_set` turned the slides on for all six with the defaults (all three slides, every 15 minutes, 15 s, 7:30 AM to 9:30 PM).

## Hotfix 0.1.172-main.870d25dd7 (2027-01-01): Mantel's own AirPlay is no music

- `870d25dd` by `mantel-hotfix.sh`, from `0.1.172-main.667a79af6`. Before: `tools/ci.py quick` 7 of 7; nothing of `full`.
- The walk-in slides before it, over six hours: 43 shown on six screens. One lock's alert was left out on a screen showing a slide ("music is playing": the slide itself), which this fixes.
- After: healthy, no "ERROR" or "Traceback", every screen's slides still on.

## Hotfix 0.1.172-main.b94098b53 (2027-01-01): one turn for the walk-in slides

- `b94098b5` by `mantel-hotfix.sh`, from `0.1.172-main.870d25dd7`, with nothing playing on any screen. Before: `tools/ci.py quick` 7 of 7; of `full` only `hk-frontend-js` (`test_calendar` as above). The day's 43 walk-ins put through the new turn: none of them the slide another screen had just shown, where 12 had been.
- After: healthy, no "ERROR" or "Traceback", every screen's slides still on.

## Hotfix 0.1.172-main.5d633e9d2 (2027-01-01): Camera Sound

- `5d633e9d` by `mantel-hotfix.sh`, from `0.1.172-main.b94098b53`, with nothing playing on any screen. Before: `tools/ci.py quick` 7 of 7; of `full` only `hk-frontend-js` (`test_calendar` as above); the setting used on its page in Chromium and WebKit.
- After: healthy, no "ERROR" or "Traceback", Camera Sound at Low, every screen's slides still on. Not yet heard on a real screen.

## Hotfix 0.1.172-main.57bb60cde (2027-01-02): a washer-dryer is Done once a load

- `57bb60cd` by `mantel-hotfix.sh`, from `0.1.172-main.5d633e9d2`, with nothing playing on any screen. Before: `tools/ci.py quick` 7 of 7; of `full` only `hk-frontend-js` (`test_calendar` as above). Nine days of the house's washer put through the old rules and the new: Done 44 times, then 18, 17 of them real finishes and one a start stopped after three seconds.
- After: healthy, no "ERROR" or "Traceback", Camera Sound and every screen's slides as they were.

## Hotfix 0.1.172-main.e56b29015 (2027-01-02): a washer that says when it is finished is Done only then

- `e56b2901` by `mantel-hotfix.sh`, from `0.1.172-main.57bb60cde`, with nothing playing on any screen. Before: `tools/ci.py quick` 7 of 7; of `full` only `hk-frontend-js` (`test_calendar` as above). The same nine days of the house's washer: Done 17 times, each one the washer's own "finish".
- After: healthy, no "ERROR" or "Traceback", Camera Sound and every screen's slides as they were. No load run on it yet.
