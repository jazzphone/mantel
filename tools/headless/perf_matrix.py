#!/usr/bin/env python3
"""A MATCHED BEFORE AND AFTER (the performance pass, 2026-12-01): two checkouts, each served as a production build over the same
fictional house (perf_house.py), measured by the same scenarios (perf_bench.cjs) in turn -- base then candidate, then candidate
then base, so whatever drifts on the machine falls on both. By hand, never a CI step.

    export PLAYWRIGHT_PATH=/path/to/node_modules/playwright-core NODE=$(command -v node)
    python tools/headless/perf_matrix.py --base ../mantel-before --cand . --reps 3 --out /tmp/perf.jsonl
    python tools/headless/perf_matrix.py --summary /tmp/perf.jsonl            # the table again, from the lines

The same viewport, pixel ratio, throttle and cache state for both: Chromium at the wall tablets' 1280 x 800 at 1.5x with the CPU
slowed 4x, WebKit at an iPad's 1180 x 820 at 2x. Each line of --out is one call: {rep, who, scenario, screen, engine, res}. The
summary is each metric's median, with its range, per tree; for swipes and taps also the pooled gestures' p50, p95 and worst.
`--only start,idle` runs some scenarios; `--soak N` adds a soak of N cycles per tree at the end.
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import statistics
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
CH, WK = {"engine": "chromium", "cpu": 4}, {"engine": "webkit", "cpu": 1}


def plan(screens):
    out = []
    for s in screens:
        out += [("start", s, CH, {"scenario": "start"}), ("start", s, WK, {"scenario": "start"}),
                ("idle", s, CH, {"scenario": "idle", "ms": 10000}),
                ("steady", s, CH, {"scenario": "load", "mode": "steady", "rate": 50}),
                ("burst", s, CH, {"scenario": "load", "mode": "burst", "rate": 2000}),
                ("swipe", s, CH, {"scenario": "swipe"}), ("taps", s, CH, {"scenario": "taps"}), ("taps", s, WK, {"scenario": "taps"}),
                ("taps-reload", s, CH, {"scenario": "taps", "reload": True})]
    return out


def start_house(tree: Path, port: int, glass: str = "bright_pre"):
    """perf_house.py for `tree` on `port` (its control port one above): (process, {origin, cookie, ctl})."""
    env = dict(os.environ, PYTHONPATH=f"{tree}:{tree / 'hosts/server'}")
    p = subprocess.Popen([sys.executable, str(HERE / "perf_house.py"), "--tree", str(tree), "--port", str(port), "--ctl", str(port + 1), "--glass", glass],
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, env=env, cwd=tree)
    line = p.stdout.readline()
    if not line.startswith("{"):
        p.kill()
        raise SystemExit(f"perf_house.py did not start for {tree}")
    return p, json.loads(line)


def bench(house: dict, engine: dict, screen: str, extra: dict) -> dict:
    spec = {**house, **engine, "screen": screen, "runs": 1, **extra}
    r = subprocess.run([os.environ.get("NODE", "node"), str(HERE / "perf_bench.cjs"), json.dumps(spec)], capture_output=True, text=True,
                       timeout=900)
    try:
        return json.loads((r.stdout.strip().splitlines() or [""])[-1])
    except ValueError:
        return {"error": (r.stderr or r.stdout)[-400:]}


# ---------------------------------------------------------------------------------------------------------------- the summary
METRICS = {
    "start": ["rendered", "fcp", "narrowed", "tbt", "lt_max", "lt_sum", "first_tap_ms", "tap_ev", "requests", "bytes", "script_ms",
              "task_ms", "heap_mb"],
    "idle": ["TaskDuration", "ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "LayoutCount", "RecalcStyleCount", "draw_fps",
             "heap_mb"],
    "steady": ["TaskDuration", "ScriptDuration", "LayoutCount", "RecalcStyleCount", "lt_n", "lt_max", "lt_sum", "msgs", "kb", "told",
               "quiet", "fresh_store_p50", "fresh_store_max", "fresh_drawn_p50", "fresh_drawn_max"],
    "swipe": ["loaf_max_p50", "loaf_max_max", "blocking_total", "gap_max_p50", "gap_max_max", "missed_pct", "input_ev_p50",
              "input_ev_max", "landed_p50"],
}
METRICS["burst"], METRICS["taps"] = METRICS["steady"], METRICS["swipe"] + ["first_hub_kb", "first_loaf_max_p50", "first_input_ev_p50"]
METRICS["taps-reload"] = METRICS["taps"]


def gestures(run: dict) -> dict:
    rows = run["rows"]
    lo, ev, gap = [g["loaf_max"] for g in rows], [g["ev_max"] for g in rows], [g["gap_max"] for g in rows]
    landed = [g["landed"][0] for g in rows if g["landed"]]
    first = [g for g in rows if g.get("pass") == 1]
    frames = sum(g["frames"] for g in rows)
    return {"loaf_max_p50": statistics.median(lo), "loaf_max_max": max(lo), "blocking_total": sum(g["loaf_block"] for g in rows),
            "gap_max_p50": statistics.median(gap), "gap_max_max": max(gap),
            "missed_pct": round(100 * sum(g["missed"] for g in rows) / max(1, frames), 1), "input_ev_p50": statistics.median(ev),
            "input_ev_max": max(ev), "landed_p50": statistics.median(landed) if landed else None, "_ev": ev, "_lo": lo,
            # (a tap's first visit to its page: what the hub sent in its window, its longest frame, its input's delay)
            **({"first_hub_kb": sum(g.get("hub_kb", 0) for g in first), "first_loaf_max_p50": statistics.median(g["loaf_max"] for g in first),
                "first_input_ev_p50": statistics.median(g["ev_max"] for g in first)} if first else {})}


def summary(path: Path) -> None:
    G = collections.defaultdict(lambda: collections.defaultdict(list))
    errors = collections.Counter()
    for line in path.read_text().splitlines():
        r = json.loads(line)
        k, res = (r["scenario"], r["screen"], r["engine"]), r["res"]
        if isinstance(res, dict) and "error" in res:
            errors[k + (r["who"],)] += 1
            continue
        if r["scenario"] == "start":
            for x in res:
                G[k + ("warm" if x["warm"] else "cold",)][r["who"]].append(x)
        elif r["scenario"] in ("swipe", "taps", "taps-reload"):
            for run in res:
                G[k + ("",)][r["who"]].append(gestures(run))
        elif r["scenario"] != "soak":
            for x in res:
                G[k + ("",)][r["who"]].append(x)

    def med(vals):
        v = [x for x in vals if isinstance(x, (int, float))]
        return (round(statistics.median(v), 1), min(v), max(v), len(v)) if v else None

    for key in sorted(G):
        b, c = G[key].get("base", []), G[key].get("cand", [])
        print(f"\n### {' · '.join(x for x in key if x)}  (runs: base {len(b)}, candidate {len(c)})")
        for m in METRICS[key[0]]:
            mb, mc = med([x.get(m) for x in b]), med([x.get(m) for x in c])
            if not mb and not mc:
                continue
            ch = f"{100 * (mc[0] - mb[0]) / mb[0]:+.0f}%" if mb and mc and mb[0] else ""
            print(f"  {m:18} base {mb[0] if mb else '-':>9} [{mb[1] if mb else ''}-{mb[2] if mb else ''}]   "
                  f"candidate {mc[0] if mc else '-':>9} [{mc[1] if mc else ''}-{mc[2] if mc else ''}]   {ch}")
        if key[0] in ("swipe", "taps", "taps-reload"):
            for who, lst in (("base", b), ("candidate", c)):
                ev, lo = sorted(v for x in lst for v in x["_ev"]), sorted(v for x in lst for v in x["_lo"])
                if ev:
                    def p(a, q):
                        return a[min(len(a) - 1, int(q * len(a)))]
                    print(f"  {who}: {len(ev)} gestures; input to next paint p50 {p(ev, .5):.0f} p95 {p(ev, .95):.0f} worst {ev[-1]:.0f}; "
                          f"longest frame p50 {p(lo, .5):.0f} p95 {p(lo, .95):.0f} worst {lo[-1]:.0f}")
    if errors:
        print("\nerrors:", dict(errors))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base")
    ap.add_argument("--cand")
    ap.add_argument("--out", default="perf.jsonl")
    ap.add_argument("--reps", type=int, default=3)
    ap.add_argument("--only", default="")
    ap.add_argument("--screens", default="perf-busy,perf-typical")
    ap.add_argument("--soak", type=int, default=0)
    ap.add_argument("--glass", default="bright_pre", help="perf-busy's look (perf_house.py --glass)")
    ap.add_argument("--summary")
    a = ap.parse_args()
    if a.summary:
        return summary(Path(a.summary))
    if not (a.base and a.cand and os.environ.get("PLAYWRIGHT_PATH")):
        raise SystemExit("perf_matrix.py: needs --base, --cand and PLAYWRIGHT_PATH (and NODE)")
    houses, procs = {}, []
    for who, tree, port in (("base", a.base, 8811), ("cand", a.cand, 8821)):
        p, h = start_house(Path(tree).resolve(), port, a.glass)
        procs.append(p)
        houses[who] = h
    only = {x for x in a.only.split(",") if x}
    out = Path(a.out)
    try:
        with out.open("a") as f:
            def one(rep, who, name, screen, engine, extra):
                t0 = time.time()
                res = bench(houses[who], engine, screen, extra)
                f.write(json.dumps({"rep": rep, "who": who, "scenario": name, "screen": screen, "engine": engine["engine"],
                                    "secs": round(time.time() - t0, 1), "res": res}) + "\n")
                f.flush()
                print(rep, who, name, screen, engine["engine"], round(time.time() - t0), "ERROR" if "error" in res else "ok", flush=True)
            for rep in range(a.reps):
                for name, screen, engine, extra in plan(a.screens.split(",")):
                    if only and name not in only:
                        continue
                    for who in (("base", "cand") if rep % 2 == 0 else ("cand", "base")):
                        one(rep, who, name, screen, engine, extra)
            if a.soak:
                for who in ("base", "cand"):
                    one(0, who, "soak", "perf-busy", CH, {"scenario": "soak", "cycles": a.soak, "rate": 20})
    finally:
        for p in procs:
            p.kill()
    summary(out)


if __name__ == "__main__":
    main()
