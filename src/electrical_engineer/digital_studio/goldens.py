"""Reference diagrams for Digital Studio."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any


def sequence_detector_101() -> dict[str, Any]:
    """Moore machine that asserts z=1 in state S3 after seeing input pattern 101."""
    return {
        "schema": "arc.digital_studio.v1",
        "id": "golden-seq-101",
        "title": "Sequence detector 101",
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {
            "states": [
                {"id": "S0", "x": 80, "y": 120, "label": "S0", "output": "0", "initial": True},
                {"id": "S1", "x": 240, "y": 120, "label": "S1", "output": "0", "initial": False},
                {"id": "S2", "x": 400, "y": 120, "label": "S2", "output": "0", "initial": False},
                {"id": "S3", "x": 560, "y": 120, "label": "S3", "output": "1", "initial": False},
            ],
            "transitions": [
                {"id": "t01", "from": "S0", "to": "S0", "input": "0", "output": None},
                {"id": "t02", "from": "S0", "to": "S1", "input": "1", "output": None},
                {"id": "t11", "from": "S1", "to": "S1", "input": "1", "output": None},
                {"id": "t12", "from": "S1", "to": "S2", "input": "0", "output": None},
                {"id": "t20", "from": "S2", "to": "S0", "input": "0", "output": None},
                {"id": "t23", "from": "S2", "to": "S3", "input": "1", "output": None},
                {"id": "t32", "from": "S3", "to": "S2", "input": "0", "output": None},
                {"id": "t31", "from": "S3", "to": "S1", "input": "1", "output": None},
            ],
        },
        "transition_table": {"rows": []},
        "combinational": {
            "n_vars": 3,
            "var_names": ["A", "B", "C"],
            "minterms": [],
            "dont_cares": [],
            "truth_rows": [],
        },
        "meta": {
            "machine_type": "moore",
            "sync": "from_fsm",
            "active_panel": "fsm",
            "sim_example": "1011",
            "sim_expected_output": "0010",
            "sim_expected_final": "S1",
        },
    }


def kmap_three_var() -> dict[str, Any]:
    """Combinational focus: F(A,B,C) = Σ(1,3,7)."""
    return {
        "schema": "arc.digital_studio.v1",
        "id": "golden-kmap-3",
        "title": "3-var K-map Σ(1,3,7)",
        "inputs": ["A", "B", "C"],
        "outputs": ["F"],
        "fsm": {"states": [], "transitions": []},
        "transition_table": {"rows": []},
        "combinational": {
            "n_vars": 3,
            "var_names": ["A", "B", "C"],
            "minterms": [1, 3, 7],
            "dont_cares": [],
            "truth_rows": [],
        },
        "meta": {
            "machine_type": "moore",
            "sync": "from_fsm",
            "active_panel": "kmap",
            "expected_sop_contains": "C",
        },
    }


def traffic_light_stub() -> dict[str, Any]:
    """Two-state stub for template picker."""
    return {
        "schema": "arc.digital_studio.v1",
        "id": "golden-traffic",
        "title": "Traffic light (2-state)",
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {
            "states": [
                {"id": "G", "x": 120, "y": 140, "label": "Green", "output": "1", "initial": True},
                {"id": "R", "x": 360, "y": 140, "label": "Red", "output": "0", "initial": False},
            ],
            "transitions": [
                {"id": "tg0", "from": "G", "to": "G", "input": "0", "output": None},
                {"id": "tg1", "from": "G", "to": "R", "input": "1", "output": None},
                {"id": "tr0", "from": "R", "to": "R", "input": "0", "output": None},
                {"id": "tr1", "from": "R", "to": "G", "input": "1", "output": None},
            ],
        },
        "transition_table": {"rows": []},
        "combinational": {
            "n_vars": 2,
            "var_names": ["A", "B"],
            "minterms": [],
            "dont_cares": [],
            "truth_rows": [],
        },
        "meta": {"machine_type": "moore", "sync": "from_fsm", "active_panel": "fsm"},
    }


def _logic_diagram(gid: str, title: str, logic: dict[str, Any]) -> dict[str, Any]:
    return {
        "schema": "arc.digital_studio.v1",
        "id": gid,
        "title": title,
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {"states": [], "transitions": []},
        "transition_table": {"rows": []},
        "combinational": {
            "n_vars": 3,
            "var_names": ["A", "B", "C"],
            "minterms": [],
            "dont_cares": [],
            "truth_rows": [],
        },
        "logic": logic,
        "meta": {"machine_type": "moore", "sync": "from_fsm", "active_panel": "fsm", "active_view": "logic"},
    }


def _gate(gid: str, gtype: str, inputs: list[str], tpd: float, x: float, y: float) -> dict[str, Any]:
    return {"id": gid, "type": gtype, "inputs": inputs, "tpd_ns": tpd, "x": x, "y": y}


def hazard_static1() -> dict[str, Any]:
    """F = AB' + BC with 2 ns gates: static-1 hazard for A=1, C=1 while B falls."""
    from electrical_engineer.digital_studio.timing import from_sop

    logic = from_sop(["A", "B", "C"], {"F": "AB' + BC"}, 2.0)
    return _logic_diagram("golden-hazard-static1", "Static-1 hazard: F = AB' + BC", logic)


