"""Every drawing Arc can make: is it the circuit it says it is?

The wires as the browser draws them are checked by ``ui/src/studio-engine/drawings.test.js``, on
the same drawings: ``python tests/unit/test_drawings.py`` writes them to ``drawings.json``.
"""

from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path

import numpy as np
import pytest

from electrical_engineer.catalog import load_recipe_meta
from electrical_engineer.engines.solvers import SPECS
from electrical_engineer.engines.solvers.forms import FORMS
from electrical_engineer.visual_kit.diagram_spec import diagram_for_run
from electrical_engineer.visual_kit.diagram_study import STUDY_BUILDERS
from electrical_engineer.visual_kit.diagram_validate import COMPONENT_PINS, DRAWN, validate_diagram

FIXTURE = Path(__file__).parents[2] / "ui/src/studio-engine/drawings.json"

_GENERAL = {
    "divider": ("solve-circuit-problem", {"kind": "voltage_divider", "vin": 10, "r1": 1000, "r2": 47000}),
    "series-rlc": ("series-rlc-transient", {"kind": "series_rlc", "v_step": 10, "r_ohm": 10, "l_h": 0.01, "c_f": 1e-4}),
    "control": ("solve-control-problem", {"num": [10, 5], "den": [1, 3, 2, 0]}),
    "control-text": ("solve-control-problem", {"tf": "1/(s+1)"}),
    "digital": ("solve-digital-control-problem", {"num": [0.1], "den": [1, -0.5], "ts": 0.01}),
    "sampled": ("solve-digital-control-problem", {"continuous_num": [1], "continuous_den": [1, 1], "ts": 0.1}),
    "fault-lg": ("simulate-power-fault", {"fault_type": "LG", "z1_pu": 0.1, "z2_pu": 0.1, "z0_pu": 0.3}),
    "fault-plain": ("symmetrical-fault-study", {}),
    "protection": ("study-protection-setting", {"ct_primary_a": 300, "ct_secondary_a": 5, "relay_pickup_a": 2, "fault_current_a": 900}),
    "dc-drive": ("solve-drives-problem", {"kind": "dc", "v_dc": 120, "ra_ohm": 1, "k_torque": 0.5, "t_load_nm": 5}),
    "swing": ("smib-swing-study", {"pm_pu": 0.9, "pmax_pre_pu": 2.0, "pmax_fault_pu": 0.5, "pmax_post_pu": 1.5}),
    "dispatch": ("ed-lambda-study", {"PD": 500, "a": [500, 400, 200], "b": [5.3, 5.5, 5.8], "c": [0.004, 0.006, 0.009], "pmin": [50, 30, 20], "pmax": [300, 150, 120]}),
    "buck": ("study-power-electronics-v2", {"solver": "ccm_buck", "vin": 12, "vout": 5, "l": 47e-6, "c": 1e-4, "fs": 1e5, "i_out": 1.0}),
}
_EXTRA = {
    "bridge_balance": {"r1": 100, "r2": 1000, "r3": 235, "r4": 500, "c1": 1e-6, "c2": 1e-9, "c4": 2e-9, "f_hz": 50},
    "opamp_config": {"vin": [0.5, 0.2, 0.1], "rf": 10000, "r1": 1000, "r2": 1000, "r3": 10000},
    "meter_range_extension": {"i_range": 1, "v_range": 100},
    "rectifier_1ph": {"io_a": 10},
}


def cases() -> dict[str, tuple[str, dict]]:
    """Each form of Solve, once for every choice it offers, the recipe samples, and the other recipes."""
    out = dict(_GENERAL)
    for solver, meta in FORMS.items():
        problem = {**meta["example"], **_EXTRA.get(solver, {})}
        out[solver] = (meta["recipe"], problem)
        for param in SPECS[solver].params:
            for choice in param.choices:
                out[f"{solver}-{param.name}-{choice}"] = (meta["recipe"], {**problem, param.name: choice})
    for recipe in STUDY_BUILDERS:
        sample = load_recipe_meta(recipe).get("sample_problem") or {}
        out[f"sample-{recipe}"] = (recipe, {k: v for k, v in sample.items() if k not in {"expected", "tol"}})
        out[f"empty-{recipe}"] = (recipe, {})
    return out


def diagrams() -> dict[str, dict]:
    made = {name: diagram_for_run(None, *case) for name, case in cases().items()}
    return {name: d for name, d in made.items() if d}


@lru_cache
def drawn() -> dict[str, dict]:
    """The drawings without the curves, each different one once."""
    seen: dict[str, str] = {}
    for name, d in diagrams().items():
        for panel in d["panels"]:
            if panel["kind"] in DRAWN:
                seen.setdefault(json.dumps(panel, ensure_ascii=False, separators=(",", ":")), name)
    return {name: json.loads(text) for text, name in seen.items()}


def fixture_text() -> str:
    rows = [f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in drawn().items()]
    pins = json.dumps(COMPONENT_PINS)
    return '{\n"terminals": ' + pins + ',\n"drawings": {\n' + ",\n".join(rows) + "\n}\n}\n"


def nets(panel: dict) -> dict[str, str]:
    """Terminal -> net name. Every ground symbol is the same net."""
    parent: dict[str, str] = {}

    def find(a: str) -> str:
        parent.setdefault(a, a)
        while parent[a] != a:
            a = parent[a]
        return a

    for wire in panel["wires"]:
        parent[find(wire["from"])] = find(wire["to"])
    for part in panel["components"]:
        if part["type"] == "ground":
            parent[find(f"{part['id']}.a")] = find("ground")
    return {t: find(t) for t in list(parent)}


