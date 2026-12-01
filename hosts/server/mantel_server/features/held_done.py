"""DONE, HELD: a machine's finished, kept until someone unloads it -- the part Laundry (phase 22, features/laundry.py) and the
Dishwasher (phase 39, features/dishwasher.py) share.

Most machines say they finished for a moment and then go back to off, and a power monitor never says it at all, so the
feature that watches a machine holds its Done here: one row per machine in its own table (laundry_done, dishwasher_done:
machine_id, since, words), kept across a restart, gone by the Clear key, the machine running again (the feature's call) or
Clear After hours from `since` (0 is until cleared). The feature publishes the rows in its own sensor, for every screen.
"""
from __future__ import annotations

import logging
import re
from typing import Any

_TABLE = re.compile(r"^[a-z_]{1,40}$")


class HeldDone:
    def __init__(self, db: Any, table: str, log: logging.Logger) -> None:
        if not _TABLE.match(table):
            raise ValueError(table)
        self.db, self.table, self.log = db, table, log
        self.rows: dict[str, dict[str, Any]] = {
            r[0]: {"since": r[1], "words": r[2]} for r in db.execute(f"SELECT machine_id, since, words FROM {table}")}

    def __contains__(self, machine: str) -> bool:
        return machine in self.rows

    def hold(self, machine: str, since: float, words: str = "Done") -> None:
        self.rows[machine] = {"since": since, "words": words}
        with self.db:
            self.db.execute(f"INSERT OR REPLACE INTO {self.table} (machine_id, since, words) VALUES (?,?,?)", (machine, since, words))

    def drop(self, machine: str) -> bool:
        """This machine's Done gone; False when there was none."""
        if machine not in self.rows:
            return False
        self.rows.pop(machine)
        with self.db:
            self.db.execute(f"DELETE FROM {self.table} WHERE machine_id = ?", (machine,))
        return True

    def clear(self, machine: Any) -> dict[str, Any]:
        """The Clear key: this machine's Done is gone for every screen."""
        if not isinstance(machine, str) or not self.drop(machine):
            return {"cleared": False, "reason": "not_done"}
        self.log.info("%s: Done cleared", machine)
        return {"cleared": True}

    def expire(self, hours: int, now: float) -> list[str]:
        """The Done rows Clear After hours old, gone; the machines they were."""
        gone = [k for k, row in self.rows.items() if hours > 0 and now - row["since"] >= hours * 3600.0]
        for k in gone:
            self.drop(k)
            self.log.info("%s: Done cleared by itself (%d h)", k, hours)
        return gone

    def published(self) -> dict[str, dict[str, Any]]:
        return {k: dict(row) for k, row in sorted(self.rows.items())}
