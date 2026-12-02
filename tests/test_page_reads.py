"""A page's first visit after a load is drawn from what it read before (2026-12-01, the Kitchen's tablet). web/home.js
narrows a screen's states to what its cards read; a page not seen since the load widened the feed to the whole house
first (a 1.38 MB snapshot of ~6,400 states, ~320 ms of the tablet's main thread, at the first tap on every page after every
load). What each page read is now kept across loads (web/shim/page-reads.js, run in node over a fake localStorage:
tests/page_reads_harness.mjs), and home.js asks for those states as it does for a page seen in this load -- widening
only when nothing is kept, and still keeping whatever a card reads that it did not before (a miss)."""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
HOME = (ROOT / "web/home.js").read_text()


@pytest.fixture(scope="module")
def run():
    if shutil.which("node") is None:
        pytest.skip("node not installed")
    out = subprocess.run(["node", str(ROOT / "tests/page_reads_harness.mjs"), str(ROOT / "web/shim/page-reads.js")],
                         capture_output=True, text=True, timeout=30)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout.strip().splitlines()[-1])


def test_a_page_is_found_again_by_the_next_load_as_long_as_it_is_built_the_same(run):
    assert run["putFirst"] is True and run["gotAgain"] == ["sensor.a", "sensor.b"]
    assert run["otherConfig"] is None          # a setting changed, a camera added: the page widens as before
    assert run["otherScreen"] is None and run["otherPage"] is None


def test_it_is_written_only_when_what_the_page_read_changed(run):
    assert run["putSame"] is False and run["writesAfterSame"] == 1
    assert run["putChanged"] is True and run["gotChanged"] == ["sensor.a"]


def test_a_page_that_reads_nothing_is_kept_as_one(run):
    assert run["putEmpty"] is True and run["gotEmpty"] == 0
    # ...but nothing read is never put over what the same page read: its cards had not drawn yet
    assert run["putEmptyOverReads"] is False and run["gotAfterEmpty"] == ["sensor.a"]


def test_nothing_is_kept_for_a_walk_or_a_storage_that_refuses(run):
    assert not any(run[k] for k in ("putWalk", "putNoView", "fullPut"))
    assert run["junk"] is None and run["otherVersion"] is None


def test_the_device_keeps_a_bounded_number_of_pages_and_leaves_other_keys_alone(run):
    assert run["pagesKept"] == 64 and run["oldestGone"] and run["newestKept"] and run["othersKept"]


def test_the_fingerprint_follows_the_config(run):
    assert run["printSame"] and run["printDiffers"]


# ---------------------------------------------------------------------------------------------------- home.js's wiring
def _fn(name: str) -> str:
    m = re.search(r"\nfunction " + name + r"\(.*?\n\}\n", HOME, re.S)
    assert m, f"web/home.js has no {name}()"
    return m.group(0)


def test_a_first_visit_widens_only_when_nothing_was_kept():
    body = _fn("arrive")
    assert "memory.get(path, view)" in body and "houseIds.has(id)" in body
    # nothing kept: the whole house, as before; kept: asked for as a page seen in this load is
    assert body.index("return widen()") < body.index("return ensure(path)")
    assert "willShow: (view, firstVisit, path) => (firstVisit ? arrive(view, path)" in HOME


def test_the_tap_waits_for_the_kept_states_before_the_address_changes():
    nav = HOME[HOME.index("S.navigate = function"):]
    nav = nav[:nav.index("\n  };")]
    assert "arrive(page.view, page.path)" in nav and ".then(() => { if (mine === latest) go.call(" in nav


def test_a_page_drawn_from_what_was_kept_is_narrowed_from_its_cards_reads_and_kept_again():
    assert "if (info.first && fromMemory.has(view)) settled(view);" in HOME
    assert "if (fromMemory.has(view)) settled(view); else if (!narrowPending) narrowSoon(view);" in HOME
    body = _fn("settled")
    assert "hkNeed.config(view)" in body and "renarrowSoon()" in body and "rememberSoon()" in body


def test_a_miss_is_still_kept_and_remembered():
    assert "host.onMiss = (id) => { if (narrowed) keep(id); };" in HOME
    assert "rememberSoon();" in _fn("keep")


def test_a_narrowing_to_the_same_states_does_not_ask_the_hub_again():
    m = re.search(r"const same = narrowed && sameAs\(w\);.*?if \(!same\) hub\.subscribe", HOME, re.S)
    assert m, "narrowSoon asks the hub again for the states it already has"


def test_kept_reads_leave_the_ids_no_longer_in_the_house():
    assert "if (!houseIds.has(id)) ids.delete(id)" in _fn("rememberSoon")
