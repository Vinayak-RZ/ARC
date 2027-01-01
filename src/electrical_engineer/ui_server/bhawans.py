"""The hostel board of the motor challenge: how many fixes each Bhawan has, and its fastest.

Nothing about who fixed it is kept. The names are the student Bhawans listed by IIT Roorkee's
Students' Welfare office (iitr.ac.in, officials list of 18 March 2026).
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

_LOG = logging.getLogger(__name__)

BHAWANS = tuple(
    f"{name} Bhawan"
    for name in (
        "Azad", "Cautley", "Ganga", "Govind", "Himalaya", "Indira", "Jawahar", "Kasturba",
        "Malviya", "Radhakrishnan", "Rajendra", "Rajiv", "Ravindra", "Sarojini", "Vigyan", "Vivekanand",
    )
)  # fmt: skip
# Three faults and a few seconds for the crate to rise: nobody finishes faster than this.
MIN_SECONDS = 5
MAX_SECONDS = 3600


def check(bhawan: object, seconds: object) -> None:
    if not isinstance(bhawan, str) or bhawan not in BHAWANS:
        raise ValueError("Choose a Bhawan from the list.")
    if type(seconds) is not int or not MIN_SECONDS <= seconds <= MAX_SECONDS:
        raise ValueError(f"The time must be a whole number of seconds from {MIN_SECONDS} to {MAX_SECONDS}.")


def ranked(saved: dict[str, dict]) -> dict:
    rows = [{"bhawan": name, **saved.get(name, {"fixes": 0, "best_s": None})} for name in BHAWANS]
    rows.sort(key=lambda r: (-r["fixes"], r["best_s"] or MAX_SECONDS + 1, r["bhawan"]))
    return {"bhawans": rows}


class Board:
    """Kept in one small file. The hosted server is one process, and ``add`` never waits."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._rows = {name: {"fixes": 0, "best_s": None} for name in BHAWANS}
        if not path.is_file():
            return
        try:
            saved = json.loads(path.read_text(encoding="utf-8"))
            for name, row in saved.items():
                if name in self._rows:
                    self._rows[name] = {"fixes": int(row["fixes"]), "best_s": row["best_s"]}
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            _LOG.warning("the Bhawan board could not be read; it is kept beside a new one", exc_info=True)
            os.replace(path, path.with_suffix(".damaged"))

    def add(self, bhawan: object, seconds: object) -> None:
        """Count one fix. Raises ValueError for an unknown Bhawan or an impossible time."""
        check(bhawan, seconds)
        row = self._rows[bhawan]
        row["fixes"] += 1
        row["best_s"] = seconds if row["best_s"] is None else min(seconds, row["best_s"])
        part = self.path.with_suffix(".part")
        part.write_text(json.dumps(self._rows), encoding="utf-8")
        os.replace(part, self.path)

    def table(self) -> dict:
        return ranked(self._rows)
