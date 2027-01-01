"""WALK-IN SLIDES ON AIRPLAY SCREENS (2027-01-01, the owner: "things like energy rings, weather...days until screensaver
slides ... how will we do this without disturbing the user from using it"), the decision in plain data.

An Apple HomeView shows its own face, and nothing says whether someone is touching it. The one moment nobody can be is when
somebody walks into a room that was empty, so a slide comes up then, for some seconds, and never while people are about.
This module says

    setting(v)                      ``live_tv.slides`` as saved: {screen id: which slides, whose sensor, how often, its hours}
    Room.seen(state, now)           whether this state of its sensor is somebody walking into an empty room
    open_now(one, when)             whether a screen's hours have it now
    turn(slides, last, shown)       the slides in the order to try them: the one the house saw longest ago first
    sensors(house), suggested(..)   the sensors that see people, and the one for a screen by its room's name
    weather(..), days(..), energy(..)   what each slide says, or None: it has nothing to say (the next one's turn)

and the host reads, draws and plays them (Mantel: features/airplay_slides.py, cameras/slide_card.py).
"""
from __future__ import annotations

import re
from collections.abc import Iterable, Mapping, Sequence
from datetime import date, datetime, timedelta
from typing import Any

from .holidays import coming
from .house import House, area_of
from .notifications.dnd import hhmm
from .notifications.tv import clean, clock

SCREEN = re.compile(r"^s[0-9a-f]{12}$")          # cameras/airplay_out/screens.py's ids
SENSOR = re.compile(r"^binary_sensor\.[a-z0-9_]{1,200}$")
SCREENS_MAX = 32
SLIDES = ("weather", "days", "energy")
EVERY, SECONDS = (5, 10, 15, 30, 60), (10, 15, 20, 30)
DEFAULTS: dict[str, Any] = {"on": False, "slides": list(SLIDES), "sensor": "", "every": 15, "seconds": 15,
                            "from": "07:30", "to": "21:30"}
EMPTY_S = 120                 # a room is empty once its sensor has seen nobody this long
CLOSED_S = 3600               # a slide closed by hand: none there for this long
SEES = ("occupancy", "presence", "motion")       # the device classes that see people, the surest first
DAYS_AHEAD = 60
WET = {"rainy": "Rain", "pouring": "Rain", "lightning-rainy": "Storms", "lightning": "Storms", "snowy": "Snow",
       "snowy-rainy": "Sleet", "hail": "Hail"}
SKIES = {"clear-night": ("moon", "Clear"), "sunny": ("sun", "Sunny"), "cloudy": ("cloud", "Cloudy"), "fog": ("fog", "Foggy"),
         "partlycloudy": ("part", "Partly Cloudy"), "windy": ("wind", "Windy"), "windy-variant": ("wind", "Windy"),
         "rainy": ("rain", "Rain"), "pouring": ("rain", "Heavy Rain"), "snowy": ("snow", "Snow"), "hail": ("snow", "Hail"),
         "snowy-rainy": ("snow", "Sleet"), "lightning": ("storm", "Storms"), "lightning-rainy": ("storm", "Storms")}


class Invalid(ValueError):
    """A setting that can't be used; ``args[0]`` is the field."""


# -- the setting -----------------------------------------------------------------------------------------------------
def one(v: Any) -> dict[str, Any]:
    """One screen's, whole."""
    if not isinstance(v, Mapping) or set(v) - set(DEFAULTS):
        raise Invalid("slides")
    out = {**DEFAULTS, "slides": list(SLIDES), **v}
    if not isinstance(out["on"], bool):
        raise Invalid("on")
    if not isinstance(out["slides"], list) or any(s not in SLIDES for s in out["slides"]):
        raise Invalid("slides")
    out["slides"] = [s for s in SLIDES if s in out["slides"]]
    if out["sensor"] != "" and not (isinstance(out["sensor"], str) and SENSOR.match(out["sensor"])):
        raise Invalid("sensor")
    for k, choices in (("every", EVERY), ("seconds", SECONDS)):
        if isinstance(out[k], bool) or out[k] not in choices:
            raise Invalid(k)
    for k in ("from", "to"):
        out[k] = hhmm(out[k])
        if out[k] is None:
            raise Invalid(k)
    if out["on"] and not out["sensor"]:
        raise Invalid("sensor")
    if out["on"] and not out["slides"]:
        raise Invalid("slides")
    return out


