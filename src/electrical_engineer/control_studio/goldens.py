"""Reference diagrams for regression parity."""

from __future__ import annotations

from itertools import pairwise
from typing import Any

from electrical_engineer.control_studio.layout import layout_chain


def unity_first_order() -> dict[str, Any]:
    return {
        "schema": "arc.control_studio.v1",
        "id": "golden-unity-first-order",
        "title": "Unity feedback first-order",
        "blocks": [
            {"id": "r", "type": "step", "x": 40, "y": 120, "params": {"amplitude": 1.0}},
            {"id": "sum1", "type": "sum", "x": 200, "y": 120, "params": {"signs": "+-"}},
            {"id": "G", "type": "plant_first_order", "x": 360, "y": 120, "params": {"k": 10.0, "tau": 1.0}, "label": "Plant"},
            {"id": "y", "type": "scope", "x": 540, "y": 120, "params": {}},
        ],
        "wires": [
            {"id": "w1", "from": "r:out", "to": "sum1:in1"},
            {"id": "w2", "from": "sum1:out", "to": "G:in"},
            {"id": "w3", "from": "G:out", "to": "y:in"},
            {"id": "w4", "from": "G:out", "to": "sum1:feedback"},
        ],
        "meta": {
            "unity_feedback": {
                "blocks": [{"id": "G", "tf": "10/(s+1)"}, {"id": "H", "tf": "1"}],
                "unity_feedback": {"forward": "G", "feedback": "H", "negative": True},
            }
        },
    }


def pid_dc_motor() -> dict[str, Any]:
    return {
        "schema": "arc.control_studio.v1",
        "id": "golden-pid-dc-motor",
        "title": "PID on DC motor",
        "blocks": [
            {"id": "r", "type": "step", "x": 24, "y": 80, "params": {}, "label": "Step"},
            {"id": "sum1", "type": "sum", "x": 168, "y": 72, "params": {"signs": "+-"}},
            {"id": "pid1", "type": "pid", "x": 312, "y": 64, "params": {"kp": 50.0, "ki": 100.0, "kd": 5.0}},
            {"id": "motor", "type": "plant_dc_motor", "x": 552, "y": 64, "params": {}, "label": "DC motor"},
            {"id": "y", "type": "scope", "x": 688, "y": 72, "params": {}},
        ],
        "wires": [
            {"id": "w1", "from": "r:out", "to": "sum1:in1"},
            {"id": "w2", "from": "sum1:out", "to": "pid1:in"},
            {"id": "w3", "from": "pid1:out", "to": "motor:in"},
            {"id": "w4", "from": "motor:out", "to": "y:in"},
            {"id": "w5", "from": "motor:tap", "to": "sum1:feedback"},
        ],
        "meta": {
            "reference": "University of Michigan CTMS — DC Motor Speed: System Modeling",
            "reference_url": "https://ctms.engin.umich.edu/CTMS/index.php?example=MotorSpeed&section=SystemModeling",
            "pid_note": "Default gains scaled from CTMS example (Kp 100, Ki 200, Kd 10) for a visible step within 10 s.",
        },
    }


def lead_compensator() -> dict[str, Any]:
    return {
        "schema": "arc.control_studio.v1",
        "id": "golden-lead",
        "title": "Lead compensator margins",
        "blocks": [
            {"id": "r", "type": "step", "x": 40, "y": 120, "params": {}},
            {"id": "lead", "type": "transfer_function", "x": 200, "y": 120, "params": {"tf": "(s+2)/(s+10)"}},
            {"id": "plant", "type": "transfer_function", "x": 380, "y": 120, "params": {"tf": "1/(s*(s+1))"}},
            {"id": "y", "type": "scope", "x": 560, "y": 120, "params": {}},
        ],
        "wires": [
            {"id": "w1", "from": "r:out", "to": "lead:in"},
            {"id": "w2", "from": "lead:out", "to": "plant:in"},
            {"id": "w3", "from": "plant:out", "to": "y:in"},
        ],
        "meta": {
            "num": [2.0, 2.0],
            "den": [1.0, 11.0, 10.0, 0.0],
        },
    }


def two_area_agc() -> dict[str, Any]:
    return {
        "schema": "arc.control_studio.v1",
        "id": "golden-agc",
        "title": "Two-area AGC (aggregate)",
        "blocks": [
            {"id": "r", "type": "step", "x": 40, "y": 120, "params": {"amplitude": 0.01}},
            {"id": "area1", "type": "plant_agc_area", "x": 220, "y": 80, "params": {"case": "eec301_default", "area": 1}},
            {"id": "tie", "type": "gain", "x": 220, "y": 180, "params": {"k": 2.0, "unit": "1"}},
            {"id": "area2", "type": "plant_agc_area", "x": 400, "y": 120, "params": {"case": "eec301_default", "area": 2}},
            {"id": "y", "type": "scope", "x": 580, "y": 120, "params": {}},
        ],
        "wires": [
            {"id": "w1", "from": "r:out", "to": "area1:in"},
            {"id": "w2", "from": "area1:out", "to": "tie:in"},
            {"id": "w3", "from": "tie:out", "to": "area2:in"},
            {"id": "w4", "from": "area2:out", "to": "y:in"},
        ],
        "meta": {
            "num": [1.0],
            "den": [5.0, 4.0, 1.0],
            "agc": "eec301_two_area",
        },
    }


