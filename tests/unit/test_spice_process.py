"""One process for many decks, one run at a time for each circuit, and thinning that keeps peaks."""

from __future__ import annotations

import itertools
import math
import threading
import time

import numpy as np
import pytest

from electrical_engineer.engines import spice_process as sp
from electrical_engineer.engines import spice_runner as sr

needs_ngspice = pytest.mark.skipif(sr._ngspice_executable() is None, reason="ngspice is not installed")
RC = "* rc\nV1 1 0 {v}\nR1 1 2 1k\nC1 2 0 1u\n.tran 1e-5 {stop} 0 {step} uic\n.end\n"


def test_a_fast_ring_keeps_its_peaks_and_its_rate() -> None:
    """50.3 kHz for 20 ms. Skipping samples showed 9.8 kHz and lost the highest peak."""
    f, a = 50_300.0, 2000.0
    t = np.linspace(0, 20e-3, 80_000)
    v = 10 - 10 * np.exp(-a * t) * np.cos(2 * math.pi * f * t)
    kept = sr._downsample_series(list(zip(t.tolist(), v.tolist(), strict=True)), max_points=800)
    assert len(kept) <= 800
    assert max(y for _, y in kept) == v.max()
    assert min(y for _, y in kept) == v.min()
    slices = np.linspace(0, 20e-3, 400)
    for lo, hi in itertools.pairwise(slices[1:20]):
        band = [y for x, y in kept if lo <= x < hi]
        assert max(band) - min(band) == pytest.approx(np.ptp(v[(t >= lo) & (t < hi)]), rel=0.15)


def test_the_newest_run_for_a_circuit_wins() -> None:
    turns, order = sp.Turns(), []

    def run(name: str, key: str) -> None:
        with turns.turn(key) as overtaken:
            if overtaken.is_set():
                order.append(f"{name} never ran")
                return
            order.append(f"{name} {'stopped' if overtaken.wait(0.5) else 'finished'}")

    threads = [threading.Thread(target=run, args=a) for a in (("a", "k"), ("b", "k"), ("other", "z"), ("c", "k"))]
    for t in threads:
        t.start()
        time.sleep(0.03)
    for t in threads:
        t.join()
    assert sorted(order) == ["a stopped", "b stopped", "c finished", "other finished"]
    assert not turns._live


@needs_ngspice
def test_many_decks_one_process() -> None:
    exe = sr._ngspice_executable()
    got = sp.run_decks(exe, [RC.format(v=v, stop="1m", step="1e-5") for v in (5, 10)], seconds=10)
    assert not got.stopped and not got.error
    ends = [plots[0].column("v(2)")[-1] for plots in got.plots]
    assert ends == pytest.approx([5 * (1 - math.exp(-1)), 10 * (1 - math.exp(-1))], rel=1e-3)


@needs_ngspice
def test_a_run_cut_short_returns_what_it_had_done() -> None:
    exe = sr._ngspice_executable()
    got = sp.run_decks(exe, [RC.format(v=5, stop="10", step="1e-6")], seconds=10, max_bytes=300_000)
    assert got.stopped == "size"
    t, v = got.plots[0][0].data[:, 0], got.plots[0][0].column("v(2)")
    assert 0 < t[-1] < 10
    assert v[-1] == pytest.approx(5 * (1 - math.exp(-t[-1] / 1e-3)), rel=1e-3)
