-- The Dishwasher (hk_core/dishwasher.py, mantel_server/features/dishwasher.py; docs/phase39/DISHWASHER.md).
-- Its Done, held until someone clears it, as Laundry's is (held_done.py): one row per dishwasher, kept across a restart.
CREATE TABLE dishwasher_done (
    machine_id TEXT PRIMARY KEY,
    since      REAL NOT NULL,
    words      TEXT NOT NULL DEFAULT 'Done'
);
-- The runs it was seen to make, read from its watts (hk_core/power_runs.py): the usual run (time left) is learned from them.
CREATE TABLE dishwasher_runs (
    machine_id TEXT NOT NULL,
    start      REAL NOT NULL,
    end        REAL NOT NULL,
    kwh        REAL,
    heats      INTEGER NOT NULL DEFAULT 0,
    phases     TEXT NOT NULL DEFAULT '{}',
    trace      TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (machine_id, start)
);
