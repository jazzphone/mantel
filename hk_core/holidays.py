"""THE HOLIDAY CALENDAR, on the host (2027-01-01): which holidays there are, when each falls and how many days away it is.

web/hk/modules/hk-holidays.js is the screens' own; these are its dates, for what a host draws by itself (walk_in.py).
tests/test_hk_core_walk_in.py holds the two in step, every holiday for twelve years. Counted in whole calendar days from
the house's own date, so a clock change never moves the count.
"""
from __future__ import annotations

import calendar
from collections.abc import Callable, Iterable, Mapping
from datetime import date, timedelta
from typing import Any


def _nth(year: int, month: int, weekday: int, n: int) -> date:
    """The n-th ``weekday`` (0 Monday) of a month."""
    first = date(year, month, 1)
    return first + timedelta(days=(weekday - first.weekday()) % 7 + 7 * (n - 1))


def _easter(y: int) -> date:
    """Easter Sunday (the Gregorian computus, Meeus / Jones / Butcher)."""
    a, b, c = y % 19, y // 100, y % 100
    d, e, f = b // 4, b % 4, (b + 8) // 25
    h = (19 * a + b - d - (b - f + 1) // 3 + 15) % 30
    x = (32 + 2 * e + 2 * (c // 4) - h - c % 4) % 7
    m = (a + 11 * h + 22 * x) // 451
    return date(y, (h + x - 7 * m + 114) // 31, (h + x - 7 * m + 114) % 31 + 1)


def _fixed(year: int, month: int, day: int) -> date:
    """A month and day; February 29 is the 28th in other years."""
    return date(year, 2, 28) if (month, day) == (2, 29) and not calendar.isleap(year) else date(year, month, day)


# id -> (its name, its short one, when it falls in a year)
BUILT_IN: dict[str, tuple[str, str, Callable[[int], date]]] = {
    "newyear": ("New Year’s Day", "New Year’s", lambda y: date(y, 1, 1)),
    "valentines": ("Valentine’s Day", "Valentine’s", lambda y: date(y, 2, 14)),
    "easter": ("Easter", "Easter", _easter),
    "mothers": ("Mother’s Day", "Mother’s Day", lambda y: _nth(y, 5, 6, 2)),
    "fathers": ("Father’s Day", "Father’s Day", lambda y: _nth(y, 6, 6, 3)),
    "july4": ("Fourth of July", "The Fourth", lambda y: date(y, 7, 4)),
    "halloween": ("Halloween", "Halloween", lambda y: date(y, 10, 31)),
    "thanksgiving": ("Thanksgiving", "Thanksgiving", lambda y: _nth(y, 11, 3, 4)),
    "christmas": ("Christmas", "Christmas", lambda y: date(y, 12, 25)),
}


def coming(today: date, off: Iterable[str] = (), own: Iterable[Mapping[str, Any]] = (),
           birthdays: Iterable[Mapping[str, Any]] = ()) -> list[dict[str, Any]]:
    """[{id, name, short, date, days}], soonest first: the built-in ones not ``off``, the birthdays (unless ``off`` has
    "birthdays") and dates of your own (one with a year is over once it has passed)."""
    gone, out = set(off), []

    def add(key: str, name: str, short: str, at: Callable[[int], date]) -> None:
        day = at(today.year)
        day = at(today.year + 1) if day < today else day
        if day >= today:
            out.append({"id": key, "name": name, "short": short, "date": day, "days": (day - today).days})
    for key, (name, short, at) in BUILT_IN.items():
        if key not in gone:
            add(key, name, short, at)
    rows = [] if "birthdays" in gone else [("birthday", r) for r in birthdays]
    for kind, r in [*rows, *(("own", r) for r in own)]:
        try:
            name, month, day, year = str(r["name"]).strip(), int(r["month"]), int(r["day"]), r.get("year") if kind == "own" else None
            fixed = date(int(year), month, day) if year is not None else None
            _fixed(2024, month, day)
        except (KeyError, TypeError, ValueError):
            continue
        if name:
            add(f"{kind}:{name.casefold()}", f"{name}’s Birthday" if kind == "birthday" else name, name,
                (lambda y, at=fixed: at) if fixed else (lambda y, m=month, d=day: _fixed(y, m, d)))
    return sorted(out, key=lambda h: h["days"])
