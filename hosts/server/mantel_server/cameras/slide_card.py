"""A WALK-IN SLIDE, drawn square for an Apple HomeView (2027-01-01): Weather, Days Until and Energy Today, as SVG.

hk_core.walk_in says what each says (``weather``, ``days``, ``energy``); this draws it on alert_card.py's 544 point square,
with its edges, type and time of day: black, one left edge, the one thing to read from across the room the largest, and what
stands beside it under a hairline. The weather's pictures are drawn here: several colors each, which no glyph file has.
"""
from __future__ import annotations

import math
from typing import Any

from hk_core.notifications import tv as TV

from .alert_card import LEFT, PT, RIGHT, ROOM, SIZE, TOP, _right
from .tv_card import Fonts, _fit, _text

COLORS = {"energy": "#FF9F0A", "cost": "#30D158", "solar": "#FFD60A", "water": "#64D2FF", "gas": "#FF6B3D"}
TONES = {"less": "#30D158", "more": "#FF9F0A", "plain": "#FFFFFF"}
BLUE = "#64D2FF"
RING, GAP, RADIUS = 23, 3, 121                  # a ring's width, what stands between two, the largest one's radius

CLOUD = '<path d="M28 78a19 19 0 0 1 1-38 27 27 0 0 1 51-5 22 22 0 0 1 3 43z" fill="#FFFFFF"/>'
DROPS = '<path d="M36 87l-5 11M55 87l-5 11M74 87l-5 11" stroke="#5AC8FA" stroke-width="5.5" stroke-linecap="round"/>'


def _sun(x: float, y: float, r: float) -> str:
    rays = "".join(f'<rect x="{x - 2.6}" y="{y - r * 1.85:.2f}" width="5.2" height="{r * .5}" rx="2.6" transform="rotate({i * 45} {x} {y})"/>'
                   for i in range(8))
    return f'<g fill="#FFD60A"><circle cx="{x}" cy="{y}" r="{r}"/>{rays}</g>'


def _moon(x: float, y: float, s: float) -> str:
    return (f'<path transform="translate({x} {y}) scale({s})" fill="#FFE8A3" '
            'd="M8 -26A27 27 0 1 0 26 9A22 22 0 0 1 8 -26z"/>')


SKY = {
    "sun": _sun(55, 52, 21), "moon": _moon(55, 52, 1.1), "part": _sun(74, 34, 16) + CLOUD, "partnight": _moon(76, 32, 0.8) + CLOUD,
    "cloud": CLOUD, "rain": CLOUD + DROPS,
    "snow": CLOUD + "".join(f'<circle cx="{x}" cy="{y}" r="4" fill="#CFEBFF"/>' for x, y in ((35, 90), (55, 97), (75, 90))),
    "storm": CLOUD + '<path d="M58 68L44 88h10l-5 15 18-22H56l7-13z" fill="#FFD60A" stroke="#000000" stroke-width="2.5"/>',
    "fog": CLOUD + '<path d="M26 89h58M36 99h38" stroke="#AEAEB2" stroke-width="5.5" stroke-linecap="round"/>',
    "wind": ('<path d="M16 42h48a12 12 0 1 0-12-12M16 58h66a13 13 0 1 1-13 13M16 74h34a10 10 0 1 1-10 10" fill="none" '
             'stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round"/>'),
}


def _sky(name: str, x: float, y: float, px: float) -> str:
    return f'<g transform="translate({x:.1f} {y:.1f}) scale({px / 110:.4f})">{SKY.get(name, CLOUD)}</g>'


def _line(y: float) -> str:
    return f'<rect x="{LEFT}" y="{y}" width="{ROOM}" height="1" fill="#FFFFFF" fill-opacity=".18"/>'


