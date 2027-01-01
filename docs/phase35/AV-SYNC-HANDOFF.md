# Handoff: Live TV on a HomeView by AirPlay, the sound doesn't line up with the picture

Paste everything below the line into a new session in `/Volumes/data/mantel`.

---

## The problem

Live TV played on a HomeView through the Home app's TV accessory (Mantel Link → HA's HomeKit Bridge → Mantel's AirPlay
sender, phase 35) has the sound out of step with the picture. The owner doesn't know if it started with the picture
looks (Fill / Zoom / Fit / Stretch + Blurred Edges, commit `7996a0b8`, 2026-11-26) or was there from the start. Find
where the offset comes in, fix it at the source, and get it on the house as a hotfix **with the owner's OK**.

Not measured yet: how big the offset is, which way it goes (sound early or late), whether it is steady or drifts, and
whether it also shows in the Live TV page in a browser or in iPhone Safari → AirPlay.

## How the picture gets there (read these)

- `hosts/server/mantel_server/cameras/live_tv.py`
  - `go2rtc_source`: the channel's stream, one ffmpeg from the tuner: `#input=mantel_tv_in` + `#video=mantel_tv_720`
    (or `_vaapi`) + `#audio=opus`. Templates are in `packaging/compose/go2rtc/go2rtc.yaml` (lines ~32-39): note the
    **`-ss 1.2` in the video template** and `-fflags +genpts+discardcorrupt` on the input.
  - `hls_source`: what Apple's player gets (`<channel>_hls[_<look>]`), a **second ffmpeg reading go2rtc's own stream**
    (`ffmpeg:<name>`, i.e. go2rtc's RTSP restream): Fit with Blurred Edges off is `#video=copy#audio=aac` (the same as
    before the looks); every other look is `#video=h264#raw=-vf#raw=<filter>#raw=-g#raw=30#audio=aac` (video encoded
    again with a filter, sound transcoded Opus → AAC separately).
- `hk_core/live_tv_buttons.py`: `FILTERS`, `look()` (which stream a screen's Picture + Blurred Edges plays),
  `picture()` (Automatic is Fill on a square screen, so **a HomeView defaults to a re-encoded look**).
- `hosts/server/mantel_server/cameras/airplay_out/` (`session.py`, `routes.py`): the sender hands the HomeView a keyed
  HLS address (`/go2rtc/key/...stream.m3u8`, `cameras/stream_keys.py`); the HomeView's own player fetches it.
- `docs/phase35/HOME-APP.md`, and memories `homeview-airplay-live-tv.md` and `go2rtc-two-audio-drops-video.md` (why the
  channel stream is Opus only and HLS has its own `_hls` stream: two `#audio` dropped the picture).

## Suspects, most likely first

1. **The `_hls` stream is ffmpeg reading go2rtc's RTSP restream.** If audio and video arrive with unrelated timestamps
   (no RTCP sender reports to align them, so ffmpeg goes by first-packet arrival), the HLS segments carry a fixed
   offset. This would be there **before** the looks too, since Fit/no-blur uses the same path with `video=copy`.
2. **The looks re-encode video but not in step with audio** (`#video=h264` with a filter graph, `#audio=aac`): encoder
   delay / the `split`+`overlay` graph can shift video against audio. This would be **new with `7996a0b8`**.
3. **`-ss 1.2` in the channel's video template** (an output seek) and `+genpts` may cut or restamp audio and video
   differently in the first ffmpeg.
4. **The HomeView's sound may not be coming out of the HomeView.** If its audio is routed to other speakers (Home app
   speaker setting, an AirPlay/Music Assistant group, the "screen's music speaker"), the sound gets AirPlay buffering
   (~2 s) the picture doesn't. Check before chasing ffmpeg. (Volume goes through `live_tv.volume`'s music speaker since
   `ded7f23d`; that only sets volume, the stream isn't touched, but confirm where the sound actually plays.)

## The first test (answers "the looks or before?")

1. In Settings → Live TV → Home App, set the HomeView's **Picture to Fit and Blurred Edges off**: that plays
   `<channel>_hls`, the untouched copy, the same stream as before `7996a0b8`. Then try Fill (a re-encoded look).
   If Fit/no-blur is in sync and Fill isn't, it's suspect 2. If both are off, it predates the looks (1, 3 or 4).
2. Compare with the same channel in iPhone Safari → AirPlay to the HomeView, and the Live TV page in a browser (WebRTC,
   Opus: a different path). Out of step only on HLS points at `hls_source`; out of step everywhere points at the
   channel stream (`go2rtc_source`, the `-ss`).
3. Measure without a person's ears: on the LXC, pull a few HLS segments (`/api/stream.m3u8?src=<name>` on go2rtc) and
   `ffprobe -show_entries stream=codec_type,start_time -of compact` each one, for `<channel>_hls` and for a look
   stream. The start-time gap between audio and video is the offset; check it stays the same over a few minutes.

## Fix ideas (pick from what the measurement says)

- Keep the timestamps through the second ffmpeg (e.g. `-copyts`, or input flags so it doesn't restamp), or read the
  channel another way than RTSP.
- If it's the re-encode: make the look streams keep audio/video in step (`-vsync`/`-fps_mode passthrough`, aresample
  `async`, or encode audio in the same filter graph timing).
- If the channel stream itself is off, revisit `-ss 1.2` and `genpts`.
- A fixed `-itsoffset` per stream only as a last resort, and not as a user setting (the owner prefers no switches for
  old vs new behavior).

## Rules for this work (from CLAUDE.md and memory)

- **Ask the owner before any test that plays sound** on a speaker or HomeView (memory `ask-before-playing-sound.md`;
  never the speaker it names). Live TV on a HomeView plays sound.
- **Probe any go2rtc source change on the house's go2rtc first** (a throwaway `mantel_tv_check` stream; PATCH, GET
  `/api/streams?src=..&video=all&audio=all`, check the medias, DELETE). The fake go2rtc in tests can't show these.
  SSH: memory `mantel-lxc-ssh-key.md`. A hotfix never changes the LXC's `go2rtc.yaml`: keep sources inline.
- **Read the house's pin before a hotfix** (memory `hotfix-read-the-pin-first.md`): other sessions hotfix too; the
  house is on `0.1.170-main.46bf9cf28`. **Nothing goes to the house without the owner's OK.**
- A unit test for what `hls_source` / `look()` produce (main suite), no new browser check. `tools/ci.py quick` before
  pushing; push to main (memory `push-to-main.md`). American English.
- Done means: the offset measured before and after on the house's go2rtc, and the owner confirms it lines up on the
  HomeView.