def setting(v: Any) -> dict[str, dict[str, Any]]:
    if not isinstance(v, Mapping) or len(v) > SCREENS_MAX or not all(isinstance(s, str) and SCREEN.match(s) for s in v):
        raise Invalid("slides")
    return {sid: one(x) for sid, x in v.items()}


# -- when ------------------------------------------------------------------------------------------------------------
class Room:
    """A room as its sensor sees it. One that can't be read says nothing about who is there: it starts over."""

    def __init__(self) -> None:
        self.empty_since: float | None = None

    def seen(self, state: Any, now: float) -> bool:
        """``state`` as it is now (seconds ``now``, a clock that only goes on): somebody just walked in."""
        since = self.empty_since
        if state == "off":
            if since is None:
                self.empty_since = now
            return False
        self.empty_since = None
        return state == "on" and since is not None and now - since >= EMPTY_S


def open_now(one: Mapping[str, Any], when: datetime) -> bool:
    """From its first hour to its last (past midnight too; the same hour twice is all day)."""
    now, a, b = when.strftime("%H:%M"), one["from"], one["to"]
    return a == b or (a <= now < b if a < b else now >= a or now < b)


def turn(slides: Sequence[str], last: str | None, shown: Sequence[str] = ()) -> list[str]:
    """``shown``: what the house's screens showed, the latest last. The one shown longest ago anywhere comes first (one
    never shown before all), and the one this screen showed ``last`` comes last. One turn for the house (2027-01-01, the
    owner: "I've found myself seeing the same walk in slides on the homeviews"): with a turn for each screen they ran in
    step, and somebody walking through the house met the same slide in every room."""
    return sorted(slides, key=lambda s: (s == last, shown.index(s) if s in shown else -1))


# -- whose sensor ----------------------------------------------------------------------------------------------------
def sensors(house: House) -> list[dict[str, Any]]:
    """Every sensor that sees people: {entity, name, room, kind}, by name."""
    out = []
    for st in house.states("binary_sensor"):
        kind = st.attributes.get("device_class")
        ent = house.entity(st.entity_id)
        if kind not in SEES or (ent is not None and (ent.hidden or ent.disabled)):
            continue
        area = area_of(house, ent)
        out.append({"entity": st.entity_id, "name": clean(st.name), "room": (house.area_name(area) if area else None) or "",
                    "kind": kind, "own": ent is None or not ent.device_id})
    return sorted(out, key=lambda s: (s["name"].casefold(), s["entity"]))


def suggested(screen: str, found: Iterable[Mapping[str, Any]]) -> str | None:
    """The sensor for the room a screen is named for ("Den HomeView"): one that says occupancy before one that says motion,
    and one the house made of several (no device of its own) before one of them."""
    room = re.sub(r"\s*(apple\s*)?(homeview|home\s*view|tv|airplay|display|screen)s?\s*$", "", screen, flags=re.I).strip().casefold()
    if not room:
        return None
    word = re.compile(rf"(?<!\w){re.escape(room)}(?!\w)")
    mine = [s for s in found if s["room"].casefold() == room or (not s["room"] and word.search(s["name"].casefold()))]
    mine.sort(key=lambda s: (SEES.index(s["kind"]), not s["own"], len(s["name"]), s["entity"]))
    return mine[0]["entity"] if mine else None


# -- what they say ---------------------------------------------------------------------------------------------------
def _number(v: Any) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f and abs(f) < 1e9 else None


def _degrees(v: Any) -> str | None:
    n = _number(v)
    return None if n is None else f"{round(n)}°"


def _hour(when: datetime) -> str:
    return {0: "Midnight", 12: "Noon"}.get(when.hour) or clock(when.replace(minute=0)).replace(":00", "")


