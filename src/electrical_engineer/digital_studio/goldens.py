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


GOLDENS: dict[str, Callable[[], dict[str, Any]]] = {
    "sequence_detector_101": sequence_detector_101,
    "kmap_three_var": kmap_three_var,
    "traffic_light": traffic_light_stub,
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
]
