from __future__ import annotations

import math

import pytest

from electrical_engineer.engines.ee_v2_runner import recompute_scalar, solve_ee_v2


def test_rc_step_dispatch() -> None:
    problem = {
        "solver": "rc_step",
        "v": 10,
        "r": 1000,
        "c": 0.001,
        "t": 1.0,
        "value_key": "vc_V",
        "expected": 6.321205588615618,
    }
    out = solve_ee_v2(problem)
    assert out["unit"] == "V"
    assert abs(out["value"] - problem["expected"]) < 1e-6
    assert abs(recompute_scalar(problem) - problem["expected"]) < 1e-6


def test_breakaway_pick_sigma() -> None:
    problem = {
        "solver": "breakaway_real_axis",
        "poles": [0, -3, -6],
        "zeros": [],
        "pick_sigma": -1.268,
    }
    out = solve_ee_v2(problem)
    assert abs(out["value"] + 1.268) < 0.02


def test_input_units_are_converted() -> None:
    # RC = 10 kohm * 1 uF = 10 ms, so v_C = 10 (1 - 1/e) at 10 ms
    want = 10 * (1 - math.exp(-1))
    given = {"r": {"value": 10, "unit": "kohm"}, "c": {"value": 1, "unit": "uF"}, "t": {"value": 10, "unit": "ms"}}
    out = solve_ee_v2({"solver": "rc_step", "v": {"value": 0.01, "unit": "kV"}, **given})
    assert out["value"] == pytest.approx(want)
    assert solve_ee_v2({"solver": "rc_step", "v": 10, "r": 1e4, "c": 1e-6, "t": 0.01})["value"] == pytest.approx(want)


def test_input_units_follow_the_parameter_name() -> None:
    kw = {"l_h": {"value": 6, "unit": "mH"}, "c_f": {"value": 10, "unit": "nF"}}
    base = solve_ee_v2({"solver": "cb_rrrv", "v_ll_kv": 11, "l_h": 6e-3, "c_f": 1e-8})["value"]
    for v in ({"value": 11, "unit": "kV"}, {"value": 11000, "unit": "V"}):
        assert solve_ee_v2({"solver": "cb_rrrv", "v_ll_kv": v, **kw})["value"] == pytest.approx(base)
    rect = {"solver": "rectifier_3ph", "v_ll_rms": 415, "topology": "full"}
    in_rad = solve_ee_v2({**rect, "alpha_deg": {"value": math.pi / 4, "unit": "rad"}})["value"]
    assert in_rad == pytest.approx(3 * math.sqrt(2) * 415 / math.pi * math.cos(math.pi / 4))
    z = {"solver": "phasor_pfc", "v_line": 400}
    p = solve_ee_v2({**z, "z_load": {"re": 0.01, "im": 0.01, "unit": "kohm"}})["value"]
    assert p == pytest.approx(400**2 * 10 / 200)  # P = V_LL^2 R/|Z|^2


@pytest.mark.parametrize("unit", ["V", "kohms/s", "furlong"])
def test_wrong_or_unknown_input_unit_is_rejected(unit: str) -> None:
    with pytest.raises(ValueError):
        solve_ee_v2({"solver": "rc_step", "v": 10, "r": {"value": 10, "unit": unit}, "c": 1e-6, "t": 0.01})


@pytest.mark.parametrize(
    ("problem", "unit", "value"),
    [
        # tp = pi/(wn sqrt(1 - z^2))
        ({"solver": "second_order_specs", "zeta": 0.5, "wn": 10, "value_key": "tp_s"}, "s", math.pi / (10 * math.sqrt(0.75))),
        # Lx = R2 R3 C1
        ({"solver": "bridge_balance", "bridge": "maxwell", "r1": 1000, "r2": 100, "r3": 100, "c1": 1e-6}, "H", 0.01),
        ({"solver": "ed_naive_dispatch", "units": "eec301", "pd_mw": 300}, "cost/MWh", None),
        ({"solver": "rc_step", "v": 10, "r": 1, "c": 1, "t": 0, "value_key": "i_A", "unit": "mA"}, "A", 10.0),
    ],
)
def test_output_unit_matches_the_quantity(problem: dict, unit: str, value: float | None) -> None:
    out = solve_ee_v2(problem)
    assert out["unit"] == unit
    if value is not None:
        assert out["value"] == pytest.approx(value)


def test_unknown_value_key_is_rejected() -> None:
    with pytest.raises(ValueError, match="settling_time"):
        solve_ee_v2({"solver": "second_order_specs", "zeta": 0.5, "wn": 10, "value_key": "settling_time"})


def test_dc_load_flow_reports_angles_not_voltages() -> None:
    net = {
        "force_dc": True,
        "buses": [{"id": 1, "type": "slack"}, {"id": 2, "type": "pq"}],
        "lines": [{"from": 1, "to": 2, "x_pu": 0.1}],
        "loads": [{"bus": 2, "p_mw": 100}],
    }
    with pytest.raises(ValueError, match="vm_pu"):
        solve_ee_v2({"solver": "load_flow_json", "network": net, "bus": 2})
    out = solve_ee_v2({"solver": "load_flow_json", "network": net, "value_key": "va_degree"})
    assert out["value"] == pytest.approx(math.degrees(-0.1)) and out["unit"] == "deg"


def test_no_breakaway_is_rejected() -> None:
    with pytest.raises(ValueError, match="no real-axis breakaway"):
        solve_ee_v2({"solver": "breakaway_real_axis", "poles": [-1]})
