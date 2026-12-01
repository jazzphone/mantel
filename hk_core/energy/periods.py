"""THIS WEEK AND THIS MONTH for the iPhone app's Energy page (its CarPlay page on a HomeView, 2026-11-30, the owner: "Can
you add these?"): the website's Energy page tabs This Week and This Month (web/hk/energy/hk-energy-sums.js ``calc``,
its rings ``periods``), kept to what a HomeView page shows -- each day of the calendar week or month so far, and each
ring so far against a usual day for every day of it, and where it is heading.

The same statistics as today's rings (rings.py ``stats_of``: the whole home's meter and its cost, Home Assistant's
solar, water and gas sources), hourly, from DAYS days before today or the period's first day, whichever is earlier; the
days are the house's own (its time zone), so a day of a time change is 23 or 25 hours.

Pure: a row's start comes from ``start_of(row)``; the week starts on ``week_start`` (0 Sunday ... 6 Saturday), the
person's own calendar's.
"""
from __future__ import annotations

import calendar
from collections.abc import Mapping
from datetime import date, datetime, time, timedelta, tzinfo
from typing import Any

from .rings import DAYS, MAX_RINGS, NAMES, ORDER, _hours

PERIODS = ("week", "month")


def _t0(d: date, tz: tzinfo) -> float:
    return datetime.combine(d, time(), tz).timestamp()


def days_of(kind: str, now: float, tz: tzinfo, week_start: int = 0) -> list[date]:
    """The period's days: the calendar week holding today (from `week_start`), or the month."""
    today = datetime.fromtimestamp(now, tz).date()
    if kind == "week":
        first = today - timedelta(days=((today.weekday() + 1) % 7 - week_start) % 7)
        return [first + timedelta(days=i) for i in range(7)]
    n = calendar.monthrange(today.year, today.month)[1]
    return [today.replace(day=i + 1) for i in range(n)]


def since(kind: str, now: float, tz: tzinfo, week_start: int = 0) -> float:
    """Where the statistics are read from: the period's first day or DAYS days before today, the earlier."""
    today = datetime.fromtimestamp(now, tz).date()
    return min(_t0(days_of(kind, now, tz, week_start)[0], tz), _t0(today - timedelta(days=DAYS), tz))


def period(kind: str, stats: Mapping[str, list[str]], rows: Mapping[str, Any], now: float, tz: tzinfo, start_of: Any,
           week_start: int = 0, units: Mapping[str, str | None] | None = None) -> dict[str, Any]:
    """{period, name, days: [{t, today, values: {ring: v} or None for a day to come}], rings: [{key, name, value, usual,
    heading, by_now, unit}]}: so far, a usual day times the period's days, so far plus a usual day for each day left,
    and the share of the period gone (the white dot)."""
    days = days_of(kind, now, tz, week_start)
    today = datetime.fromtimestamp(now, tz).date()
    edges = [_t0(d, tz) for d in days] + [_t0(days[-1] + timedelta(days=1), tz)]
    t_today = _t0(today, tz)
    t_tomorrow = _t0(today + timedelta(days=1), tz)
    frac = max(0.0, min(1.0, (now - t_today) / max(1.0, t_tomorrow - t_today)))
    i_today = days.index(today)
    by_key: dict[str, dict[float, float]] = {}
    for key in ORDER:
        ids = stats.get(key) or []
        if not ids:
            continue
        hours: dict[float, float] = {}
        for sid in ids:
            for t, v in _hours(rows.get(sid) or [], start_of).items():
                hours[t] = hours.get(t, 0.0) + v
        by_key[key] = hours
    out_days: list[dict[str, Any]] = []
    for i, d in enumerate(days):
        if d > today:
            out_days.append({"t": edges[i], "today": False, "values": None})
            continue
        vals = {key: round(sum(v for t, v in hrs.items() if edges[i] <= t < edges[i + 1]), 3) for key, hrs in by_key.items()}
        out_days.append({"t": edges[i], "today": d == today, "values": vals})
    rings = []
    for key, hrs in by_key.items():
        so_far = sum(v for t, v in hrs.items() if edges[0] <= t < edges[-1])
        totals = []
        for back in range(1, DAYS + 1):
            a, b = _t0(today - timedelta(days=back), tz), _t0(today - timedelta(days=back - 1), tz)
            day = [v for t, v in hrs.items() if a <= t < b]
            if day:
                totals.append(sum(day))
        usual_day = sum(totals) / len(totals) if totals else 0.0
        if usual_day <= 0 and so_far <= 0:
            continue
        left = max(0.0, len(days) - i_today - frac)
        rings.append({"key": key, "name": NAMES[key], "value": round(so_far, 3), "usual": round(usual_day * len(days), 3),
                      "heading": round(so_far + usual_day * left, 3),
                      "by_now": round((i_today + frac) / len(days), 4),
                      "unit": "" if key == "cost" else "kWh" if key in ("energy", "solar") else (units or {}).get(key) or ""})
        if len(rings) >= MAX_RINGS:
            break
    name = "This Week" if kind == "week" else calendar.month_name[today.month]
    return {"period": kind, "name": name, "days": out_days, "rings": rings}