def full_adder_carry() -> dict[str, Any]:
    """Cout = AB + BCin + ACin (2 ns gates) and Sum = A xor B xor Cin (3 ns XORs)."""
    from electrical_engineer.digital_studio.timing import from_sop, parse_logic

    base = from_sop(["A", "B", "Cin"], {"Cout": "AB + BCin + ACin"}, 2.0)
    base["gates"] += [
        _gate("x1", "XOR", ["A", "B"], 3.0, 160, 260),
        _gate("x2", "XOR", ["x1", "Cin"], 3.0, 320, 260),
    ]
    base["outputs"].append({"id": "Sum", "from": "x2", "x": 640, "y": 260})
    return _logic_diagram("golden-full-adder", "Full adder carry and sum", parse_logic(base))


def ripple_carry_2bit() -> dict[str, Any]:
    """2-bit ripple-carry adder; the critical path runs through the carry chain."""
    from electrical_engineer.digital_studio.timing import parse_logic

    ins = [("A0", 0), ("B0", 60), ("A1", 160), ("B1", 220), ("Cin", 320)]
    logic = {
        "inputs": [{"id": n, "x": 0, "y": y} for n, y in ins],
        "gates": [
            _gate("x0", "XOR", ["A0", "B0"], 3.0, 160, 0),
            _gate("a0", "AND", ["A0", "B0"], 2.0, 160, 80),
            _gate("t0", "AND", ["x0", "Cin"], 2.0, 320, 40),
            _gate("c1", "OR", ["a0", "t0"], 2.0, 480, 60),
            _gate("s0", "XOR", ["x0", "Cin"], 3.0, 320, 340),
            _gate("x1", "XOR", ["A1", "B1"], 3.0, 160, 180),
            _gate("a1", "AND", ["A1", "B1"], 2.0, 160, 260),
            _gate("t1", "AND", ["x1", "c1"], 2.0, 640, 160),
            _gate("c2", "OR", ["a1", "t1"], 2.0, 800, 200),
            _gate("s1", "XOR", ["x1", "c1"], 3.0, 640, 340),
        ],
        "outputs": [
            {"id": "S0", "from": "s0", "x": 960, "y": 340},
            {"id": "S1", "from": "s1", "x": 960, "y": 280},
            {"id": "Cout", "from": "c2", "x": 960, "y": 200},
        ],
        "default_tpd_ns": 2.0,
    }
    return _logic_diagram("golden-ripple-2bit", "2-bit ripple-carry adder", parse_logic(logic))


GOLDENS: dict[str, Callable[[], dict[str, Any]]] = {
    "sequence_detector_101": sequence_detector_101,
    "kmap_three_var": kmap_three_var,
    "traffic_light": traffic_light_stub,
    "hazard_static1": hazard_static1,
    "full_adder_carry": full_adder_carry,
    "ripple_carry_2bit": ripple_carry_2bit,
}

GOLDEN_TEMPLATES = [
    {
        "id": "sequence_detector_101",
        "title": "Sequence detector 101",
        "blurb": "Moore machine for pattern 101 with sequence simulate.",
    },
    {
        "id": "traffic_light",
        "title": "Traffic light (2-state)",
        "blurb": "Minimal two-state FSM to learn the canvas.",
    },
    {
        "id": "kmap_three_var",
        "title": "3-var K-map",
        "blurb": "Minimize Σ(1,3,7) with Gray-code K-map.",
    },
    {
        "id": "hazard_static1",
        "title": "Static-1 hazard",
        "blurb": "F = AB' + BC glitches when B falls; add the consensus term AC.",
        "view": "logic",
    },
    {
        "id": "full_adder_carry",
        "title": "Full adder carry",
        "blurb": "Cout and Sum with gate delays and a critical path.",
        "view": "logic",
    },
    {
        "id": "ripple_carry_2bit",
        "title": "2-bit ripple-carry adder",
        "blurb": "Carry chain sets the critical path and fmax.",
        "view": "logic",
    },
]
