#!/usr/bin/env python3
"""THE PERFORMANCE PASS'S HOUSE (2026-12-01): the gallery's fictional house, served from a production build of one checkout,
with live updates on demand -- what perf_matrix.py measures a before and an after against. By hand, never a CI step.

    python tools/headless/perf_house.py [--tree CHECKOUT] [--build DIR] [--port 8811] [--ctl 8812]

`--tree` is the checkout whose server and web app are served (default: this one). Its web app is built as the image builds it
(tools/build_static.py: minified, bundled, stamped with its build id, then gzipped beside), into `--build` or a temporary folder,
so the browser gets what a wall tablet gets. Commands reach nothing (the gallery's FictionalCommander changes the fictional
states only). It prints one JSON line when it is up: {"origin", "cookie", "ctl"}.

Two Home Grid screens, plus `--noise` synthetic power sensors (3,000: a real house's weight in the hub; ten a room, the rest in
no room, as a real house's diagnostics are):
  perf-typical  Starter A (Tap Weight), the tab bar, Swipe Between Pages on
  perf-busy     Starter C (glance cards, cameras, the thermostat) for the tablet's room, a Side Pane of eight sections on Home,
                Pre-rendered Bright Glass (the house's tablets' look; `--glass flat` for Flat, the Kitchen tablet's), music playing with cover art, Swipe Between Pages and
                the Pages screen on

The control port (`--ctl`, loopback):
  POST /load {"mode": "off"|"steady"|"burst"|"noise", "rate": n}
        steady: every 100 ms, rate/10 of what the screens show and `rate` of the noise; burst (Home Assistant starting or
        coming back): 20 shown and `rate` of the noise at once, every 2 s; noise: only what no screen shows
  POST /mark {"entity": id, "state": s}     one change now (the freshness probe)
  GET  /stats[?reset=1]                     the hub's fan-out per batch and the event loop's lag
"""
from __future__ import annotations

import argparse
import asyncio
import dataclasses
import json
import random
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parents[2]
ROOMS = ("living_room", "kitchen", "office", "bedroom", "garage", "backyard")
SHOWN = ("light", "sensor", "climate", "media_player", "binary_sensor", "fan")


def build(tree: Path, out: Path) -> Path:
    """The tree's web app as the image ships it, gzipped beside (packaging/docker/Dockerfile's static stage)."""
    subprocess.run([sys.executable, str(tree / "tools/build_static.py"), str(out)], check=True, cwd=tree, stdout=subprocess.DEVNULL)
    subprocess.run(["find", str(out / "web"), "-type", "f", "(", "-name", "*.js", "-o", "-name", "*.css", "-o", "-name", "*.json",
                    "-o", "-name", "*.html", "-o", "-name", "*.svg", ")", "-size", "+1k", "-exec", "gzip", "-9", "-k", "-n", "{}", "+"],
                   check=True)
    return out


def screens(gallery, home_grid, glass: str = "bright_pre") -> dict:
    H = gallery.HOUSE
    scenes = [e for e in H if e.startswith("scene.")]
    rooms = [r for r, _, _ in gallery.ROOMS]
    cams = [e for e in H if e.startswith("camera.")]
    clim = [e for e in H if e.startswith("climate.")]
    typical = home_grid.starter("A", scenes=scenes, rooms=rooms, cameras=cams, climate=clim)
    busy = home_grid.starter("C", scenes=scenes, rooms=rooms, cameras=cams, climate=clim, tablet_room="living_room")
    eight = [{"kind": k} for k in ("clock", "weather", "calendar", "now_playing", "security", "timers", "climate", "people")]
    bar = {"pages": [], "headers": {"home": True}, "menu_custom": True, "menu": "tabbar", "home_style": "grid", "swipe_pages": "on"}
    return {"perf-typical": {**bar, "title": "Typical", "home_grid": typical},
            "perf-busy": {**bar, "title": "Busy", "home_grid": busy, "pages_screen": {"show": "on"}, "glass": glass,
                          "side_pane": {"side": "right", "dashboard": {"show": "home", "sections": eight}}}}