def _at(row: Mapping[str, Any], tz: Any) -> datetime | None:
    try:
        when = datetime.fromisoformat(str(row.get("datetime")).replace("Z", "+00:00"))
    except ValueError:
        return None
    return when.astimezone(tz) if when.tzinfo else when.replace(tzinfo=tz)


def _sky(condition: Any, light: bool) -> tuple[str, str] | None:
    got = SKIES.get(str(condition))
    if got is None:
        return None
    return {"sun": "moon", "part": "partnight"}.get(got[0], got[0]) if not light else got[0], \
        "Clear" if got[0] == "sun" and not light else got[1]


def _daylight(sun: Mapping[str, Any] | None, now: datetime, when: datetime) -> bool:
    """Whether it is light at ``when`` (within a day of now), by the sun's next rise and set."""
    def read(k: str) -> datetime | None:
        try:
            return datetime.fromisoformat(str(((sun or {}).get("attributes") or {}).get(k)))
        except ValueError:
            return None
    rise, down = read("next_rising"), read("next_setting")
    if rise is None or down is None:
        return 7 <= when.hour < 19
    return when < down or when >= rise if down < rise else rise <= when < down


def _wet_note(condition: Any, hours: list[tuple[datetime, Mapping[str, Any]]]) -> str:
    """The next twelve hours' rain or snow: when it starts, or when what falls now is over."""
    def wet(r: Mapping[str, Any]) -> str | None:
        kind, chance = WET.get(str(r.get("condition"))), _number(r.get("precipitation_probability"))
        return kind if kind and (chance is None or chance >= 40) else None
    falling = WET.get(str(condition))
    for when, r in hours[:12]:
        kind = wet(r)
        if falling and not kind:
            return f"{falling} until {_hour(when)}"
        if not falling and kind:
            return f"{kind} from {_hour(when)}"
    return f"{falling} all day" if falling and hours else ""


def weather(state: Mapping[str, Any] | None, daily: Iterable[Mapping[str, Any]], hourly: Iterable[Mapping[str, Any]],
            sun: Mapping[str, Any] | None, now: datetime) -> dict[str, Any] | None:
    """``state``: {"state", "attributes"} of the house's weather; ``now``: the house's own time."""
    a = (state or {}).get("attributes") or {}
    temp, sky = _degrees(a.get("temperature")), _sky((state or {}).get("state"), _daylight(sun, now, now))
    if temp is None or sky is None:
        return None
    today = next((r for r in daily if (at := _at(r, now.tzinfo)) is not None and at.date() == now.date()), {})
    here, high, low = _number(a["temperature"]), _number(today.get("temperature")), _number(today.get("templow"))
    parts = [f"High {_degrees(max(high, here or high))}" if high is not None else "",
             f"low {_degrees(min(low, here if here is not None else low))}" if low is not None else ""]
    span = ", ".join(p for p in parts if p)
    ahead = sorted(((at, r) for r in hourly if (at := _at(r, now.tzinfo)) is not None and at > now), key=lambda x: x[0])
    hours = []
    for at, r in ahead:
        look, warm = _sky(r.get("condition"), _daylight(sun, now, at)), _degrees(r.get("temperature"))
        if at.hour % 3 == 0 and look and warm and len(hours) < 4:
            hours.append({"at": _hour(at), "sky": look[0], "temp": warm})
    return {"slide": "weather", "title": "Weather", "time": clock(now), "temp": temp, "sky": sky[0], "words": sky[1],
            "span": span[:1].upper() + span[1:], "note": _wet_note((state or {}).get("state"), ahead),
            "hours": hours if len(hours) == 4 else []}


def _has(title: str, words: Iterable[Any]) -> bool:
    return any(isinstance(w, str) and w and w.casefold() in title.casefold() for w in words)


