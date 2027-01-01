"""Notifications (Settings -> Notifications) and the AirPlay screens that show them: read, add, change, remove, test.

Every change is that page's own save (``hk_notify/*``, dispatch.save; pages/feature_pages.py checks it). Its document,
``house/mantel_features``, holds every feature's settings and is not one settings_restore takes, so a change's undo is
one of these tools with what was there before (``_undo``). A test really sends, so it is planned first: the plan says
which screens would show it, which would be left alone and why, and its sound (AirplayAlerts.would).
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from hk_core import walk_in as WI
from hk_core.notifications import airplay as NA
from hk_core.notifications import rules
from hk_core.notifications.airplay import SCREENS_MAX
from hk_core.notifications.const import ITEM_FIELDS

from ..dispatch import ToolError, change, read, save
from . import NO_ROUTE_SAVE, Tool

# a field an older notification doesn't have, as its save takes it (the rest take None)
UNSET = {"exclude": [], "pairs": [], "airplay": [], "only": "always", "cooldown": 0, "title": "", "message": "",
         "important": False, "snap": False, "tv": False, "tap": "sheet"}
# fields only some notifications have (settings.apply_item refuses them on any other)
ONLY_FOR = {"exclude": lambda it: bool(it.get("category")), "pairs": lambda it: it.get("category") == "cameras",
            "allday": lambda it: it.get("category") == "calendars"}


async def _page(caller) -> dict:
    got = await read(caller, {"type": "hk_notify/settings/get"})
    if not isinstance(got, dict) or not got.get("configured"):
        raise ToolError("not_set_up", "Notifications are off on this Mantel (Mantel Settings → Notifications)")
    return got


def _item(page: dict, iid: Any) -> dict:
    it = next((i for i in page["items"] if i["id"] == iid), None)
    if it is None:
        raise ToolError("not_found", "no notification with that id (notifications_list lists them)", {"item": "choice"})
    return it


def _value(it: dict, k: str) -> Any:
    v = it.get(k)
    return UNSET.get(k) if v is None else v


def _fields(it: dict) -> dict[str, Any]:
    """What a notification_save would take to make it as it is."""
    return {k: _value(it, k) for k in ITEM_FIELDS
            if k not in ("entity", "category") and ONLY_FOR.get(k, lambda _i: True)(it)}


def _undo(before: dict | None, after: dict | None) -> dict | None:
    """The call that puts back what was there before."""
    if before is None:
        return {"tool": "notification_remove", "item": after["id"]} if after else None
    if after is None:
        what = {"category": before["category"]} if before.get("category") else {"entity": before["entity"]}
        return {"tool": "notification_save", **what, "changes": _fields(before), "note": "it comes back with a new id"}
    was = {**_fields(before), **({"entity": before["entity"]} if before.get("entity") else {})}
    now = {**_fields(after), **({"entity": after["entity"]} if after.get("entity") else {})}
    old = {k: v for k, v in was.items() if v != now.get(k)}
    return {"tool": "notification_save", "item": before["id"], "changes": old} if old else None


def _screens(caller) -> dict[str, str]:
    """The paired AirPlay screens: id -> name."""
    store = caller.app.get("airplay_screens")
    return {} if store is None else {s["id"]: s["name"] for s in store.listed()}


def _brief(it: dict, screens: dict[str, str]) -> dict:
    labels = {c[0]: c[1] for c in it.get("choices") or []}
    return {"id": it["id"], **({"category": it["category"]} if it.get("category") else {"entity": it.get("entity")}),
            "name": it["name"], "goes_off_when": labels.get(it.get("when"), it.get("when")), "important": bool(it.get("important")),
            "apple_tv": bool(it.get("tv")),
            "airplay": [{"id": s, "name": screens.get(s, "no longer paired")} for s in it.get("airplay") or []],
            **({"missing": True} if it.get("missing") else {}), **({"muted": it["muted"]} if it.get("muted") else {})}


async def notifications_list(caller, args: dict) -> dict:
    page, screens = await _page(caller), _screens(caller)
    if args.get("item"):
        it = _item(page, args["item"])
        cat = next((c for c in page["categories"] if c["item"] == it["id"]), None)
        return {**_brief(it, screens), "settings": _fields(it), "when_choices": {c[0]: c[1] for c in it["choices"]},
                "says": {"title": it.get("title") or it["auto_title"], "message": it.get("message") or it["auto_message"]},
                "suggested_camera": it.get("suggested_camera"), "accessories": cat["accessories"] if cat else None}
    return {"items": [_brief(it, screens) for it in page["items"]],
            "categories_off": [{"category": c["key"], "label": c["label"], "accessories": [a.get("name") for a in c["accessories"]]}
                               for c in page["categories"] if not c["item"]],
            "all_screens": page["options"], "limits": page["limits"]}


def _paired(caller, changes: dict, before: dict | None) -> None:
    """An AirPlay screen is turned on by an id that is paired: the page offers only those, an assistant types one."""
    new = changes.get("airplay")
    if not isinstance(new, list):
        return                                                  # the save's own check refuses it
    known = set(_screens(caller)) | set((before or {}).get("airplay") or [])
    unknown = [s for s in new if s not in known]
    if unknown:
        raise ToolError("invalid_arguments", f"airplay: {unknown} not paired (airplay_screens lists the ids)", {"airplay": "choice"})


async def _applied(caller, tool: str, args: dict, run: Any, iid: str | None) -> dict:
    """``change``, its undo one these tools can do (settings_restore takes no house/mantel_features)."""
    before = next((i for i in (await _page(caller))["items"] if i["id"] == iid), None)
    got = await change(caller, tool, args, run)
    if got.get("applied"):
        page = got.pop("result") or {}
        iid = page.get("saved") or iid
        after = next((i for i in page.get("items") or [] if i["id"] == iid), None)
        undo = _undo(before, after)
        got["result"] = {"item": _brief(after, _screens(caller)) if after else None, "removed": after is None}
        for c in got["changes"]:
            c["undo"] = undo
    return got


async def notification_save(caller, args: dict) -> dict:
    which = [k for k in ("item", "category", "entity") if args.get(k)]
    if len(which) != 1:
        raise ToolError("invalid_arguments", "one of: item (change it), category or entity (add one)", {"item": "required"})
    changes, key = dict(args.get("changes") or {}), which[0]
    before = _item(await _page(caller), args["item"]) if key == "item" else None
    if key == "item" and not changes:
        raise ToolError("invalid_arguments", "changes: at least one field", {"changes": "required"})
    if "category" in changes or (key != "item" and "entity" in changes):
        raise ToolError("invalid_arguments", "category and entity go beside changes, not in them", {"changes": "unexpected"})
    _paired(caller, changes, before)
    msg: dict[str, Any] = {"type": "hk_notify/item/save", "changes": changes}
    if key == "item":
        msg["item"] = args["item"]
    else:
        changes[key] = args[key]
    return await _applied(caller, "notification_save", args, lambda: save(caller, msg), args.get("item"))


async def notification_remove(caller, args: dict) -> dict:
    _item(await _page(caller), args["item"])
    return await _applied(caller, "notification_remove", args,
                          lambda: save(caller, {"type": "hk_notify/item/remove", "item": args["item"]}), args["item"])


async def notifications_set(caller, args: dict) -> dict:
    before = (await _page(caller))["options"]
    if not args["changes"]:
        raise ToolError("invalid_arguments", "changes: at least one key", {"changes": "required"})
    got = await change(caller, "notifications_set", args,
                       lambda: save(caller, {"type": "hk_notify/settings/set", "changes": dict(args["changes"])}))
    if got.get("applied"):
        got["result"] = {"all_screens": (got["result"] or {}).get("options")}
        for c in got["changes"]:
            c["undo"] = {"tool": "notifications_set", "changes": {k: before.get(k) for k in args["changes"]}}
    return got


async def notification_test(caller, args: dict) -> dict:
    if bool(args.get("screens")) == bool(args.get("everywhere")):
        raise ToolError("invalid_arguments", "say where: screens (AirPlay screens alone), or everywhere: true",
                        {"screens": "required"})
    msg = {"type": "hk_notify/test", "item": _item(await _page(caller), args["item"])["id"]}
    if args.get("screens"):
        _paired(caller, {"airplay": args["screens"]}, None)
        msg["screens"] = args["screens"]
    got = await change(caller, "notification_test", args, lambda: save(caller, msg))
    if got.get("planned"):
        got["note"] = "nothing is saved by a test: applying it shows the notification now"
    return got


async def airplay_screens(caller, args: dict) -> dict:
    if caller.app.get("airplay_sender") is None:
        raise ToolError("unavailable", "AirPlay Screens are not ready on this Mantel")
    got = await read(caller, {"type": "hk_tv/screens/manage"})
    sender, alerts = caller.app["airplay_sender"], caller.app.get("airplay_alerts")
    names = {s["id"]: s["name"] for s in got["screens"]}

    def showing(sid: str) -> str | None:
        show = sender.shows.get(sid)
        return None if show is None or show[0].ended.is_set() else str(show[1].get("name") or "something")
    out: dict[str, Any] = {
        "screens": [{"id": s["id"], "name": s["name"], "model": s.get("model"), "showing": showing(s["id"]),
                     "left_alone_now": None if alerts is None else alerts.why_not(s["id"])} for s in got["screens"]],
        "recent": []}
    if alerts is not None:
        out["camera_sound"] = alerts.camera_sound
        for r in list(alerts.shown)[::-1][: args.get("limit", 10)]:
            at = alerts.host.house.local_time(datetime.fromtimestamp(r["at"], timezone.utc))
            out["recent"].append({
                "at": at.isoformat(timespec="seconds"), "title": r["title"], "look": r["look"],
                "shown_on": [s["name"] for s in r["screens"] if "took" in s],
                "failed": {s["name"]: s["error"] for s in r["screens"] if "error" in s},
                "left_alone": {names.get(s, s): why for s, why in r["left"].items()}})
    return out


async def camera_sound_set(caller, args: dict) -> dict:
    alerts = caller.app.get("airplay_alerts")
    if alerts is None:
        raise ToolError("unavailable", "AirPlay Screens are not ready on this Mantel")
    before = alerts.camera_sound
    got = await change(caller, "camera_sound_set", args, lambda: save(
        caller, {"type": "hk_tv/settings/set", "changes": {"camera_sound": args["level"]}}))
    if got.get("applied"):
        got["result"] = {"camera_sound": alerts.camera_sound}
        for c in got["changes"]:
            c["undo"] = {"tool": "camera_sound_set", "level": before}
    return got


async def _slides(caller) -> dict:
    page = await read(caller, {"type": "hk_tv/settings/get"})
    if not isinstance(page, dict) or "slides" not in page:
        raise ToolError("not_set_up", "Live TV and its AirPlay Screens are not set up on this Mantel")
    return page["slides"]


def _slide(one: dict) -> dict:
    return {k: one[k] for k in WI.DEFAULTS}


async def slides_list(caller, args: dict) -> dict:
    got, host = await _slides(caller), caller.app["airplay_slides"]
    names = _screens(caller)
    return {"screens": [{"id": sid, "name": names.get(sid, sid), "settings": _slide(one), "suggested_sensor": one["suggested"],
                         "left_alone_now": host.why_not(sid, one if one["on"] else None)} for sid, one in got["screens"].items()],
            "sensors": got["sensors"], "choices": {"slides": list(WI.SLIDES), "every": got["every"], "seconds": got["seconds"]},
            "recent": [{"at": host.host.house.local_time(datetime.fromtimestamp(r["at"], timezone.utc)).isoformat(timespec="seconds"),
                        "screen": r["name"], **{k: r[k] for k in ("slide", "took", "left", "error") if r.get(k) is not None}}
                       for r in list(host.shown)[::-1]]}


def _one_screen(got: dict, sid: str) -> dict:
    if sid not in got["screens"]:
        raise ToolError("not_found", "no paired screen with that id (walk_in_slides lists them)", {"screen": "choice"})
    return _slide(got["screens"][sid])


async def slides_set(caller, args: dict) -> dict:
    sid, before = args["screen"], _one_screen(await _slides(caller), args["screen"])
    if not args["changes"]:
        raise ToolError("invalid_arguments", "changes: at least one key", {"changes": "required"})
    got = await change(caller, "walk_in_slides_set", args, lambda: save(
        caller, {"type": "hk_tv/settings/set", "changes": {"slides": {sid: dict(args["changes"])}}}))
    if got.get("applied"):
        after = _one_screen(await _slides(caller), sid)
        got["result"] = {"screen": sid, "settings": after}
        for c in got["changes"]:
            c["undo"] = {"tool": "walk_in_slides_set", "screen": sid, "changes": {k: v for k, v in before.items() if v != after[k]}}
    return got


async def slide_show(caller, args: dict) -> dict:
    _one_screen(await _slides(caller), args["screen"])
    got = await change(caller, "walk_in_slide_show", args, lambda: save(caller, {"type": "hk_tv/slide/show", **{
        k: args[k] for k in ("screen", "slide") if args.get(k)}}))
    if got.get("planned"):
        got["note"] = "nothing is saved: applying it shows the slide on the screen now"
    return got


ID = {"type": "string", "maxLength": 32}
SCREENS = {"type": "array", "items": {"type": "string", "maxLength": 32}, "maxItems": SCREENS_MAX}
TOOLS = [
    Tool("notifications_list", "Notifications",
         "The house's notifications (Mantel Settings → Notifications): each one's id, what sets it off, and the AirPlay "
         "screens (Apple HomeViews, Apple TVs) it fills; the kinds it could have and doesn't (`categories_off`); and "
         "every screen's choices (`all_screens`). With `item`: one of them whole, with what `when` may be and its "
         "accessories.", {"item": ID}, notifications_list),
    Tool("notification_save", "Add or change a notification",
         "Change one (`item`), or add one for a kind (`category`) or one accessory (`entity`); `changes` are its settings "
         "as notifications_list gives them for an item. Common ones: `when`, `airplay` (the AirPlay screens it fills: ids "
         "from airplay_screens, the whole list), `important` (comes through Do Not Disturb), `cooldown` (seconds), "
         "`exclude` (a category's accessories left out), `snap` and `camera` (shows a camera), `tv` (on Apple TVs). A new "
         "one also shows on the house's Mantel screens and phones. Planned first.",
         {"item": ID, "category": {"type": "string", "enum": list(rules.CATEGORY_KEYS)},
          "entity": {"type": "string", "maxLength": 255}, "changes": {"type": "object"}},
         notification_save, needs="settings", write=True, no_route=NO_ROUTE_SAVE),
    Tool("notification_remove", "Remove a notification", "Remove one. Planned first; its undo adds it again.",
         {"item": ID}, notification_remove, needs="settings", required=("item",), write=True, destructive=True,
         no_route=NO_ROUTE_SAVE),
    Tool("notifications_set", "Change how notifications show",
         "Every screen's choices: `stay`, `saver`, `chime`, `dnd` (Do Not Disturb), `wake`, `tv` (Apple TVs), as "
         "notifications_list's `all_screens` gives them. Planned first.",
         {"changes": {"type": "object"}}, notifications_set, needs="settings", required=("changes",), write=True,
         no_route=NO_ROUTE_SAVE),
    Tool("notification_test", "Test a notification",
         "Show one now, as if it went off: on `screens` alone (AirPlay screen ids), or `everywhere` it goes (every Mantel "
         "screen, phones, Apple TVs, AirPlay screens). IT IS SEEN AND MAY BE HEARD: an emergency sounds an alarm and "
         "interrupts whatever plays. The plan says which screens would show it and its sound; ask the person before "
         "applying it.",
         {"item": ID, "screens": SCREENS, "everywhere": {"type": "boolean"}},
         notification_test, needs="settings", required=("item",), write=True, no_route=NO_ROUTE_SAVE),
    Tool("airplay_screens", "AirPlay screens",
         "The Apple HomeViews and Apple TVs paired for AirPlay: ids, what each shows now, why a notification would leave "
         "it alone just now (null: it wouldn't), and the last notifications sent to them since Mantel started: where each "
         "showed, and where it didn't and why. Pairing one stays a person's step (Mantel Settings → Live TV).",
         {"limit": {"type": "integer", "minimum": 1, "maximum": 20, "default": 10}}, airplay_screens),
    Tool("camera_sound_set", "Change how loud cameras are on AirPlay screens",
         "How much of a camera's own sound its notification plays on the AirPlay screens, every one alike (`camera_sound` in "
         "airplay_screens). It leaves the screens' volume, the chime, an emergency's alarm and Live TV alone. Planned first.",
         {"level": {"type": "string", "enum": list(NA.CAMERA_SOUND)}}, camera_sound_set, needs="settings", required=("level",),
         write=True, no_route=NO_ROUTE_SAVE),
    Tool("walk_in_slides", "Walk-in slides",
         "Each AirPlay screen's walk-in slides (Weather, Days Until, Energy Today: one shows for some seconds when somebody "
         "walks into the screen's empty room): its settings, the sensor Mantel would choose for its room, why one wouldn't "
         "show there just now (null: it would); the sensors and choices there are; and the last ones since Mantel started: "
         "shown, or left out and why.", {}, slides_list, needs="settings"),
    Tool("walk_in_slides_set", "Change a screen's walk-in slides",
         "`changes` for one `screen` (an id from walk_in_slides): `on`, `slides` (weather, days, energy), `sensor` (the "
         "binary sensor that sees people in its room; turned on without one, Mantel chooses by the screen's name), `every` "
         "(at most one in this many minutes), `seconds` (how long it stays), `from` and `to` (\"07:30\"). Planned first.",
         {"screen": ID, "changes": {"type": "object"}}, slides_set, needs="settings", required=("screen", "changes"),
         write=True, no_route=NO_ROUTE_SAVE),
    Tool("walk_in_slide_show", "Show a walk-in slide now",
         "Show one on `screen` now, silent: `slide`, or the next one's turn. IT IS SEEN. It is left out in Do Not Disturb or "
         "while the screen plays something; the plan says. Ask the person before applying it.",
         {"screen": ID, "slide": {"type": "string", "enum": list(WI.SLIDES)}}, slide_show, needs="settings",
         required=("screen",), write=True, no_route=NO_ROUTE_SAVE),
]