class _Pen:
    def __init__(self, fonts: Fonts) -> None:
        self.fonts = fonts

    def at(self, x: float, y: float, size: float, weight: int, words: str, room: float | None = None, color: str = "#FFFFFF",
           opacity: float = 1, track: float = 0) -> str:
        """Words from ``x``, smaller when they don't fit ``room``, and cut short when they still don't."""
        room = ROOM if room is None else room
        size, whole = _fit(self.fonts, words, size, weight, room, track), words
        while words and self.fonts.width(words, size, weight, track) > room + 1:
            whole = whole[:-1].rstrip(" ,.;:-")
            words = whole and whole + "…"
        return _text(x, y, size, weight, color, words, self.fonts.family, track, opacity=opacity)

    def to(self, x: float, y: float, size: float, weight: int, words: str, opacity: float = 1) -> str:
        return _text(x - self.fonts.width(words, size, weight), y, size, weight, "#FFFFFF", words, self.fonts.family, opacity=opacity)

    def mid(self, x: float, y: float, size: float, weight: int, words: str, opacity: float = 1) -> str:
        return self.to(x + self.fonts.width(words, size, weight) / 2, y, size, weight, words, opacity)


def _weather(card: dict[str, Any], pen: _Pen) -> str:
    low = 0 if card["hours"] else 60                       # with no hours ahead, the rest stands lower
    body = _sky(card["sky"], LEFT - 12, TOP - 20, 128)
    size = 118
    edge = LEFT + pen.fonts.width(card["temp"], size, 700, -5) + 22
    body += pen.at(LEFT - 6, 273 + low, size, 700, card["temp"], track=-5)
    body += pen.at(edge, 220 + low, 34, 600, card["words"], PT - RIGHT - edge)
    if card["span"]:
        body += pen.at(edge, 259 + low, 28, 500, card["span"], PT - RIGHT - edge, opacity=0.78)
    if card["note"]:
        body += pen.at(LEFT, 333 + low, 27, 600, card["note"], color=BLUE)
    if not card["hours"]:
        return body
    body += _line(362)
    for i, h in enumerate(card["hours"]):
        x = LEFT + ROOM * (2 * i + 1) / 8
        body += pen.mid(x, 403, 22, 500, h["at"], 0.78) + _sky(h["sky"], x - 30, 410, 60) + pen.mid(x + 3, 501, 27, 600, h["temp"])
    return body


def _days(card: dict[str, Any], pen: _Pen) -> str:
    body = ('<defs><radialGradient id="a" cx=".78" cy=".14" r=".62"><stop offset="0" stop-color="#274D7A"/>'
            '<stop offset="1" stop-color="#274D7A" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="b" cx=".1" cy="1.05" r=".6"><stop offset="0" stop-color="#6B2F57"/>'
            '<stop offset="1" stop-color="#6B2F57" stop-opacity="0"/></radialGradient></defs>'
            + "".join(f'<rect width="{PT}" height="{PT}" fill="{f}"/>' for f in ("#0A0D18", "url(#a)", "url(#b)")))
    body += pen.at(LEFT, TOP + 22, 30, 600, "Coming Up", opacity=0.82)
    number, _, unit = card["count"].partition(" ")
    if unit:
        after = pen.fonts.width(unit, 46, 700, -1) + 8
        size = min(224.0, 224 * (ROOM - after) / pen.fonts.width(number, 224, 700, -10))
        track = -10 * size / 224
        body += pen.at(LEFT - 9, 310, size, 700, number, ROOM + 20, track=track)
        body += pen.at(LEFT + pen.fonts.width(number, size, 700, track) + 8, 310, 46, 700, unit, track=-1)
    else:                                                    # Today, Tomorrow
        body += pen.at(LEFT - 5, 300, 130, 700, number, track=-4)
    body += pen.at(LEFT - 2, 381, 50, 700, card["name"], track=-1.2)
    body += pen.at(LEFT, 422, 27, 500, card["date"], opacity=0.78)
    if card["then"]:
        wide = pen.fonts.width(card["then"]["count"], 25, 600)
        body += _line(448) + pen.at(LEFT, 493, 25, 600, card["then"]["name"], (ROOM - wide - 24) * 0.94)      # (small type sets a little wider than it measures)
        body += pen.to(PT - RIGHT, 493, 25, 600, card["then"]["count"], 0.78)
    return body


