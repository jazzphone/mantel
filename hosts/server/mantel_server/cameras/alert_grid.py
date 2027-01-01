"""ONE TO FOUR CAMERAS IN ONE ALERT: where each stands, and the words over them (2027-01-01, the owner: "up to 4 cameras in
the notification ... as events get triggered they get added and then go away after a certain amount of time").

    1    alert_card.py's own: the picture edge to edge at the top, the words large under it
    2    one over the other, the names on them
    3    the newest large, the two before it under it
    4    two and two, with a headline

A picture is shown whole, never cropped: a 4:3 camera stands in the middle of its box. ``places`` says where, in the
video's own pixels (even, and a height a multiple of 4: a frame's color planes are half as large); ``svg`` draws everything
but the pictures, black with a round-cornered hole for each box.
"""
from __future__ import annotations

from typing import Any, NamedTuple

from .alert_card import PT, SIZE, picture_height
from .alert_card import svg as one_svg
from .tv_card import Fonts, Glyphs, _fit, _text

MOST = 4
GAP, EDGE, RADIUS = 24, 32, 40                          # pixels: between boxes, to the screen's side, a box's corners
WIDE = 16 / 9
U = PT / SIZE                                           # a pixel in the SVG's points
# the kind of thing that set it off, as a name's second line says it ("Person, 10 sec ago")
SEEN = {"person": "Person", "vehicle": "Vehicle", "animal": "Animal", "package": "Package", "doorbell": "Doorbell",
        "motion": "Motion", "presence": "Motion"}


class Place(NamedTuple):
    box: tuple[int, int, int, int]                      # x, y, width, height
    picture: tuple[int, int, int, int]
    large: bool                                         # its name is on it, large; else under it


def inside(box: tuple[int, int, int, int], shape: float | None) -> tuple[int, int, int, int]:
    """The whole picture, as large as the box lets it be, in its middle."""
    x, y, w, h = box
    shape = shape if shape and 0.2 < shape < 5 else WIDE
    pw, ph = (w, round(w / shape / 4) * 4) if shape > w / h * 1.01 else (min(w, round(h * shape / 4) * 4), h)
    return x + (w - pw) // 4 * 2, y + (h - ph) // 4 * 2, pw, ph


def places(shapes: list[float | None]) -> list[Place]:
    """Where each camera stands, oldest first."""
    n = len(shapes)
    small_w, small_h = (SIZE - 2 * EDGE - GAP) // 2, 280
    right = EDGE + small_w + GAP
    if n == 1:
        box = (0, 0, SIZE, round(picture_height(shapes[0]) / U / 4) * 4)
        return [Place(box, inside(box, shapes[0]), True)]
    if n == 2:
        boxes = [(100, EDGE, 880, 496), (100, EDGE + 496 + GAP, 880, 496)]
    elif n == 3:
        boxes = [(EDGE, 628, small_w, small_h), (right, 628, small_w, small_h), (EDGE, EDGE, SIZE - 2 * EDGE, 572)]
    else:
        boxes = [(x, y, small_w, small_h) for y in (160, 604) for x in (EDGE, right)]
    return [Place(b, inside(b, s), b[3] > small_h) for b, s in zip(boxes, shapes, strict=True)]


def ago(seconds: float) -> str:
    """In steps of five: the words are drawn again only when they change."""
    s = int(seconds // 5) * 5
    return "now" if s <= 0 else f"{s} sec ago" if s < 60 else f"{s // 60} min ago"


def _pill(x: float, y: float, fonts: Fonts) -> str:
    w = fonts.width("LIVE", 14, 700, 0.6) + 34
    return (f'<rect x="{x:g}" y="{y:g}" width="{w:.1f}" height="26" rx="13" fill="#000000" fill-opacity=".55"/>'
            f'<circle cx="{x + 14:g}" cy="{y + 13:g}" r="4" fill="#FF453A"/>'
            + _text(x + 24, y + 18, 14, 700, "#FFFFFF", "LIVE", fonts.family, 0.6))


def _hole(box: tuple[int, int, int, int]) -> str:
    x, y, w, h, r = (*box, RADIUS)
    return (f"M{x + r} {y}H{x + w - r}A{r} {r} 0 0 1 {x + w} {y + r}V{y + h - r}A{r} {r} 0 0 1 {x + w - r} {y + h}"
            f"H{x + r}A{r} {r} 0 0 1 {x} {y + h - r}V{y + r}A{r} {r} 0 0 1 {x + r} {y}Z")


def _named(tile: dict[str, Any], at: Place, fonts: Fonts) -> str:
    x, y, w, h = (v * U for v in (at.picture if at.large else at.box))
    px, py, _pw, _ph = (v * U for v in at.picture)
    size, small = (30, 20) if at.large else (21, 16)
    left = x + (16 if at.large else 4)
    first = y + h - 40 if at.large else y + h + 27
    room = w - 2 * (left - x)
    body = _pill(px + 12, py + 12, fonts) if tile.get("live") else ""
    line = f'{SEEN.get(tile.get("kind") or "") or "Activity"}, {ago(tile.get("age") or 0)}'
    return (body + _text(left, first, _fit(fonts, tile["title"], size, 700, room, -0.3), 700, "#FFFFFF", tile["title"],
                         fonts.family, -0.3)
            + _text(left, first + small + 5, _fit(fonts, line, small, 500, room), 500, "#FFFFFF", line, fonts.family, opacity=0.8))


def svg(tiles: list[dict[str, Any]], time: str, fonts: Fonts, glyphs: Glyphs) -> str:
    """``tiles``, oldest first: a camera's card (hk_core.notifications.airplay.card) with ``shape``, ``live`` and ``age``."""
    if len(tiles) == 1:
        return one_svg({**tiles[0], "look": "camera"}, fonts, glyphs)
    at = places([t.get("shape") for t in tiles])
    body = ('<defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/>'
            '<stop offset="1" stop-color="#000" stop-opacity=".66"/></linearGradient></defs>')
    for p in at:
        if p.large:                                     # the name's own dark, on the picture's foot
            x, y, w, h = (v * U for v in p.box)
            body += f'<rect x="{x:.2f}" y="{y + h - 84:.2f}" width="{w:.2f}" height="84" fill="url(#d)"/>'
    body += (f'<path transform="scale({U:.8f})" fill="#000000" fill-rule="evenodd" d="M0 0H{SIZE}V{SIZE}H0Z'
             + "".join(_hole(p.box) for p in at) + '"/>')
    body += "".join(_named(t, p, fonts) for t, p in zip(tiles, at, strict=True))
    if len(tiles) == MOST:
        body += _text(24, 54, 34, 700, "#FFFFFF", f"{MOST} Cameras", fonts.family, -0.6)
        body += _text(PT - 24 - fonts.width(time, 26, 600), 53, 26, 600, "#FFFFFF", time, fonts.family, opacity=0.82)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {PT} {PT}">{body}</svg>'
