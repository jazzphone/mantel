"""RENAMED ENTITIES in a settings document (docs/development/Design-Notes.md "Renamed entities").

Home Assistant renames an entity (`light.a` -> `light.b`); the settings still name the old id. This works out a
settings document with the new ids, and what it could not change:

* every string equal to an old id, and every mapping key that is one, takes the new id. A list keeps one copy of
  a new id, in the place of the first one (a room's tile order that already had the new id).
* a key whose new id already has a value of its own is a conflict, left as it was -- unless both values are the
  same, and then the old key goes (nothing is lost).
* free-form card configurations (a pop-up's cards, a custom page's view, a custom chip's card, a screen's kiosk
  options) are never rewritten, as HK Frontend's rename.py never does: one that names an old id, whole or inside
  a template, is reported for a person to edit.

Plain data in, plain data out: Mantel Server writes what this answers (settings_store/renames.py).
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping

ENTITY = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+\Z")
MAX_PAIRS = 1000
_NONE = object()

# where a document holds free-form card configurations: (scope, key or "*") -> paths ("*": any key or index)
FREE_FORM: dict[tuple[str, str], tuple[tuple[str, ...], ...]] = {
    ("house", "popups"): (("items", "*", "cards"),),
    ("house", "custom_pages"): (("items", "*", "view"),),
    ("house", "custom_chips"): (("items", "*", "card"),),
    ("house", "settings"): (("weather", "radar"),),
    ("board", "*"): (("kiosk_options",), ("wallpanel_options",)),
}


def pair_errors(pairs: Iterable[Any]) -> dict[str, str]:
    """What is wrong with old -> new pairs, by old id ("" for the list): each an entity id, in the same domain."""
    errors: dict[str, str] = {}
    items = list(pairs)
    if len(items) > MAX_PAIRS:
        return {"": f"at most {MAX_PAIRS} renames"}
    for p in items:
        if not (isinstance(p, (list, tuple)) and len(p) == 2 and all(isinstance(x, str) for x in p)):
            errors[""] = "each rename is [old id, new id]"
            continue
        old, new = p
        if not ENTITY.match(old) or not ENTITY.match(new):
            errors[old] = "not an entity id"
        elif old.split(".", 1)[0] != new.split(".", 1)[0]:
            errors[old] = "a rename stays in its domain"
    return errors


def compose(pairs: Iterable[tuple[str, str]]) -> dict[str, str]:
    """Renames in the order they happened as one map from the ids the settings hold: a -> b then b -> c is a -> c,
    and a swap through a spare id is a swap."""
    out: dict[str, str] = {}
    for old, new in pairs:
        if old == new:
            continue
        for k, v in out.items():
            if v == old:
                out[k] = new
        out.setdefault(old, new)
    return {k: v for k, v in out.items() if k != v}


def free_paths(scope: str, key: str) -> tuple[tuple[str, ...], ...]:
    return FREE_FORM.get((scope, key)) or FREE_FORM.get((scope, "*")) or ()


def mentions(obj: Any, olds: Iterable[str]) -> list[str]:
    """The old ids `obj` names anywhere, whole or inside a string (a template), in the order given."""
    text = json.dumps(obj, ensure_ascii=False)
    return [o for o in olds if re.search(r"(?<![\w])" + re.escape(o) + r"(?![\w])", text)]


@dataclass
class Renamed:
    body: Any
    changed: list[str] = field(default_factory=list)     # paths that now hold a new id
    manual: list[str] = field(default_factory=list)      # free-form paths that still name an old id
    conflicts: list[str] = field(default_factory=list)   # keys left under the old id: the new one has settings


def _canon(v: Any) -> str:
    return json.dumps(v, sort_keys=True, ensure_ascii=False)


def _show(path: tuple) -> str:
    out = ""
    for p in path:
        out += f"[{p}]" if isinstance(p, int) else (f".{p}" if out else str(p))
    return out or "."


def _matches(path: tuple, pattern: tuple[str, ...]) -> bool:
    return len(path) == len(pattern) and all(q == "*" or q == p for p, q in zip(path, pattern))


class _Walk:
    def __init__(self, ren: Mapping[str, str], free: tuple[tuple[str, ...], ...]) -> None:
        self.ren, self.free, self.targets = ren, free, set(ren.values())
        self.out = Renamed(None)

    def value(self, v: Any, path: tuple) -> Any:
        if any(_matches(path, f) for f in self.free):
            named = mentions(v, self.ren)
            if named:
                self.out.manual.append(f"{_show(path)} ({', '.join(named)})")
            return v
        if isinstance(v, str):
            if v in self.ren:
                self.out.changed.append(_show(path))
                return self.ren[v]
            return v
        if isinstance(v, list):
            return self.items(v, path)
        if isinstance(v, dict):
            return self.mapping(v, path)
        return v

    def items(self, v: list, path: tuple) -> list:
        before = len(self.out.changed)
        got = [self.value(x, path + (i,)) for i, x in enumerate(v)]
        if len(self.out.changed) == before:
            return got
        out: list = []
        for x in got:                      # one copy of each new id, where the first one stood
            if isinstance(x, str) and x in self.targets and x in out:
                continue
            out.append(x)
        return out

    def mapping(self, v: dict, path: tuple) -> dict:
        walked = [(k, self.ren.get(k, k) if isinstance(k, str) else k, self.value(x, path + (k,))) for k, x in v.items()]
        kept = {k: x for k, nk, x in walked if k == nk}
        out: dict = {}
        for k, nk, x in walked:
            if k == nk:
                out[k] = x
                continue
            have = out[nk] if nk in out else kept.get(nk, _NONE)
            if have is _NONE:                                         # the new id has no value of its own
                out[nk] = x
                self.out.changed.append(_show(path + (k,)) + " (key)")
            elif _canon(have) == _canon(x):
                self.out.changed.append(_show(path + (k,)) + " (key: the same as the new one's, dropped)")
            else:
                out[k] = x
                self.out.conflicts.append(f"{_show(path + (k,))}: {nk} has settings of its own")
        return out


def rename_doc(body: Any, renames: Mapping[str, str], scope: str = "", key: str = "") -> Renamed:
    """`body` with the old ids of `renames` (compose()'s map) given their new ones, for document `scope`/`key`."""
    w = _Walk(renames, free_paths(scope, key))
    w.out.body = w.value(body, ()) if renames else body
    return w.out
