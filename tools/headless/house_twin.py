"""THE HOUSE'S TWIN: a real screen of the house, drawn by this checkout's code, at a wall tablet's size (2026-11-08).

The owner, after round three of the cards review: "All of these issues point to not testing on live dashboards ... things
need to be tested at the appropriate resolution!! Remember tablets are 1280x800." The gallery's invented house never
had his screens' layouts (a Side Pane beside a Home Grid makes every cell smaller), so the review judged blocks at sizes
no tablet draws them. This draws HIS screens instead, without his browser, a sign-in or the live site:

    pull    the house's settings documents (every screen, the house's own settings, the tablets) read-only from Mantel's
            database on the LXC over SSH (house.json's lxc_ssh / lxc_key), and Home Assistant's states and registries
            (areas, floors, devices, entities) with the admin token (~/.config/mantel/ha_token, house.json's ha_url),
            into ~/.cache/mantel-twin/ -- never into the repository: it is the house's own data (camera tokens dropped)
    render  a test Mantel Server (tools/headless/gallery.py's, commands off: nothing reaches the house) over those
            states with those settings, and each SCREEN's Home at --size in WebKit (an iPad's engine) or Chromium (the
            Android wall tablets'), a screenshot each into --shots

    python tools/headless/house_twin.py pull
    python tools/headless/house_twin.py render kitchen-homeview [--size 1280x800] [--engine webkit] [--shots DIR] [--path home]
        [--set kitchen-homeview:b2.height=full] [--board new-screen=FILE.json] [--mobile] [--screen 544x544]
    python tools/headless/house_twin.py screens          # the house's screens, by name
    python tools/headless/house_twin.py render kitchen-homeview --busy --sheets   # a busy house; every block's sheet too
    python tools/headless/house_twin.py render apple-homeview --sheet light.desk   # any sheet the screen reaches, a shot each
    python tools/headless/house_twin.py render "settings#/screens/kitchen-homeview" --path home-grid --size 1440x900   # the editor
    python tools/headless/house_twin.py render kitchen-homeview --dishwasher running   # the dishwasher mid-run (or done, leak)

The states are a snapshot (`pull` again for fresh ones); the server's own reads (calendars, forecasts, Music Assistant,
the Timeline) are the gallery's stand-ins. Needs PLAYWRIGHT_PATH and NODE for `render`.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / x) for x in ("tools/headless", "tools", "hosts/server", "tests")]
CACHE = Path(os.environ.get("MANTEL_TWIN_CACHE", Path.home() / ".cache/mantel-twin"))
CONF = Path.home() / ".config/mantel"
DUMP = r'''
import sqlite3, json
c = sqlite3.connect("file:/data/mantel.db?mode=ro", uri=True)
print(json.dumps([{"scope": s, "key": k, "body": json.loads(b)} for s, k, b in c.execute("SELECT scope, key, body FROM settings_docs")]))
'''


def house() -> dict:
    return json.loads((CONF / "house.json").read_text())


# THE RUNNING MANTEL, by its image rather than its name: a hotfix can leave the server under another container name (on
# 2026-11-15 the house's ran as "mantel-announce", a stopped "mantel-server" beside it)
RUNNING = ("c=$(docker ps --filter status=running --format '{{.Names}} {{.Image}}' | awk '$2 ~ /mantel-server/ {print $1; exit}'); "
           "[ -n \"$c\" ] || { echo 'no running Mantel container' >&2; exit 3; }; ")


def pull_settings() -> list[dict]:
    h = house()
    out = subprocess.run(["ssh", "-i", os.path.expanduser(h["lxc_key"]), "-o", "BatchMode=yes", h["lxc_ssh"],
                          RUNNING + "docker exec -i \"$c\" python -"], input=DUMP, capture_output=True, text=True, timeout=60)
    if out.returncode:
        raise SystemExit(f"house_twin: reading the settings failed: {out.stderr.strip()[-300:]}")
    return json.loads(out.stdout)


async def pull_ha() -> dict:
    import aiohttp
    url, token = house()["ha_url"].rstrip("/"), (CONF / "ha_token").read_text().strip()
    async with aiohttp.ClientSession(headers={"Authorization": f"Bearer {token}"}) as s:
        async with s.get(url + "/api/states") as r:
            r.raise_for_status()
            states = await r.json()
        # (no size limit: the house's states passed aiohttp's 4 MB default, 2026-11-15)
        async with s.ws_connect(url.replace("http", "ws", 1) + "/api/websocket", max_msg_size=0) as ws:
            await ws.receive_json()
            await ws.send_json({"type": "auth", "access_token": token})
            if (await ws.receive_json()).get("type") != "auth_ok":
                raise SystemExit("house_twin: Home Assistant refused the token")
            reg = {}
            for i, kind in enumerate(("area", "floor", "device", "entity"), 1):
                await ws.send_json({"id": i, "type": f"config/{kind}_registry/list"})
                while True:
                    m = await ws.receive_json()
                    if m.get("id") == i:
                        reg[kind] = m.get("result") or []
                        break
    for st in states:                       # nothing that opens a camera or an image from outside this Mac
        a = st.get("attributes") or {}
        a.pop("access_token", None)
        if st["entity_id"].startswith("camera.") or "token=" in str(a.get("entity_picture", "")):
            a.pop("entity_picture", None)
    return {"states": states, "registry": reg, "pulled": time.time()}


def cmd_pull() -> int:
    CACHE.mkdir(parents=True, exist_ok=True)
    os.chmod(CACHE, 0o700)
    docs = pull_settings()
    ha = asyncio.run(pull_ha())
    (CACHE / "settings.json").write_text(json.dumps(docs))
    (CACHE / "ha.json").write_text(json.dumps(ha))
    boards = sorted(d["key"] for d in docs if d["scope"] == "board")
    print(f"house_twin: {len(docs)} settings documents ({len(boards)} screens), {len(ha['states'])} states -> {CACHE}")
    return 0


def load() -> tuple[list[dict], dict]:
    try:
        return json.loads((CACHE / "settings.json").read_text()), json.loads((CACHE / "ha.json").read_text())
    except FileNotFoundError:
        raise SystemExit("house_twin: nothing pulled yet -- run `house_twin.py pull` first")


def cmd_screens() -> int:
    docs, _ = load()
    for d in sorted((d for d in docs if d["scope"] == "board"), key=lambda d: d["key"]):
        b = d["body"]
        print(f"{d['key']:28} {b.get('title') or '':28} home: {b.get('home_view') or b.get('home_style') or '-'}")
    return 0


def busy(ha: dict) -> dict:
    """`--busy`: the house with things going on -- every light and fan on, the switches on, the first two timers running, a
    speaker playing, the vacuums cleaning, a door open and a lock unlocked -- so the layouts are judged full as well as quiet."""
    import copy
    ha = copy.deepcopy(ha)
    now = time.time()
    timers = 0
    for st in ha["states"]:
        eid, a = st["entity_id"], st.setdefault("attributes", {})
        dom = eid.split(".", 1)[0]
        if dom in ("light", "fan", "switch", "input_boolean"):
            st["state"] = "on"
            if dom == "light":
                a["brightness"] = 180
            if dom == "fan":
                a["percentage"] = 66
        elif dom == "timer" and timers < 2:
            timers += 1
            st["state"] = "active"
            a.update(duration="0:30:00", remaining="0:12:00",
                     finishes_at=time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(now + 720 * timers)))
        elif dom == "vacuum":
            st["state"] = "cleaning"
            tanks = ha.setdefault("_tanks", {})
            if not tanks:       # (2026-11-09: the first one's water tank is held, as the server keeps it -- sensor.vacuum_water_tanks)
                tanks[eid] = {"since": now - 3600, "words": "Water tank empty"}
        elif dom == "media_player" and st["state"] in ("idle", "paused", "off", "standby", "on"):
            st["state"] = "playing"
            a.update(media_title=a.get("media_title") or "Blue in Green", media_artist=a.get("media_artist") or "Miles Davis",
                     media_duration=a.get("media_duration") or 337, media_position=100,
                     media_position_updated_at=time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(now)))
        elif dom == "binary_sensor" and a.get("device_class") == "door" and not ha.get("_door"):
            st["state"] = "on"
            ha["_door"] = eid
        elif dom == "lock" and not ha.get("_lock") and st["state"] == "locked":
            st["state"] = "unlocked"
            ha["_lock"] = eid
    return ha


def twin_house(ha: dict) -> None:
    """gallery.HOUSE / ROOMS / FLOORS as the house's: each entity in its area (its own, else its device's)."""
    import gallery
    reg = ha["registry"]
    dev_area = {d["id"]: d.get("area_id") for d in reg.get("device", [])}
    ent_area = {e["entity_id"]: e.get("area_id") or dev_area.get(e.get("device_id")) for e in reg.get("entity", [])}
    gallery.HOUSE.clear()
    gallery.HOUSE.update({st["entity_id"]: (ent_area.get(st["entity_id"]), (st["state"], st.get("attributes") or {}))
                          for st in ha["states"]})
    gallery.FLOORS[:] = [{"floor_id": f["floor_id"], "name": f["name"], "level": f.get("level")} for f in reg.get("floor", [])]
    gallery.ROOMS[:] = [(a["area_id"], a["name"], a.get("floor_id")) for a in reg.get("area", [])]
    gallery.REGISTRY.clear()
    gallery.REGISTRY.update({"entity": reg.get("entity", []), "device": reg.get("device", [])})


def grid_entities(docs: list[dict], screen: str) -> list[str]:
    """What a screen's Home Grid blocks name -- each one's sheet, for `--sheets`."""
    out: list[str] = []
    for d in docs:
        if d["scope"] == "board" and d["key"] == screen:
            for it in (d["body"].get("home_grid") or {}).get("items") or []:
                o = it.get("opts") or {}
                for eid in [o.get("entity"), o.get("scene"), *[a.get("entity") for a in o.get("accessories") or [] if isinstance(a, dict)]]:
                    if eid and eid not in out:
                        out.append(eid)
    return out


def with_boards(docs: list[dict], boards: list[str]) -> list[dict]:
    """`--board KEY=FILE.json`: a screen's whole settings (a board's body, as screen_get answers it) for this render only --
    a screen not on the house yet, or a screen as it would be."""
    for spec in boards:
        key, _, file = spec.partition("=")
        body = json.loads(Path(file).expanduser().read_text())
        docs[:] = [d for d in docs if not (d["scope"] == "board" and d["key"] == key)]
        docs.append({"scope": "board", "key": key, "body": body})
    return docs


def with_opts(docs: list[dict], sets: list[str]) -> list[dict]:
    """`--set SCREEN:ITEM.KEY=JSON`: one block's option changed for this render only (what would it look like Full?)."""
    for spec in sets:
        where, _, val = spec.partition("=")
        screen, _, rest = where.partition(":")
        item, _, key = rest.partition(".")
        for d in docs:
            if d["scope"] == "board" and d["key"] == screen:
                items = (d["body"].get("home_grid") or {}).get("items") or []
                if key == "drop":                                              # left off this render (room for a bigger one)
                    items[:] = [it for it in items if it.get("id") != item]
                for it in items:
                    if it.get("id") == item and key in ("size", "at", "card", "opts"):   # the block itself: Extra Large? another card?
                        it[key] = json.loads(val) if key in ("at", "opts") else val
                        if key == "card":
                            it.pop("rules", None)
                    elif it.get("id") == item:
                        try:
                            it.setdefault("opts", {})[key] = json.loads(val)
                        except ValueError:
                            it.setdefault("opts", {})[key] = val          # a plain word: full, half
    return docs


