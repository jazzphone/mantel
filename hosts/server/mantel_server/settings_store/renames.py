"""Renamed entities in Mantel's settings (docs/development/Design-Notes.md "Renamed entities").

hk_core works out one document (``hk_core.settings.renames``); this runs it over the documents the settings feed
refreshes, checks each changed one as a restore is checked (Mantel's feature settings by their own checks too),
and says what it would write and what it left:

* ``REWRITTEN``: the house documents changed here. Every screen, wall tablet and person is changed as well.
* every other house document (a feature host's own: Intercom, Apple TV alerts, cameras...) is only read, and
  reported when it names an old id: its host keeps its own copy, which a write here would not reach.
* ``house/catalog`` is HK's choice lists, never an entity's settings.

Who writes it: ``SettingsService.follow_renames`` (Home Assistant renamed something: ha_client's ``on_renames``)
and the ``mantel/settings/rename`` save (an Owner, or an assistant's ``settings_rename``).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable

from hk_core.settings import renames as R

from .docs import SettingsError

REWRITTEN = ("settings", "accessories", "popups", "custom_pages", "custom_chips", "music", "mantel_features")
NEVER = ("catalog",)


@dataclass
class RenamePlan:
    writes: list[tuple[str, str, dict]] = field(default_factory=list)
    expect: dict[tuple[str, str], int] = field(default_factory=dict)
    changed: dict[str, list[str]] = field(default_factory=dict)     # "scope/key" -> paths
    manual: dict[str, list[str]] = field(default_factory=dict)      # "scope/key" -> what a person edits
    conflicts: dict[str, list[str]] = field(default_factory=dict)
    refused: dict[str, str] = field(default_factory=dict)           # "scope/key" -> why it was left whole

    def report(self) -> dict[str, Any]:
        return {"changed": self.changed, "manual": self.manual, "conflicts": self.conflicts, "refused": self.refused}

    def empty(self) -> bool:
        return not any((self.writes, self.manual, self.conflicts, self.refused))


def _check_features(body: dict) -> None:
    from ..features.settings import check_settings
    try:
        check_settings(body)
    except ValueError as exc:
        raise SettingsError("invalid", f"house/mantel_features would not pass its checks ({exc})") from None


def plan(store: Any, renames: dict[str, str], check: Callable[[str, str, dict], None]) -> RenamePlan:
    """What following ``renames`` (R.compose's map) changes in every settings document. ``check(scope, key,
    body)`` raises SettingsError for a document that may not be stored so (ThinModel.check_document)."""
    out = RenamePlan()
    if not renames:
        return out
    for scope in ("house", "board", "tablet", "user"):
        for key, doc in store.docs(scope).items():
            name = f"{scope}/{key}"
            if scope == "house" and key in NEVER:
                continue
            if scope == "house" and key not in REWRITTEN:
                named = R.mentions(doc.body, renames)
                if named:
                    out.manual[name] = [f"names {', '.join(named)} (its own page in Mantel Settings)"]
                continue
            got = R.rename_doc(doc.body, renames, scope, key)
            if got.manual:
                out.manual[name] = got.manual
            if got.conflicts:
                out.conflicts[name] = got.conflicts
            if not got.changed:
                continue
            try:
                check(scope, key, got.body)
                if name == "house/mantel_features":
                    _check_features(got.body)
            except SettingsError as exc:
                out.refused[name] = str(exc)
                continue
            out.writes.append((scope, key, got.body))
            out.expect[(scope, key)] = doc.version
            out.changed[name] = got.changed
    return out