def test_the_browser_test_has_these_drawings() -> None:
    assert FIXTURE.read_text(encoding="utf-8") == fixture_text(), "run: python tests/unit/test_drawings.py"


@pytest.mark.parametrize("name", cases())
def test_diagram_is_valid(name: str) -> None:
    d = diagram_for_run(None, *cases()[name])
    if d is None:
        return
    assert validate_diagram(d) == []
    for panel in d["panels"]:
        if panel["kind"] in DRAWN:
            for part in panel["components"]:
                assert all(float(v * 2).is_integer() for v in part["at"]), f"{part['id']} is off the grid"
            continue
        points = [xy for s in panel["series"] for xy in s["points"]]
        assert points and np.isfinite(points).all(), panel["title"]


@pytest.mark.parametrize("name", [n for n, p in drawn().items() if p["kind"] == "schematic"])
def test_no_part_is_loose_or_shorted(name: str) -> None:
    panel = drawn()[name]
    at = nets(panel)
    members: dict[str, list[str]] = {}
    for terminal, net in at.items():
        members.setdefault(net, []).append(terminal)
    for part in panel["components"]:
        ends = [f"{part['id']}.{pin}" for pin in COMPONENT_PINS[part["type"]]]
        for end in ends:
            assert end in at and len(members[at[end]]) > 1, f"{end} is not connected"
        if part["type"] == "opamp":
            ends.remove(f"{part['id']}.out")  # a follower joins its output to one input
        assert len({at[e] for e in ends}) == len(ends), f"{part['id']} is shorted"


def _solve(panel: dict, values: dict[str, complex], omega: float = 1.0) -> dict[str, complex]:
    """Node voltages of a drawn circuit of R, L, C and one source of 1 V, by nodal analysis."""
    at = nets(panel)
    source = next(c for c in panel["components"] if c["type"] in {"vsource", "acsource"})
    low = at[f"{source['id']}.n"]
    names = sorted(set(at.values()) - {low})
    m, rhs = np.zeros((len(names) + 1,) * 2, complex), np.zeros(len(names) + 1, complex)
    row = {n: i for i, n in enumerate(names)}
    for c in panel["components"]:
        if c["type"] not in {"resistor", "inductor", "capacitor", "meter"}:
            continue
        v = values.get(c["id"], 1e9)
        y = 1 / (1j * omega * v) if c["type"] == "inductor" else 1j * omega * v if c["type"] == "capacitor" else 1 / v
        a, b = at[f"{c['id']}.a"], at[f"{c['id']}.b"]
        for p, q in ((a, b), (b, a)):
            if p in row:
                m[row[p], row[p]] += y
                if q in row:
                    m[row[p], row[q]] -= y
    hot = row[at[f"{source['id']}.p"]]
    m[hot, -1] = m[-1, hot] = rhs[-1] = 1
    x = np.linalg.solve(m, rhs)
    volts = {n: x[i] for n, i in row.items()} | {low: 0j}
    return {t: volts[n] for t, n in at.items()}


@pytest.mark.parametrize("kind", ["wheatstone", "maxwell", "schering"])
def test_drawn_bridge_balances_at_the_answer(kind: str) -> None:
    """The arms are where the balance equation has them: with the solver's answer the detector reads zero."""
    problem = {**_EXTRA["bridge_balance"], "bridge": kind}
    out = SPECS["bridge_balance"].fn(**problem)
    panel = next(p for p in diagram_for_run(None, "bridge-balance-study", problem)["panels"] if p["kind"] == "schematic")
    answer = {"rx": out.get("rx_ohm", out["unknown"]), "lx": out.get("lx_H"), "cx": out.get("cx_F")}
    omega = 2 * math.pi * 50
    v = _solve(panel, {**problem, **answer}, omega)
    assert abs(v["d.a"] - v["d.b"]) < 1e-9
    v = _solve(panel, {**problem, **answer, "r3": 1.1 * problem["r3"]}, omega)
    assert abs(v["d.a"] - v["d.b"]) > 1e-6


def test_given_values_are_on_the_parts_and_the_unknown_is_marked() -> None:
    panel = diagram_for_run(None, "bridge-balance-study", {"bridge": "wheatstone", "r1": 100, "r2": 1000, "r3": 235})["panels"][0]
    parts = {p["id"]: p for p in panel["components"]}
    assert [parts[r]["value"] for r in ("r1", "r2", "r3")] == ["100 Ω", "1 kΩ", "235 Ω"]
    assert parts["rx"]["unknown"] and "value" not in parts["rx"]
    assert "d" in parts


def test_bridge_curve_crosses_zero_at_balance() -> None:
    curve = diagram_for_run(None, "bridge-balance-study", {"bridge": "wheatstone", "r1": 100, "r2": 1000, "r3": 235})["panels"][1]
    assert curve["markers"][0]["x"] == pytest.approx(2350)
    points = curve["series"][0]["points"]
    assert points[0][1] > 0 > points[-1][1]
    assert min(points, key=lambda p: abs(p[0] - 2350))[1] == pytest.approx(0, abs=1e-9)


def test_no_value_is_invented() -> None:
    for name, panel in drawn().items():
        if name.startswith("empty-"):
            assert not [p for p in panel["components"] if p.get("value") and p["type"] != "block"], name


if __name__ == "__main__":
    FIXTURE.write_text(fixture_text(), encoding="utf-8", newline="\n")
    print(f"{len(drawn())} drawings")