def _arc(r: float, share: float, color: str, extra: str = "") -> str:
    """From the top, clockwise; ``share`` of the circle, under a whole one."""
    a = 2 * math.pi * min(share, 0.9999)
    x, y = r * math.sin(a), -r * math.cos(a)
    return (f'<path d="M0 {-r}A{r} {r} 0 {int(a > math.pi)} 1 {x:.3f} {y:.3f}" fill="none" stroke="{color}" stroke-width="{RING}" '
            f'stroke-linecap="round"{extra}/>')


def _ring(r: float, ring: dict[str, Any]) -> str:
    """Today against a usual day: a second lap past it, over its own shadow; a white dot where a usual day is by now."""
    color, share = COLORS.get(ring["key"], "#FFFFFF"), ring["share"]
    out = f'<circle r="{r}" fill="none" stroke="{color}" stroke-opacity=".22" stroke-width="{RING}"/>'
    if share >= 1:
        out += f'<circle r="{r}" fill="none" stroke="{color}" stroke-width="{RING}"/>'
        lap = min(share - 1, 0.97)
        a = 2 * math.pi * lap
        out += (f'<circle cx="{r * math.sin(a + 5 / r):.3f}" cy="{-r * math.cos(a + 5 / r):.3f}" r="{RING / 2}" fill="#000000" '
                'fill-opacity=".45"/>' + _arc(r, lap, color))
    elif share > 0.004:
        out += _arc(r, share, color)
    if ring.get("by_now"):
        a = 2 * math.pi * ring["by_now"]
        out += f'<circle cx="{r * math.sin(a):.3f}" cy="{-r * math.cos(a):.3f}" r="4.5" fill="#FFFFFF" stroke="#000000" stroke-opacity=".5"/>'
    return out


def _energy(card: dict[str, Any], pen: _Pen) -> str:
    rings = card["rings"]
    body = pen.at(LEFT - 1, TOP + 30, 38, 700, card["title"], 290, track=-0.6)
    left, top = LEFT + RADIUS + RING / 2, 247
    body += f'<g transform="translate({left} {top})">' + "".join(
        _ring(RADIUS - i * (RING + GAP), r) for i, r in enumerate(rings)) + "</g>"
    edge, step = 350, 61
    y = top - step * (len(rings) - 1) / 2
    for r in rings:
        body += f'<circle cx="{edge - 16}" cy="{y - 15}" r="6.5" fill="{COLORS.get(r["key"], "#FFFFFF")}"/>'
        body += pen.at(edge, y - 7, 21, 500, r["name"], PT - RIGHT - edge, opacity=0.78)
        body += pen.at(edge, y + 20, 27, 700, f'{r["amount"]} {r["unit"]}'.strip(), PT - RIGHT - edge)
        y += step
    foot = [w for w in (card["note"], card["line"]) if w]
    if foot:
        body += _line(412)
    if card["note"]:
        body += pen.at(LEFT, 465, 34, 700, card["note"], color=TONES[card["tone"]], track=-0.5)
    if card["line"]:
        body += pen.at(LEFT, 502 if card["note"] else 462, 25, 500, card["line"], opacity=0.78)
    return body


DRAW = {"weather": _weather, "days": _days, "energy": _energy}


def _clean(v: Any) -> Any:
    if isinstance(v, str):
        return TV.clean(v)
    if isinstance(v, dict):
        return {k: _clean(x) for k, x in v.items()}
    return [_clean(x) for x in v] if isinstance(v, list) else v


def svg(card: dict[str, Any], fonts: Fonts, _glyphs: Any = None) -> str:
    card = _clean(card)
    body = DRAW[card["slide"]](card, _Pen(fonts)) + _right(fonts, card["time"], TOP + 22, 30, 0.82)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {PT} {PT}">'
            f'<rect width="{PT}" height="{PT}" fill="#000000"/>{body}</svg>')