def stage_dishwasher(app, mode: str) -> None:
    """`--dishwasher running|done|leak` (phase 39): the dishwasher Mantel Server finds on the house, its watch given the recorded runs
    (tests/fixtures/dishwasher_watts.json), moved to end now: mid-run in its second heat, Done twenty minutes ago, or mid-run with its
    leak sensor wet. Stood in on the test server only -- its database, its states."""
    from hk_core import dishwasher as D, power_runs as P
    host, states = app["dishwasher"], app["hub"].store.states
    host._look_settings()
    host.loads = None
    host._map(set())
    if not host.dishwashers:
        raise SystemExit("house_twin: --dishwasher: the house has no dishwasher Mantel finds")
    d = host.dishwashers[0]
    samples = json.loads((ROOT / "tests/fixtures/dishwasher_watts.json").read_text())["samples"]
    _w, runs = P.replay(samples, until=samples[-1][0] + 3600)
    last = runs[-1]
    cut = last["start"] + 32 * 60 if mode != "done" else last["end"] + P.QUIET + 20 * 60
    shift = time.time() - cut
    moved = [[t + shift, v] for t, v in samples if t <= cut]
    w, found = P.replay(moved, d["on"], d["heat"], until=time.time())
    for run in found:
        host.runs.add(d["id"], run)
    host.watches[d["id"]], host.seeded = w, host.seeded | {d["id"]}
    if mode == "done":
        host.held.hold(d["id"], found[-1]["end"], "Done")
    now = time.time()
    states[d["power"]] = {**(states.get(d["power"]) or {"a": {"unit_of_measurement": "W", "device_class": "power"}}),
                          "s": str(moved[-1][1] if mode != "done" else 0), "lc": now, "lu": now}
    if mode == "leak" and d.get("leak"):
        states[d["leak"]] = {**(states.get(d["leak"]) or {"a": {"device_class": "moisture"}}), "s": "on", "lc": now, "lu": now}
    app["hub"].on_change({D.SENSOR, d["power"]} | ({d["leak"]} if d.get("leak") else set()))


