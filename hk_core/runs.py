"""RUNS FROM A STATE'S HISTORY (the iPhone app's CarPlay Laundry and Vacuum pages, 2026-11-29): a washer's or dryer's loads
and a vacuum's cleanings over the last days, and each day's minutes -- the website's Laundry history row and Vacuums
history cards (web/hk/modules/hk-laundry.js ``loads`` and ``week``, hk-headers-security-vacuum.js), worked out here for a
client that cannot read Home Assistant's history itself.

Pure: a history is ``[(epoch seconds, state), ...]`` oldest first, as ``changes`` reads Home Assistant's
``history/history_during_period`` rows; ``days`` takes the house's time zone.
"""
from __future__ import annotations

from collections.abc import Mapping
from datetime import datetime, timedelta, tzinfo
from typing import Any

from . import laundry as L

GAP = 5 * 60.0              # a pause under five minutes stays inside one run
BLIP = 3 * 60.0             # a run shorter than three minutes is no run
DRYING = frozenset({"drying", "cooling"})
CLEANING = frozenset({"cleaning"})


def _when(row: Mapping[str, Any]) -> float | None:
    for k in ("lu", "lc", "last_updated", "last_changed"):
        v = row.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            return float(v)
        if isinstance(v, str):
            try:
                return datetime.fromisoformat(v.replace("Z", "+00:00")).timestamp()
            except ValueError:
                continue
    return None


def changes(rows: Any) -> list[tuple[float, str]]:
    """Home Assistant's history rows (minimal, compressed or full) as [(epoch seconds, state)], oldest first."""
    out = []
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, Mapping):
            continue
        t, s = _when(row), row.get("s", row.get("state"))
        if t is not None and isinstance(s, str):
            out.append((t, s))
    out.sort(key=lambda x: x[0])
    return out


def _stretches(seq: list[tuple[float, str]], going, now: float) -> list[dict[str, Any]]:
    """Each run of states that ``going`` counts, a pause under GAP inside it, as {start, end, spans: [(state, secs)]}."""
    out: list[dict[str, Any]] = []
    run: dict[str, Any] | None = None
    for i, (t, st) in enumerate(seq):
        t1 = seq[i + 1][0] if i + 1 < len(seq) else now
        if going(st):
            if run is None or t - run["end"] > GAP:
                run = {"start": t, "end": t1, "spans": [], "on": False}
                out.append(run)
            run["end"] = t1
            run["on"] = i + 1 >= len(seq)
            run["spans"].append((st, max(0.0, t1 - t)))
    return [r for r in out if r["end"] - r["start"] >= BLIP]


def laundry_loads(m: Mapping[str, Any], histories: Mapping[str, list[tuple[float, str]]], now: float,
                  power: list[tuple[float, str]] | None = None) -> list[dict[str, Any]]:
    """A machine's loads, newest first: {start, end, minutes, wash, dry (minutes), cycle (its words, where the cycle
    control's history says), kwh (where its power sensor's history says), running}. ``histories`` holds its status's, its
    phase's and its cycle control's history by entity id."""
    sid = m.get("status") or m.get("running")
    if not sid:
        return []
    events = [(t, sid, s) for t, s in histories.get(sid) or []]
    if m.get("phase"):
        events += [(t, m["phase"], s) for t, s in histories.get(m["phase"]) or []]
    events.sort(key=lambda x: x[0])
    cur: dict[str, dict[str, Any]] = {}
    seq: list[tuple[float, str]] = []
    for t, k, s in events:
        cur[k] = {"s": s}
        st = L.state_of(m, cur)
        if not seq or seq[-1][1] != st:
            seq.append((t, st))
    dryer = m.get("kind") == "dryer"
    cycle_h = histories.get(str(m.get("cycle") or "")) or []
    out = []
    for r in _stretches(seq, lambda st: L.runs(st) and st != "delayed", now):
        wash = dry = 0.0
        for st, secs in r["spans"]:
            if st == "paused":
                continue
            if st in DRYING or dryer:
                dry += secs
            else:
                wash += secs
        said = [s for t, s in cycle_h if t <= r["start"] + 60]
        out.append({"start": r["start"], "end": r["end"], "minutes": round((r["end"] - r["start"]) / 60),
                    "wash": round(wash / 60), "dry": round(dry / 60), "cycle": L.choice_word(said[-1]) if said else None,
                    "kwh": kwh(power, r["start"], r["end"]) if power else None, "running": r["on"]})
    return out[::-1]


def kwh(power: list[tuple[float, str]], start: float, end: float) -> float | None:
    """The energy a power sensor (watts, or kW where its values are small) says was used over [start, end], in kWh."""
    pts = []
    for t, s in power:
        try:
            pts.append((t, float(s)))
        except ValueError:
            continue
    if not pts:
        return None
    total, level, at = 0.0, None, start
    for t, w in pts:
        if t <= start:
            level = w
            continue
        if t >= end:
            break
        if level is not None:
            total += level * (t - at)
        level, at = w, t
    if level is not None:
        total += level * (end - at)
    biggest = max(w for _t, w in pts)
    watts = total if biggest > 30 else total * 1000.0          # (a sensor in kW reads a few at most)
    return round(watts / 3600.0 / 1000.0, 2)


def vacuum_runs(history: list[tuple[float, str]], now: float) -> list[dict[str, Any]]:
    """A vacuum's cleanings, newest first: {start, end, minutes, running, finished (went back to its dock after)}."""
    out = []
    for r in _stretches(history, lambda st: st in CLEANING, now):
        after = [s for t, s in history if t >= r["end"]][:2]
        out.append({"start": r["start"], "end": r["end"], "minutes": round((r["end"] - r["start"]) / 60),
                    "running": r["on"], "finished": any(s in ("returning", "docked") for s in after)})
    return out[::-1]


def days(runs: list[Mapping[str, Any]], now: float, zone: tzinfo, n: int = 7,
         parts: tuple[str, ...] = ("minutes",)) -> list[dict[str, Any]]:
    """The last ``n`` days in the house's time, oldest first: {day (YYYY-MM-DD), name ("Today", "Mon"), count (runs begun
    that day), and each of ``parts`` (minutes, shared out over the days a run crossed)}."""
    today = datetime.fromtimestamp(now, zone).replace(hour=0, minute=0, second=0, microsecond=0)
    out = []
    for i in range(n - 1, -1, -1):
        a = today - timedelta(days=i)
        b = a + timedelta(days=1)
        t0, t1 = a.timestamp(), b.timestamp()
        d: dict[str, Any] = {"day": a.strftime("%Y-%m-%d"), "name": "Today" if i == 0 else a.strftime("%a"), "count": 0}
        for p in parts:
            d[p] = 0
        for r in runs:
            if t0 <= r["start"] < t1:
                d["count"] += 1
            over = max(0.0, min(r["end"], t1) - max(r["start"], t0))
            whole = max(1.0, r["end"] - r["start"])
            for p in parts:
                d[p] += round((r.get(p) or 0) * over / whole)
        out.append(d)
    return out