def open_loop_low_gain() -> dict[str, Any]:
    """Open loop with magnitude below 0 dB across the analysis sweep (margin regression capture)."""
    return {
        "schema": "arc.control_studio.v1",
        "id": "golden-open-low-gain",
        "title": "Low gain open loop",
        "blocks": [
            {"id": "r", "type": "step", "x": 40, "y": 120, "params": {"amplitude": 1.0}},
            {"id": "g", "type": "plant_first_order", "x": 280, "y": 120, "params": {"k": 0.001, "tau": 1.0}},
            {"id": "y", "type": "scope", "x": 440, "y": 120, "params": {}},
        ],
        "wires": [
            {"id": "w1", "from": "r:out", "to": "g:in"},
            {"id": "w2", "from": "g:out", "to": "y:in"},
        ],
        "meta": {"num": [0.001], "den": [1.0, 1.0]},
    }


def _unity_loop(
    gid: str,
    title: str,
    forward: list[dict[str, Any]],
    *,
    meta: dict[str, Any] | None = None,
    amplitude: float = 1.0,
) -> dict[str, Any]:
    """Step -> sum -> forward blocks -> scope; unity feedback from the last forward block."""
    chain = [
        {"id": "r", "type": "step", "x": 0, "y": 0, "params": {"amplitude": amplitude}, "label": "Step"},
        {"id": "sum1", "type": "sum", "x": 0, "y": 0, "params": {"signs": "+-"}},
        *[{"x": 0, "y": 0, **b} for b in forward],
        {"id": "y", "type": "scope", "x": 0, "y": 0, "params": {}},
    ]
    ids = [b["id"] for b in chain]
    wires = [
        {"id": f"w{i}", "from": f"{a}:out", "to": f"{b}:{'in1' if b == 'sum1' else 'in'}"}
        for i, (a, b) in enumerate(pairwise(ids), start=1)
    ]
    wires.append({"id": f"w{len(wires) + 1}", "from": f"{forward[-1]['id']}:out", "to": "sum1:feedback"})
    return layout_chain(
        {
            "schema": "arc.control_studio.v1",
            "id": gid,
            "title": title,
            "blocks": chain,
            "wires": wires,
            "meta": meta or {},
        }
    )


def p_second_order() -> dict[str, Any]:
    """Proportional control of an overdamped plant: closed loop is underdamped, with offset."""
    return _unity_loop(
        "golden-p-second-order",
        "P control of a second-order plant",
        [
            {"id": "kp", "type": "gain", "params": {"k": 10.0, "unit": "1"}, "label": "Kp"},
            {"id": "G", "type": "transfer_function", "params": {"tf": "1/((s+1)*(s+2))"}, "label": "Plant"},
        ],
        meta={"note": "Closed loop 10/(s^2+3s+12): zeta 0.43, ~22% overshoot, steady-state value 10/12."},
    )


def pi_dc_motor() -> dict[str, Any]:
    """PI speed control: the integrator removes the steady-state error."""
    return _unity_loop(
        "golden-pi-dc-motor",
        "PI speed control of a DC motor",
        [
            {"id": "pi", "type": "pid", "params": {"kp": 50.0, "ki": 100.0, "kd": 0.0}, "label": "PI"},
            {"id": "motor", "type": "plant_dc_motor", "params": {}, "label": "DC motor"},
        ],
        meta={"note": "Zero steady-state error; the PI zero cancels the slow motor pole."},
    )


def lag_compensator() -> dict[str, Any]:
    """Gain plus lag network raises the low-frequency gain, cutting the step error."""
    return _unity_loop(
        "golden-lag",
        "Lag compensator for steady-state error",
        [
            {"id": "k", "type": "gain", "params": {"k": 9.0, "unit": "1"}, "label": "Gain"},
            {"id": "lag", "type": "lag", "params": {"beta": 9.0, "tau": 1.0}, "label": "Lag"},
            {"id": "G", "type": "transfer_function", "params": {"tf": "4/((s+1)*(s+4))"}, "label": "Plant"},
        ],
        meta={"note": "Without compensation the step error is 50%; the lag cuts it to about 10%."},
    )


def type1_integrator() -> dict[str, Any]:
    """Type-1 loop: an integrator in the loop gives zero step error (and finite ramp error)."""
    return _unity_loop(
        "golden-type1",
        "Type 1 system with an integrator",
        [
            {"id": "int", "type": "integrator", "params": {}, "label": "1/s"},
            {"id": "G", "type": "plant_first_order", "params": {"k": 2.0, "tau": 0.5}, "label": "Plant"},
        ],
        meta={"note": "L(s) = 2/(s(0.5s+1)): Kv = 2, so ramp error is 1/Kv = 0.5."},
    )


def delay_pade() -> dict[str, Any]:
    """First-order plant with 0.4 s transport delay (Pade): the delay eats phase margin."""
    return _unity_loop(
        "golden-delay-pade",
        "Plant with transport delay (Pade)",
        [
            {"id": "k", "type": "gain", "params": {"k": 2.0, "unit": "1"}, "label": "Kp"},
            {"id": "G", "type": "plant_first_order", "params": {"k": 2.0, "tau": 1.0}, "label": "Plant"},
            {"id": "dly", "type": "delay", "params": {"tau_s": 0.4, "order": 1}, "label": "Delay"},
        ],
        meta={"note": "Phase margin falls from over 100 degrees (no delay) to about 29 degrees."},
    )


GOLDENS = {
    "unity_first_order": unity_first_order,
    "pid_dc_motor": pid_dc_motor,
    "lead_compensator": lead_compensator,
    "two_area_agc": two_area_agc,
    "open_loop_low_gain": open_loop_low_gain,
    "p_second_order": p_second_order,
    "pi_dc_motor": pi_dc_motor,
    "lag_compensator": lag_compensator,
    "type1_integrator": type1_integrator,
    "delay_pade": delay_pade,
}