async def serve(built: Path, port: int, ctl: int, noise: int, glass: str = "bright_pre"):
    import gallery
    import mantel_server.config as mcfg
    from aiohttp import web
    from aiohttp.test_utils import TestServer
    from hk_core.settings import home_grid

    @dataclasses.dataclass(frozen=mcfg.Config.__dataclass_params__.frozen)
    class Built(mcfg.Config):          # the build, where the image has it (/app/web, and HK under it)
        web: Path = built / "web"
        hk_frontend: Path = built / "web/hk"
    mcfg.Config = Built

    H = gallery.HOUSE
    for i in range(noise):
        H[f"sensor.synthetic_{i:04d}"] = (ROOMS[i % len(ROOMS)] if i < 10 * len(ROOMS) else None, (str(20 + i % 7), {
            "friendly_name": f"Synthetic {i}", "unit_of_measurement": "W", "device_class": "power", "state_class": "measurement"}))
    mp = H["media_player.living_room"]
    H["media_player.living_room"] = (mp[0], (mp[1][0], {**mp[1][1], "entity_picture": "/hk/landscapes/01.webp"}))
    gallery.SETTINGS["boards"].update(screens(gallery, home_grid, glass))
    app, cookie = await gallery.build(Path(tempfile.mkdtemp(prefix="mantel-perf-")), showcase=True, real_model=True)
    hub = app["hub"]
    server = TestServer(app, port=port)
    await server.start_server()

    shown = [e for e in H if e.split(".")[0] in SHOWN and not e.startswith("sensor.synthetic_")]
    synth = [e for e in H if e.startswith("sensor.synthetic_")]
    load = {"mode": "off", "rate": 0, "applied": 0, "batches": 0}
    lag = {"max": 0.0, "sum": 0.0, "n": 0}
    fan = {"n": 0, "sum": 0.0, "max": 0.0}
    on_change = hub.on_change

    def timed(ids, *a, **k):            # the hub's fan-out, timed
        t = time.perf_counter()
        r = on_change(ids, *a, **k)
        d = (time.perf_counter() - t) * 1000
        fan["n"] += 1; fan["sum"] += d; fan["max"] = max(fan["max"], d)
        return r
    hub.on_change = timed

    def change(ids, now):
        c = {}
        for eid in ids:
            if eid not in hub.store.states:
                continue
            dom = eid.split(".")[0]
            if dom == "light":
                c[eid] = {"+": {"a": {"brightness": random.randint(20, 255)}, "lu": now}}
            elif dom == "media_player":
                c[eid] = {"+": {"a": {"media_position": random.uniform(0, 300)}, "lu": now}}
            elif dom == "climate":
                c[eid] = {"+": {"a": {"current_temperature": round(random.uniform(68, 74), 1)}, "lu": now}}
            elif dom == "binary_sensor":
                c[eid] = {"+": {"s": random.choice(("on", "off")), "lc": now, "lu": now}}
            else:
                c[eid] = {"+": {"s": str(round(random.uniform(10, 90), 1)), "lc": now, "lu": now}}
        if c:
            hub.store.apply_event({"c": c})
            hub.on_change(set(c))
            load["applied"] += len(c); load["batches"] += 1

    async def loader():
        while True:
            m, r, now = load["mode"], max(1, int(load["rate"] or 1)), time.time()
            if m == "steady":
                change(random.sample(shown, min(len(shown), max(1, r // 10))), now)
                change(random.sample(synth, min(len(synth), r)), now)
            elif m == "burst":
                change(random.sample(shown, min(len(shown), 20)) + random.sample(synth, min(len(synth), r)), now)
            elif m == "noise":
                change(random.sample(synth, min(len(synth), r)), now)
            await asyncio.sleep(2 if m == "burst" else 0.1)

    async def lagger():
        while True:
            t = time.perf_counter()
            await asyncio.sleep(0.05)
            d = (time.perf_counter() - t - 0.05) * 1000
            lag["max"] = max(lag["max"], d); lag["sum"] += d; lag["n"] += 1

    tasks = [asyncio.create_task(loader()), asyncio.create_task(lagger())]

    async def set_load(req):
        body = await req.json()
        load.update({k: body[k] for k in ("mode", "rate") if k in body})
        return web.json_response(load)

    async def mark(req):
        body, now = await req.json(), time.time()
        hub.store.apply_event({"c": {body["entity"]: {"+": {"s": str(body["state"]), "lc": now, "lu": now}}}})
        hub.on_change({body["entity"]})
        return web.json_response({"t": now})

    async def stats(req):
        out = {"load": dict(load), "loop_lag_ms": {"max": round(lag["max"], 2), "mean": round(lag["sum"] / max(1, lag["n"]), 3)},
               "fanout_ms": {"n": fan["n"], "mean": round(fan["sum"] / max(1, fan["n"]), 3), "max": round(fan["max"], 2)}}
        if req.query.get("reset"):
            lag.update(max=0.0, sum=0.0, n=0); fan.update(n=0, sum=0.0, max=0.0)
        return web.json_response(out)

    capp = web.Application()
    capp.router.add_post("/load", set_load)
    capp.router.add_post("/mark", mark)
    capp.router.add_get("/stats", stats)
    runner = web.AppRunner(capp)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", ctl).start()
    origin = str(server.make_url("")).rstrip("/")
    print(json.dumps({"origin": origin, "cookie": cookie, "ctl": f"http://127.0.0.1:{ctl}"}), flush=True)
    await asyncio.gather(*tasks)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--tree", default=str(HERE))
    ap.add_argument("--build", default="")
    ap.add_argument("--port", type=int, default=8811)
    ap.add_argument("--ctl", type=int, default=8812)
    ap.add_argument("--noise", type=int, default=3000)
    ap.add_argument("--glass", default="bright_pre", help="perf-busy's look (flat: the Kitchen tablet's)")
    a = ap.parse_args()
    tree = Path(a.tree).resolve()
    # (the checkout's own server and tools, ahead of whatever the venv installed: a worktree measures its own code)
    sys.path[:0] = [str(tree / x) for x in ("tools/headless", "tools", "hosts/server", "tests")] + [str(tree)]
    # (a --build folder already there is served as it is; one not there yet is built into)
    out = Path(a.build) if a.build else Path(tempfile.mkdtemp(prefix="mantel-perf-build-")) / "out"
    built = out if (out / "web").is_dir() else build(tree, out)
    asyncio.run(serve(built, a.port, a.ctl, a.noise, a.glass))


if __name__ == "__main__":
    main()