async def render(screens: list[str], size: tuple[int, int], engine: str, shots: Path, path: str, sets: list[str] = (),
                 js: str = "", tag: str = "", sheets: bool = False, is_busy: bool = False, boards: list[str] = (),
                 mobile: bool = False, screen: tuple[int, int] | None = None, extra_sheets: list[str] = (),
                 dishwasher: str = "") -> int:
    docs, ha = load()
    docs = with_boards(docs, list(boards))
    if is_busy:
        ha = busy(ha)
        tag = tag or "busy"
    docs = with_opts(docs, list(sets))
    import gallery
    from aiohttp.test_utils import TestServer
    from mantel_server import settings_store
    twin_house(ha)
    # (what the house's server reads beyond states -- Energy's plan and statistics, Live TV's guide, the to-do lists, Clean Areas --
    # stood in as the grid audit stands them in, so those blocks draw full in the house's own layouts, not their "set up" notes)
    import home_grid_audit as A
    A.stand_in_reads()
    shots.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="mantel-twin-") as td:
        app, cookie = await gallery.build(Path(td), real_model=True)
        A.stand_in_app(app)
        # (--busy: the first vacuum's water tank is held, as the server keeps it; the server's own sensor publishes it, overwriting any stand-in)
        app["vacuum_water"].latches.update(ha.get("_tanks") or {})
        app["hub"].on_change(set(ha.get("_tanks") or {}))
        settings = app["settings"]
        settings.store.write([(d["scope"], d["key"], d["body"]) for d in docs],
                             actor=settings_store.Actor(label="house twin"), action="import", message="the house's settings")
        if dishwasher:
            stage_dishwasher(app, dishwasher)
            tag = tag or "dishwasher-" + dishwasher
        async with TestServer(app) as server:
            origin = str(server.make_url("")).rstrip("/")
            script = Path(__file__).with_suffix(".cjs")
            spec = {"origin": origin, "cookie": cookie, "screens": screens, "path": path, "w": size[0], "h": size[1],
                    "engine": engine, "shots": str(shots), "js": js, "tag": tag, "mobile": mobile,
                    "screen": list(screen) if screen else None,
                    "init": A.feed_script(),
                    "sheets": {s: (grid_entities(docs, s) if sheets else []) + list(extra_sheets) for s in screens}}
            proc = await asyncio.create_subprocess_exec(os.environ.get("NODE", "node"), str(script),
                                                        stdin=asyncio.subprocess.PIPE, env=os.environ)
            await proc.communicate(json.dumps(spec).encode())
            return proc.returncode or 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("pull")
    sub.add_parser("screens")
    r = sub.add_parser("render")
    r.add_argument("screens", nargs="+")
    r.add_argument("--size", default="1280x800")
    r.add_argument("--engine", choices=["webkit", "chromium"], default="webkit")
    r.add_argument("--shots", type=Path, default=Path(tempfile.gettempdir()) / "mantel-twin-shots")
    r.add_argument("--path", default="home", help="the page under each screen (home, or another page's path)")
    r.add_argument("--js", default="", help="run this in the page before the shot (open a sheet: it may await)")
    r.add_argument("--tag", default="", help="a word added to the shot's name")
    r.add_argument("--insets", action="store_true", help="print each block's margins (house_twin_insets.js) and flag the uneven ones")
    r.add_argument("--busy", action="store_true", help="the house with things going on (busy()): lights on, timers, music, a door open")
    r.add_argument("--sheets", action="store_true", help="also open the sheet of every entity the screen's Home Grid names, a shot each")
    r.add_argument("--sheet", action="append", default=[], metavar="ENTITY",
                   help="also open this entity's sheet, a shot of it (any sheet the screen can reach: light.desk)")
    r.add_argument("--set", action="append", default=[], metavar="SCREEN:ITEM.KEY=VALUE",
                   help="change one block's option for this render (kitchen-homeview:b2.height=full)")
    r.add_argument("--board", action="append", default=[], metavar="KEY=FILE.json",
                   help="a screen's whole settings for this render (a screen not on the house yet)")
    r.add_argument("--mobile", action="store_true", help="as Safari on an iPhone (its user agent, touch, a mobile viewport)")
    r.add_argument("--screen", default="", help="the device's screen, WxH, when it isn't the window (a HomeView's 544x544)")
    r.add_argument("--dishwasher", choices=["running", "done", "leak"], default="",
                   help="the house's dishwasher staged from the recorded runs: mid-run, Done, or mid-run with a leak (phase 39)")
    a = ap.parse_args(argv)
    if a.cmd == "pull":
        return cmd_pull()
    if a.cmd == "screens":
        return cmd_screens()
    if not os.environ.get("PLAYWRIGHT_PATH"):
        raise SystemExit("house_twin: render needs PLAYWRIGHT_PATH (and NODE)")
    w, h = (int(x) for x in a.size.split("x"))
    if a.insets:
        a.js = (Path(__file__).parent / "house_twin_insets.js").read_text()
    sw = tuple(int(x) for x in a.screen.split("x")) if a.screen else None
    return asyncio.run(render(a.screens, (w, h), a.engine, a.shots, a.path, a.set, a.js, a.tag, a.sheets, a.busy, a.board,
                              a.mobile, sw, a.sheet, a.dishwasher))


if __name__ == "__main__":
    sys.exit(main())
