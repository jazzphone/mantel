"""THE WATER PAGE'S FIXTURES, FROM FLOWPRINT, for the iPhone app (its CarPlay Water page on a HomeView, 2026-11-30, the
owner: "Can you add these?"). The website's hk-water.js finds Flowprint's entities in the registries and its sheets draw
what their attributes say (web/hk/sheets/hk-sheet-water.js, the Water header's Through the Day); this is the same
finding and the same reading for a client that holds neither the registries nor the attributes.

Flowprint's attributes are liters; its states are in the house's unit. Everything this answers is in the house's unit.
Pure: ``entries`` is the entity registry by entity id, ``devices`` the device registry by device id, ``states`` the
store's shape (``{"s": state, "a": attributes}``).
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

PER_LITER = {"gal": 1 / 3.785411784, "m³": 1 / 1000, "L": 1.0}
KINDS = ("shower", "bath", "toilet", "faucet", "appliance", "irrigation", "small", "other")   # hk-water.js ORDER
RECENT = 5


def find(entries: Mapping[str, Mapping[str, Any]], devices: Mapping[str, Mapping[str, Any]]) -> dict[str, Any]:
    """{main, fixtures: [ids], other, checks: [ids], review, now}: Flowprint's entities (hk-water.js ``find``). A fixture's
    Water today hangs off Flowprint's own device; the house's does not."""
    out: dict[str, Any] = {"main": None, "fixtures": [], "other": None, "checks": [], "review": None, "now": None}
    for eid, e in entries.items():
        if not isinstance(e, Mapping) or e.get("platform") != "flowprint" or e.get("hidden_by") or e.get("disabled_by"):
            continue
        key = e.get("translation_key") or ""
        dev = devices.get(e.get("device_id") or "") or {}
        if key == "water_today":
            if dev.get("via_device_id"):
                out["fixtures"].append(eid)
            else:
                out["main"] = eid
        elif key == "other_water_today":
            out["other"] = eid
        elif key.startswith("leak_"):
            out["checks"].append(eid)
        elif key == "to_review":
            out["review"] = eid
        elif key == "running_now":
            out["now"] = eid
    out["fixtures"].sort()
    out["checks"].sort()
    return out


def per_liter(attrs: Mapping[str, Any]) -> tuple[float, str]:
    """(the factor from liters to the sensor's unit, that unit)."""
    u = attrs.get("unit_of_measurement")
    return (PER_LITER[u], u) if u in PER_LITER else (1.0, "L")


def _num(v: Any) -> float | None:
    if isinstance(v, bool):
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f else None


def _amt(liters: Any, k: float) -> float | None:
    n = _num(liters)
    return None if n is None else round(n * k, 2)


def words(eid: str, attrs: Mapping[str, Any], entry: Mapping[str, Any] | None,
          devices: Mapping[str, Mapping[str, Any]]) -> dict[str, str]:
    """A fixture's own words (hk-water.js ``fixture``): its device's name, the room it says, and the name with the room
    off its front."""
    dev = devices.get((entry or {}).get("device_id") or "") or {}
    name = str(dev.get("name_by_user") or dev.get("name") or attrs.get("friendly_name") or eid)
    if not (dev.get("name_by_user") or dev.get("name")) and name.lower().endswith(" water today"):
        name = name[: -len(" water today")]
    room = str(attrs.get("room") or "")
    short = name[len(room) + 1:] if room and name.lower().startswith(room.lower() + " ") else name
    return {"name": name, "short": short or name, "room": room, "kind": str(attrs.get("kind") or "other")}


def fixture(eid: str, states: Mapping[str, Any], entries: Mapping[str, Any], devices: Mapping[str, Any]) -> dict[str, Any] | None:
    """One fixture's page (the website's fixture sheet): today, its uses, the week day by day (today last), a usual use
    and its last few uses."""
    st = states.get(eid)
    if not st or st.get("s") in (None, "unavailable", "unknown"):
        return None
    a = st.get("a") or {}
    k, unit = per_liter(a)
    u = a.get("usual")
    usual: Mapping[str, Any] = u if isinstance(u, Mapping) else {}
    recent = [r for r in (a.get("recent") or []) if isinstance(r, Mapping)][:RECENT]
    return {"entity_id": eid, **words(eid, a, entries.get(eid), devices), "fixture_id": a.get("fixture_id"),
            "today": _num(st.get("s")) or 0.0, "unit": unit, "uses": int(_num(a.get("uses_today")) or 0),
            "week": [_amt(x, k) or 0.0 for x in (a.get("week") or [])][-7:],
            "usual": {"amount": _amt(usual.get("liters"), k), "duration_s": _num(usual.get("duration_s")),
                      "flow": _amt(usual.get("flow_lpm"), k), "hot": usual.get("hot") if isinstance(usual.get("hot"), str) else None},
            "recent": [{"start": r.get("start"), "duration_s": _num(r.get("duration_s")), "amount": _amt(r.get("liters"), k)}
                       for r in recent],
            "teaching": bool(a.get("teaching"))}


def page(found: Mapping[str, Any], states: Mapping[str, Any], entries: Mapping[str, Any], devices: Mapping[str, Any],
         may: set[str]) -> dict[str, Any] | None:
    """The Water page's Flowprint part, of what the person may view; None without Flowprint's house total.

    day       the house today: its total, its uses, a usual day, each hour by kind, and Where It Went (each fixture's
              liters today, biggest first, its entity where it is one of the person's)
    fixtures  each fixture as ``fixture`` says, A to Z by room and name
    review    how many uses wait to be named, and how many fixtures a room said it had that aren't found yet
    now       what the water running now is (Running Now): its words, running or not, since when, its label
    """
    main = found.get("main")
    st = states.get(main) if main in may else None
    if not st:
        return None
    a = st.get("a") or {}
    k, unit = per_liter(a)
    mine = [f for f in found.get("fixtures") or [] if f in may]
    by_fid = {}
    for f in mine:
        fid = ((states.get(f) or {}).get("a") or {}).get("fixture_id")
        if fid is not None:
            by_fid[str(fid)] = f
    rows = [r for r in (a.get("fixtures") or []) if isinstance(r, Mapping)]
    rows.sort(key=lambda r: -(_num(r.get("liters")) or 0.0))
    other = found.get("other") if found.get("other") in may else None
    where: list[dict[str, Any]] = [{"name": str(r.get("name") or ""), "kind": str(r.get("kind") or "other"), "amount": _amt(r.get("liters"), k) or 0.0,
              "uses": int(_num(r.get("uses")) or 0),
              "entity_id": by_fid.get(str(r.get("fixture_id"))) if r.get("fixture_id") is not None else other}
             for r in rows]
    hours = []
    for h in (a.get("hours") or [])[:24]:
        h = h if isinstance(h, Mapping) else {}
        hours.append({kd: _amt(h.get(kd), k) for kd in KINDS if _num(h.get(kd))})
    day = {"entity_id": main, "today": _num(st.get("s")) or 0.0, "unit": unit, "uses": sum(w["uses"] for w in where),
           "usual": _amt(a.get("usual_day_liters"), k), "hours": hours, "where": where}
    fixtures = [x for x in (fixture(f, states, entries, devices) for f in mine) if x]
    fixtures.sort(key=lambda x: (x["room"].lower() or "~", x["name"].lower()))
    rid, nid = found.get("review"), found.get("now")
    rv = states.get(rid) if isinstance(rid, str) and rid in may else None
    review = None
    if rv:
        nf = (rv.get("a") or {}).get("not_found")
        review = {"entity_id": found["review"], "count": int(_num(rv.get("s")) or 0),
                  "not_found": len(nf) if isinstance(nf, list) else 0}
    nw = states.get(nid) if isinstance(nid, str) and nid in may else None
    now = None
    if nw:
        na = nw.get("a") or {}
        now = {"entity_id": found["now"], "state": nw.get("s"), "running": bool(na.get("running")), "since": na.get("since"),
               "label": na.get("label")}
    return {"day": day, "fixtures": fixtures, "review": review, "now": now}
