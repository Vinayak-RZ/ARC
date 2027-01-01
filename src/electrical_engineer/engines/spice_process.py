"""Start ngspice once for any number of decks, with limits, and stop it when a newer run wants the turn.

Starting ngspice costs more than most student circuits take to solve, so a family of curves is one
process that reads one deck after another. Results stream to binary files while it runs, so a run
that is stopped half way still gives the part it finished.
"""

from __future__ import annotations

import subprocess
import tempfile
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path

from electrical_engineer.engines.spice_raw import RawFileError, RawPlot, read_raw

MAX_BYTES = 48_000_000  # all result files of one run together
_LOG_BYTES = 200_000


@dataclass
class DeckRun:
    """What came back: the plots of each deck ([] for one that gave nothing) and why it ended."""

    plots: list[list[RawPlot]] = field(default_factory=list)
    log: str = ""
    stopped: str = ""  # "", "time", "size" or "overtaken"
    error: str = ""
    seconds: float = 0.0


class Turns:
    """One run at a time for each circuit. A newer run stops the older one and takes its place."""

    def __init__(self) -> None:
        self._guard = threading.Lock()
        self._live: dict[str, tuple[threading.Event, threading.Lock, int]] = {}

    @contextmanager
    def turn(self, key: str | None) -> Iterator[threading.Event]:
        """Gives the event that is set when this run has been overtaken, possibly before it began."""
        mine = threading.Event()
        if not key:
            yield mine
            return
        with self._guard:
            older, lock, waiting = self._live.get(key) or (None, threading.Lock(), 0)
            if older:
                older.set()
            self._live[key] = (mine, lock, waiting + 1)
        try:
            with lock:
                yield mine
        finally:
            with self._guard:
                newest, lock, waiting = self._live[key]
                if waiting == 1:
                    del self._live[key]
                else:
                    self._live[key] = (newest, lock, waiting - 1)


def _control(count: int, before: str) -> str:
    lines = ["* arc", ".control", "set noaskquit", *before.splitlines()]
    for i in range(count):
        lines += [f"source d{i}.cir", f"run d{i}.raw", "destroy all", "remcirc"]
    return "\n".join([*lines, "quit 0", ".endc", ".end"]) + "\n"


def _size(folder: Path, count: int) -> int:
    total = 0
    for i in range(count):
        try:
            total += (folder / f"d{i}.raw").stat().st_size
        except OSError:
            continue
    return total


def run_decks(
    exe: str,
    decks: list[str],
    *,
    seconds: float,
    overtaken: threading.Event | None = None,
    max_bytes: int = MAX_BYTES,
    before: str = "",
) -> DeckRun:
    """Run each deck's own analysis. ``decks`` are trusted: cleaned and written by Arc."""
    out = DeckRun()
    started = time.monotonic()
    if overtaken and overtaken.is_set():
        out.stopped = "overtaken"
        return out
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as name:
        tmp = Path(name)
        for i, deck in enumerate(decks):
            (tmp / f"d{i}.cir").write_text(deck, encoding="utf-8")
        (tmp / "main.cir").write_text(_control(len(decks), before), encoding="utf-8")
        with (tmp / "log.txt").open("wb") as log:
            try:
                proc = subprocess.Popen(
                    [exe, "-n", "-b", "main.cir"],
                    stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, cwd=tmp,
                )  # fmt: skip
            except OSError as exc:
                out.error = f"ngspice could not be started: {exc}"
                return out
            try:
                while True:
                    try:
                        proc.wait(timeout=0.02)
                        break
                    except subprocess.TimeoutExpired:
                        pass
                    if overtaken and overtaken.is_set():
                        out.stopped = "overtaken"
                    elif time.monotonic() - started > seconds:
                        out.stopped = "time"
                    elif _size(tmp, len(decks)) > max_bytes:
                        out.stopped = "size"
                    if out.stopped:
                        break
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
        out.seconds = time.monotonic() - started
        if out.stopped == "overtaken":
            return out
        with (tmp / "log.txt").open("rb") as f:
            out.log = f.read(_LOG_BYTES).decode("utf-8", errors="replace").strip()
        for i in range(len(decks)):
            raw = tmp / f"d{i}.raw"
            plots: list[RawPlot] = []
            if raw.is_file():
                with raw.open("rb") as f:
                    data = f.read(max_bytes + 1_000_000)
                try:
                    plots = [p for p in read_raw(data, partial=True) if len(p.data)]
                except RawFileError as exc:
                    out.error = out.error or f"The ngspice result could not be read: {exc}"
            out.plots.append(plots)
    return out
