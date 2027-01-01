"""A NOTIFICATION FULL SCREEN ON AN AIRPLAY SCREEN (2026-12-31): the picture, drawn square for an Apple HomeView.

hk_core.notifications.airplay.card says what it says and its look; this draws it as SVG on the HomeView's own 544 point
square (image_work.render_png makes it SIZE px), with the house's type and glyphs (tv_card.Fonts, tv_card.Glyphs):

    red      an emergency: the whole screen
    black    everything else: one color, and no light thrown into a dark room
    camera   the live picture edge to edge at the top, as high as the camera's own shape makes it, never cropped; the
             words under it. Only the words are drawn here (the rest is clear): camera_alert.py lays them over the video.

ONE LAYOUT: the glyph upper left and the time upper right, the headline under them in one or two lines, a line of detail,
the room at the foot. Everything starts on one left edge, by its ink (a glyph's own margins are measured and taken off).
"""
from __future__ import annotations

from functools import lru_cache
from typing import Any

from hk_core.notifications import tv as TV

from .tv_card import Fonts, Glyphs, _fit, _text

PT, SIZE = 544, 1080
LEFT, RIGHT = 46, 46                       # clear of the display's round corners
ROOM = PT - LEFT - RIGHT
GLYPH, TOP = 92, 50                        # the glyph's box, and the line its ink and the time's capitals hang from
HEAD, HEAD_MIN, LEADING, HEAD_Y = 88, 36, 90, 238        # the headline: size, smallest, line height, first baseline
RED = ("#FF453A", "#B3130C")
TALLEST = 408                              # a picture is at most this high (4:3): the words keep their room


@lru_cache(maxsize=64)
def _ink(path: str) -> tuple[float, float, float, float] | None:
    """A glyph's ink on its 24 unit grid: (left, top, right, bottom)."""
    try:
        from fontTools.pens.boundsPen import BoundsPen
        from fontTools.svgLib.path import parse_path
        pen = BoundsPen(None)
        parse_path(path, pen)
        return pen.bounds
    except Exception:  # noqa: BLE001 -- a path it can't measure sits by its box
        return None


def _glyph(glyphs: Glyphs, name: str, x: float, y: float, px: float, color: str, middle: bool = False) -> str:
    """The glyph with its INK's left edge on ``x`` and its top (``middle``: its middle) on ``y``."""
    l, t, _r, b = _ink(glyphs.icons.get(name.split(":", 1)[-1], "")) or (2, 2, 22, 22)
    s = px / 24
    return glyphs.draw(name, x - l * s + px / 2, y - ((t + b) / 2 if middle else t) * s + px / 2, px, color)


def _wrap(fonts: Fonts, words: str, size: float, lines: int) -> list[str] | None:
    """``words`` in at most ``lines`` lines of ROOM, or None."""
    out: list[str] = []
    for w in words.split():
        if out and fonts.width(f"{out[-1]} {w}", size, 700, -1.6) <= ROOM:
            out[-1] += " " + w
        elif fonts.width(w, size, 700, -1.6) <= ROOM:
            out.append(w)
        else:
            return None
    if len(out) == 2:                         # broken where the two lines come out most alike ("Emma / Is Home")
        ws = words.split()
        out = min(([" ".join(ws[:i]), " ".join(ws[i:])] for i in range(1, len(ws))),
                  key=lambda two: max(fonts.width(t, size, 700, -1.6) for t in two))
    return out if len(out) <= lines else None


def headline(fonts: Fonts, words: str) -> tuple[float, list[str]]:
    """The largest size it sets at in one or two lines."""
    for size in range(HEAD, HEAD_MIN - 1, -4):
        got = _wrap(fonts, words, size, 2)
        if got:
            return size, got
    return _fit(fonts, words, HEAD_MIN, 700, ROOM), [words]


def _right(fonts: Fonts, words: str, y: float, size: float, opacity: float) -> str:
    return _text(PT - RIGHT - fonts.width(words, size, 600), y, size, 600, "#FFFFFF", words, fonts.family, opacity=opacity)


def _day(card: dict[str, Any], fonts: Fonts) -> str:
    """A calendar's: today, as the Calendar app's icon says it."""
    w = fonts.width
    day, name = str(card["day"][1]), str(card["day"][0])
    mid = LEFT + 46
    return (f'<rect x="{LEFT}" y="{TOP}" width="92" height="92" rx="20" fill="#FFFFFF"/>'
            + _text(mid - w(name, 17, 700) / 2, TOP + 25, 17, 700, "#FF3B30", name, fonts.family)
            + _text(mid - w(day, 54, 500) / 2, TOP + 77, 54, 500, "#000000", day, fonts.family))


