"""cameras/alert_card.py and alert_video.py: a notification drawn for an AirPlay screen, and made a video."""
import io


from mantel_server.cameras import alert_card as C, alert_video as V, tv_card

FONTS, GLYPHS = tv_card.Fonts(None, None), tv_card.Glyphs(None)


def card(**kw):
    return {"look": "black", "title": "Porch Door", "line": "Opened", "foot": "Porch", "time": "4:08 PM", "glyph": "hk:bell",
            "color": "#FF9F0A", "day": None, **kw}


def draw(**kw):
    svg = C.svg(card(**kw), FONTS, GLYPHS)                      # (it reads the font first: its files are known after)
    return svg, FONTS.files, FONTS.family


def test_a_headline_keeps_to_two_lines_that_fit():
    FONTS.refresh()
    for words in ("Mail", "Smoke Detected", "Washer & Dryer is done", "Internationalization", "A very long name of a door nobody would"):
        size, lines = C.headline(FONTS, words)
        assert " ".join(lines) == words and len(lines) <= 2
        assert C.HEAD_MIN * 0.6 <= size <= C.HEAD and all(FONTS.width(w, size, 700, -1.6) <= C.ROOM + 1 for w in lines)
    assert C.headline(FONTS, "Emma Is Home")[1] == ["Emma", "Is Home"]


def test_a_cameras_picture_keeps_its_own_shape():
    assert [C.picture_height(s) for s in (16 / 9, 4 / 3, 3 / 4, None, 99)] == [306, 408, 408, 306, 306]
    for shape, h in ((4 / 3, 810), (16 / 9, 608)):
        rest, mine = V.overlay(*draw(look="camera", shape=shape))[0]
        assert rest.shape == mine.shape == (C.SIZE, C.SIZE)
        assert rest[h - 8, 540] == 256 and mine[h - 8, 540] == 0                      # the picture's alone
        assert rest[h + 8, 1000] == 0 and mine[h + 8, 1000] == 16 * 256               # black, and nothing of it


def test_live_is_said_of_the_live_picture_alone():
    said, photo = draw(look="camera", shape=4 / 3)[0], draw(look="camera", shape=4 / 3, live=False)[0]
    assert "LIVE" in said and "LIVE" not in photo and said.startswith(photo.removesuffix("</svg>"))


def test_a_film_is_a_whole_hls_video():
    import av
    files = V.film(*draw(look="red"), 5, "alarm")
    assert set(files) == {"index.m3u8", "0.ts", "1.ts"} and b"#EXT-X-ENDLIST" in files["index.m3u8"]
    with av.open(io.BytesIO(files["0.ts"])) as got:
        v = got.streams.video[0]
        assert (v.width, v.height, v.codec_context.name, got.streams.audio[0].codec_context.name) == (1080, 1080, "h264", "aac")


def test_the_sounds():
    alarm, chime = V.tone("alarm", 7), V.tone("chime", 7)
    assert abs(alarm).max() <= 0.55 and abs(alarm[6 * V.RATE:]).max() > 0.2          # again and again
    assert 0 < abs(chime).max() < 0.25 and not abs(chime[3 * V.RATE:]).max() and not V.tone(None, 2).any()