def _events(rows: Iterable[Mapping[str, Any]], calendar: Mapping[str, Any], today: date) -> list[dict[str, Any]]:
    """The calendars' events that count down: with Countdowns' words, the ones whose title has one; else, as the
    screensaver's Countdown, the all-day ones two or more days away (never a meal or a chore, or one kept off the
    Calendar page)."""
    told = calendar.get("countdowns") or {}
    words, out = told.get("words") or [], []
    apart = [w for k in ("meal_words", "chore_words", "off_main") for w in calendar.get(k) or []]
    for ev in rows:
        title, start = clean(ev.get("summary")), str(ev.get("start") or "")
        try:
            day = date.fromisoformat(start[:10])
        except ValueError:
            continue
        n = (day - today).days
        if title and (_has(title, words) and 0 <= n <= told.get("days", 120) if words
                      else "T" not in start and 2 <= n <= DAYS_AHEAD and not _has(title, apart)):
            out.append({"name": title, "date": day, "days": n})
    return out


def days(rows: Iterable[Mapping[str, Any]], settings: Mapping[str, Any], now: datetime) -> dict[str, Any] | None:
    """The next thing to count down to and the one after it: the screensaver's holidays, birthdays and dates of your own
    (its Holidays options), and the calendars' events. ``settings``: the house's, as its screens read them."""
    saver = (settings.get("look") or {}).get("saver") or {}
    today = now.date()
    dates = coming(today, off=saver.get("holiday_off") or [], own=saver.get("holiday_own") or [],
                   birthdays=(settings.get("sky") or {}).get("birthdays") or [])
    dates = [d for d in dates if d["days"] <= (saver.get("holiday_days") or DAYS_AHEAD)]
    for ev in _events(rows, settings.get("calendar") or {}, today):
        if not any(d["date"] == ev["date"] and (_has(ev["name"], [d["name"], d["short"]]) or _has(d["name"], [ev["name"]]))
                   for d in dates):
            dates.append({**ev, "short": ev["name"]})
    dates.sort(key=lambda d: d["days"])
    if not dates:
        return None

    def count(n: int) -> str:
        return {0: "Today", 1: "Tomorrow"}.get(n) or f"{n} days"
    first = dates[0]
    then = next((d for d in dates[1:] if d["name"] != first["name"]), None)
    return {"slide": "days", "title": "Days Until", "time": clock(now), "count": count(first["days"]), "name": first["name"],
            "date": f"{first['date']:%A, %B} {first['date'].day}",
            "then": {"name": then["name"], "count": count(then["days"])} if then else None}


def _amount(ring: Mapping[str, Any]) -> str:
    v = float(ring["value"])
    if ring["key"] == "cost":
        return f"${v:,.2f}"
    return f"{v:,.1f}" if abs(v) < 10 else f"{v:,.0f}"


def energy(rings: Sequence[Mapping[str, Any]], battery: Any, now: datetime) -> dict[str, Any] | None:
    """Today's rings (hk_core.energy.rings) against a usual day; the line under them, against a usual day by now."""
    rows = [{"key": r["key"], "name": r["name"], "amount": _amount(r), "unit": str(r.get("unit") or ""),
             "share": max(0.0, float(r["value"])) / r["usual"] if r.get("usual") else 0.0, "by_now": r.get("by_now")}
            for r in rings]
    if not any(r["share"] > 0 for r in rows):
        return None
    lead, note, tone = rings[0], "", "plain"
    usual = float(lead.get("usual") or 0) * float(lead.get("by_now") or 0)
    if usual > 0 and (lead.get("by_now") or 0) >= 0.15:         # (the first hours say little of a day)
        off = round(100 * (float(lead["value"]) / usual - 1))
        note, tone = ("About the usual", "plain") if abs(off) < 3 else \
            (f"{abs(off)}% {'more' if off > 0 else 'less'} than usual", "more" if off > 0 else "less")
    full = _number(battery)
    return {"slide": "energy", "title": "Energy Today", "time": clock(now), "rings": rows, "note": note, "tone": tone,
            "line": f"House battery {round(full)}%" if full is not None and 0 <= full <= 100 else ""}


def window(now: datetime, calendar: Mapping[str, Any]) -> tuple[datetime, datetime]:
    """The days whose events ``days`` reads."""
    told = calendar.get("countdowns") or {}
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=(told.get("days", 120) if told.get("words") else DAYS_AHEAD) + 1)
