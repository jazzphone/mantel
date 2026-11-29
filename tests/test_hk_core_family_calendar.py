"""THE FAMILY CALENDAR'S SETTINGS (2026-11-29, the owner's mockups "Mantel Calendar, Reimagined"): its people by keyword, the words
that make an event a meal or a chore in a single shared calendar, its countdowns and its hours -- what hk_core keeps and refuses."""
from __future__ import annotations

import pytest

from hk_core.settings import changes as C


def test_people_are_kept_with_their_words_picture_and_chores():
    got = C.HOUSE["calendar.people"]([{"id": "emma", "name": " Emma ", "color": "pink", "keywords": ["Emma", "emma", "Piano"],
                                        "person": "person.emma", "chores": "todo.emma_chores"}])
    assert got == [{"id": "emma", "name": "Emma", "color": "pink", "keywords": ["Emma", "Piano"], "person": "person.emma",
                    "chores": "todo.emma_chores"}]


@pytest.mark.parametrize("bad", [[{"id": "Emma Two", "name": "x", "color": "pink"}], [{"id": "a", "name": "x", "color": "plaid"}],
                                 [{"id": "a", "name": "", "color": "pink"}], [{"id": "a", "name": "x", "color": "pink", "person": "light.x"}]])
def test_a_person_that_cannot_be_read_is_refused(bad):
    with pytest.raises(C.Invalid):
        C.HOUSE["calendar.people"](bad)


def test_meal_and_chore_words_are_words_once_each():
    # (2026-11-29, the owner: "add meals via a meal keyword ... Dinner, lunch, breakfast ... a Chore keyword too")
    assert C.HOUSE["calendar.meal_words"](["Breakfast", "lunch", "Lunch", " Dinner "]) == ["Breakfast", "lunch", "Dinner"]
    assert C.HOUSE["calendar.chore_words"](["Chore", "Trash"]) == ["Chore", "Trash"]
    with pytest.raises(C.Invalid):
        C.HOUSE["calendar.chore_words"](["x" * 41])


def test_countdowns_hours_and_views():
    assert C.HOUSE["calendar.countdowns"]({"words": ["Trip"], "days": 60}) == {"words": ["Trip"], "days": 60}
    assert C.HOUSE["calendar.hours"]([6, 22]) == [6, 22]
    for bad in ([9, 12], [22, 6], [0, 25]):
        with pytest.raises(C.Invalid):
            C.HOUSE["calendar.hours"](bad)
    assert C.HOUSE["calendar.view"]("people") == "people"
    with pytest.raises(C.Invalid):
        C.HOUSE["calendar.view"]("agenda")


def test_a_chore_is_marked_ticked_and_kept_a_fortnight():
    marks = C.calendar_mark({}, {"key": "uid:trash", "chore": True, "glyph": "mdi:trash-can"}, "2026-11-29")
    assert marks == {"calendar.event_marks": {"uid:trash": {"chore": True, "glyph": "mdi:trash-can"}}}
    done = C.calendar_mark({"chores_done": ["uid:old@2026-11-01", "uid:b@2026-11-20"]}, {"key": "uid:trash", "day": "2026-11-29", "done": True},
                           "2026-11-29")
    assert done == {"calendar.chores_done": ["uid:b@2026-11-20", "uid:trash@2026-11-29"]}
    with pytest.raises(C.Invalid):
        C.calendar_mark({}, {"key": "uid:trash", "glyph": "a broom"}, "2026-11-29")


def test_a_chores_block_may_be_one_persons_list():
    # (2026-11-29, the owner: "a list of chores for a person selected...so in my case, my daughter...she could tap them")
    from hk_core.settings import home_grid as HG
    item = {"id": "c1", "card": "chores", "size": "T", "at": [0, 0], "opts": {"person": "emma"}}
    g = HG.check({"v": 1, "cols": 4, "rows": 6, "frame": [1080, 1920], "band": False, "items": [item]})
    assert g["items"][0]["opts"] == {"person": "emma"}
    with pytest.raises(HG.GridInvalid):
        HG.check({"v": 1, "cols": 4, "rows": 6, "frame": [1080, 1920], "band": False, "items": [dict(item, opts={"person": "Emma Two"})]})


def test_words_off_the_main_calendar_are_words_once_each():
    # (2026-11-29, the owner: "Show On Main Calendar", per keyword -- Dinner and Chores only on their own blocks)
    assert C.HOUSE["calendar.off_main"](["Dinner", "dinner", "Chores"]) == ["Dinner", "Chores"]
    assert C.HOUSE["calendar.off_main"](None) == []
    with pytest.raises(C.Invalid):
        C.HOUSE["calendar.off_main"]("Dinner")


def test_a_chore_is_done_for_its_own_day_ahead_and_kept():
    # a week of chores: one on Wednesday ticked off on Sunday is kept for Wednesday, its complete-by
    out = C.calendar_mark({}, {"key": "uid:EFAB", "day": "2026-12-02", "done": True}, "2026-11-29")
    assert out == {"calendar.chores_done": ["uid:EFAB@2026-12-02"]}