def _full(card: dict[str, Any], fonts: Fonts, glyphs: Glyphs) -> str:
    red, fam = card["look"] == "red", fonts.family
    color = "#FFFFFF" if red else card["color"]
    if red:
        body = ('<defs><linearGradient id="r" x1="0" y1="0" x2=".36" y2="1">'
                f'<stop offset="0" stop-color="{RED[0]}"/><stop offset="1" stop-color="{RED[1]}"/></linearGradient></defs>'
                f'<rect width="{PT}" height="{PT}" fill="url(#r)"/>')
    else:
        body = f'<rect width="{PT}" height="{PT}" fill="#000000"/>'
    body += _day(card, fonts) if card.get("day") else _glyph(glyphs, card["glyph"], LEFT, TOP, GLYPH, color)
    body += _right(fonts, card["time"], TOP + 22, 30, 0.82)
    size, lines = headline(fonts, card["title"])
    y = HEAD_Y
    for words in lines:
        body += _text(LEFT - size * 0.05, y, size, 700, "#FFFFFF", words, fam, -1.6)       # (a capital's own margin)
        y += LEADING * size / HEAD
    if card["line"]:
        body += _text(LEFT, y - LEADING * size / HEAD + 62, _fit(fonts, card["line"], 36, 500, ROOM), 500, "#FFFFFF",
                      card["line"], fam, opacity=0.88)
    if card["foot"]:
        body += _text(LEFT, PT - 54, _fit(fonts, card["foot"], 30, 600, ROOM), 600, color, card["foot"], fam)
    return body


def picture_height(shape: float | None) -> int:
    """How high the live picture stands (points), full width, for a camera ``shape`` wide for each 1 high."""
    return min(TALLEST, round(PT / (shape if shape and 0.2 < shape < 5 else 16 / 9)))


def _camera(card: dict[str, Any], fonts: Fonts, glyphs: Glyphs) -> str:
    """The words under a camera's picture: large under a wide one, in two tight lines under a 4:3 one. LIVE is on the live
    picture alone (``live`` False: the photo before it)."""
    fam, h = fonts.family, picture_height(card.get("shape"))
    body = f'<rect y="{h}" width="{PT}" height="{PT - h}" fill="#000000"/>'
    if h > 340:
        edge, y, size, small = LEFT + 62, h + 60, 42, 26
        body += _glyph(glyphs, card["glyph"], LEFT, h + 63, 56, card["color"], middle=True)
        time_y, line_y = y, y + 36
    else:
        edge, y, size, small = LEFT, h + 148, 62, 30
        body += _glyph(glyphs, card["glyph"], LEFT, h + 55, 60, card["color"], middle=True)
        time_y, line_y = h + 66, y + 44
    room = PT - RIGHT - edge - (fonts.width(card["time"], small, 600) + 16 if time_y == y else 0)
    body += _right(fonts, card["time"], time_y, small, 0.82)
    body += _text(edge - size * 0.05, y, _fit(fonts, card["title"], size, 700, room, -1), 700, "#FFFFFF", card["title"], fam, -1)
    if card["line"]:
        body += _text(edge, line_y, _fit(fonts, card["line"], small, 500, PT - RIGHT - edge), 500, "#FFFFFF", card["line"],
                      fam, opacity=0.8)
    if not card.get("live", True):
        return body
    pill = fonts.width("LIVE", 20, 700, 0.6) + 46
    return body + (f'<rect x="{LEFT}" y="34" width="{pill:.1f}" height="36" rx="18" fill="#000000" fill-opacity=".55"/>'
                   f'<circle cx="{LEFT + 19}" cy="52" r="5" fill="#FF453A"/>'
                   + _text(LEFT + 32, 59, 20, 700, "#FFFFFF", "LIVE", fam, 0.6))


def svg(card: dict[str, Any], fonts: Fonts, glyphs: Glyphs) -> str:
    card = {**card, **{k: TV.clean(card.get(k)) for k in ("title", "line", "foot", "time")}}
    body = (_camera if card["look"] == "camera" else _full)(card, fonts, glyphs)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {PT} {PT}">{body}</svg>'
