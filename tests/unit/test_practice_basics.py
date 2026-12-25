"""Every fundamentals answer, worked out a second way."""

import cmath
import math
import re
from collections.abc import Callable
from pathlib import Path

import numpy as np
import pytest
import yaml

from electrical_engineer.engines.circuit_mna import mna_solve
from electrical_engineer.engines.solvers.basics import BASICS, shown_basic
from electrical_engineer.engines.solvers.forms import FORMS, as_given
from electrical_engineer.engines.solvers.practice import question


def _node(cir: str, probe: str = "v(2)", **how) -> float:
    return mna_solve(cir, probe=probe, **how)["value"]


def _induced(p: dict) -> float:
    """The field at the stator turns 2f/poles times a second. The rotor falls behind by the slip."""
    return (2 * p["f"] / p["poles"]) * 60 * (100 - p["s"]) / 100


def _dispatch(p: dict) -> float:
    grid = np.linspace(-1000, 2000, 3_000_001)
    other = p["load"] - grid
    return float(grid[np.argmin(p["b1"] * grid + p["c1"] * grid**2 + p["b2"] * other + p["c2"] * other**2)])


def _earth(p: dict) -> float:
    """Solve the phase quantities: line a at zero volts, no current in b and c."""
    a = cmath.exp(2j * math.pi / 3)
    t = np.array([[1, 1, 1], [1, a * a, a], [1, a, a * a]])  # phase from (0, 1, 2)
    z = t @ np.diag([1j * p["z0"], 1j * p["z1"], 1j * p["z2"]]) @ np.linalg.inv(t)
    return abs(p["e"] / z[0, 0])


def _corrected(p: dict) -> float:
    """The capacitor and the load together must have the wanted power factor. Bisect for it."""
    y = p["p"] / (p["v"] ** 2) * (1 - 1j * math.tan(math.acos(p["pf1"])))
    low, high = 0.0, 1e-2
    for _ in range(100):
        mid = (low + high) / 2
        total = y + 2j * math.pi * p["f"] * mid
        low, high = (mid, high) if total.imag < 0 and total.real / abs(total) < p["pf2"] else (low, mid)
    return low


def _power(p: dict) -> float:
    e, v = cmath.rect(p["e"], math.radians(p["d"])), complex(p["v"])
    return 3 * (v * ((e - v) / (1j * p["x"])).conjugate()).real


def _efficiency(p: dict) -> float:
    x = np.linspace(0.05, 1.5, 1_450_001)
    return float(x[np.argmax(x * 1e4 / (x * 1e4 + p["pi"] + x**2 * p["pc"]))])


SECOND_WAY: dict[str, Callable[[dict], float]] = {
    "divider": lambda p: _node(f"V1 1 0 {p['v']}\nR1 1 2 {p['r1']}\nR2 2 0 {p['r2']}"),
    "parallel": lambda p: -_node(f"V1 1 0 {p['v']}\nR1 1 0 {p['r1']}\nR2 1 0 {p['r2']}", "i(v1)"),
    "node": lambda p: _node(f"V1 1 0 {p['v1']}\nR1 1 2 {p['r1']}\nV2 3 0 {p['v2']}\nR2 3 2 {p['r2']}\nR3 2 0 {p['r3']}"),
    "thevenin": lambda p: _node(f"V1 1 0 0\nR1 1 3 {p['r1']}\nR2 3 0 {p['r2']}\nR3 3 2 {p['r3']}\nI1 0 2 1"),
    "rc_charge": lambda p: _node(f"V1 1 0 {p['v']}\nR1 1 2 {p['r']}\nC1 2 0 {p['c']}", analysis="tran", t_s=p["n"] * p["r"] * p["c"]),
    "rlc_damping": lambda p: -sum(np.roots([p["l"], p["r"], 1 / p["c"]])).real / 2 * math.sqrt(p["l"] * p["c"]),
    "pf_correction": _corrected,
    "three_phase_power": lambda p: 3 * (p["v"] / math.sqrt(3)) * p["i"] * p["pf"],
    "diode_average": lambda p: float(np.mean(np.abs(p["v"] * math.sqrt(2) * np.sin(np.linspace(0, math.pi, 400_001))))),
    "eigen": lambda p: float(max(np.linalg.eigvals(np.array([p["a"], p["b"]])).real)),
    "decibels": lambda p: 10 * math.log10(p["g"] ** 2),
    "routh_limit": lambda p: next(k for k in np.arange(0.5, 100, 0.5) if max(np.roots([1, p["a"], p["b"], k + 1e-6]).real) > 0),
    "ss_error": lambda p: 1 - p["k"] / (p["a"] + p["k"]),
    "refer": lambda p: p["v1"] / ((p["v2"] / p["r"]) * p["v2"] / p["v1"]),
    "best_load": _efficiency,
    "dc_speed": lambda p: (p["v"] * p["i"] - p["i"] ** 2 * p["ra"]) / (p["k"] * p["i"]) * 60 / (2 * math.pi),
    "slip": _induced,
    "power_angle": _power,
    "meter_loading": lambda p: _node(f"V1 1 0 {p['v']}\nR1 1 2 {p['r']}\nR2 2 0 {p['r']}\nR3 2 0 {p['rm']}"),
    "rebase": lambda p: p["z"] * (p["v1"] ** 2 / p["s1"]) / (p["v2"] ** 2 / p["s2"]),
    "fault_current": lambda p: p["v"] / math.sqrt(3) / (p["x"] * p["v"] ** 2 / p["s"]),
    "earth_fault": _earth,
    "surge": lambda p: p["v"] * (1 + (p["z2"] - p["z1"]) / (p["z2"] + p["z1"])),
    "dispatch": _dispatch,
}


@pytest.mark.parametrize("name", BASICS)
def test_the_answer_agrees_with_a_second_way(name: str) -> None:
    seen = set()
    for seed in range(12):
        p = question(name, seed)
        value = BASICS[name].answer(**p)
        assert value == pytest.approx(SECOND_WAY[name](p), rel=2e-5), p
        assert math.isfinite(value) and abs(value) > 1e-9
        seen.add(repr(p))
    assert len(seen) >= 3


def test_each_belongs_to_a_topic_and_reads_like_a_question() -> None:
    graph = Path(__file__).resolve().parents[2] / "src/electrical_engineer/learn/revision_graph.yaml"
    topics = {c["id"] for c in yaml.safe_load(graph.read_text(encoding="utf-8"))["concepts"]}
    assert not set(BASICS) & set(FORMS)
    for name, b in BASICS.items():
        assert b.topic in topics, name
        rows = shown_basic(b, question(name, 1))
        assert len({r["label"] for r in rows}) == len(rows)
        assert not any(re.search(r"\d{5}|e[-+]\d", r["value"]) for r in rows), rows


def test_a_given_value_reads_as_on_paper() -> None:
    for value, unit, words in [(47e3, "Ω", "47 kΩ"), (2200, "Ω", "2.2 kΩ"), (560, "Ω", "560 Ω"), (0.01, "H", "0.01 H"), (1e-6, "F", "1 µF"), (4000, "A", "4000 A"), (0.8, "", "0.8"), (30, "°", "30°"), (100e6, "VA", "100 MVA"), (0, "V", "0 V"), (4.7e-3, "H", "4.7 mH")]:
        assert as_given(value, unit) == words
