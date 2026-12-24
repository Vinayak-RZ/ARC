"""P8 sheet equivalent circuit."""

from __future__ import annotations

import pytest

from electrical_engineer.engines.drives_study import run_drives_study
from electrical_engineer.engines.induction_motor import solve_induction_motor

_IM = {
    "f_hz": 50, "poles": 4, "v_line_v": 415, "slip": 0.04,
    "r1_ohm": 0.5, "x1_ohm": 1.2, "r2p_ohm": 0.4, "x2p_ohm": 1.2, "xm_ohm": 30,
}  # fmt: skip


def test_p8_sheet_numbers() -> None:
    r = solve_induction_motor(
        {
            "kind": "im_ec",
            "f_hz": 50,
            "poles": 4,
            "v_line_v": 415,
            "r1_ohm": 0.5,
            "x1_ohm": 1.2,
            "r2p_ohm": 0.4,
            "x2p_ohm": 1.2,
            "xm_ohm": 30,
            "slip": 0.04,
        }
    )
    assert abs(r["rotor_speed_rpm"] - 1440.0) < 0.1
    assert abs(r["stator_current_A"] - 23.456116655053975) < 1e-3
    assert abs(r["developed_torque_Nm"] - 88.10049292522137) < 0.05
    assert abs(r["slip_at_max_torque"] - 0.16702205904356413) < 1e-3


def test_torque_missing_factor_of_three_fails_trap() -> None:
    r = solve_induction_motor(
        {
            "f_hz": 50,
            "poles": 4,
            "v_line_v": 415,
            "r1_ohm": 0.5,
            "x1_ohm": 1.2,
            "r2p_ohm": 0.4,
            "x2p_ohm": 1.2,
            "xm_ohm": 30,
            "slip": 0.04,
        }
    )
    wrong = r["developed_torque_Nm"] / 2.0
    assert abs(wrong - 44.05) < 0.1
    assert abs(r["developed_torque_Nm"] - 88.1) < 0.2


def test_connection_sets_the_phase_voltage() -> None:
    star = solve_induction_motor({**_IM, "connection": "star"})
    for name in ("wye", "Wye", "Y"):
        assert solve_induction_motor({**_IM, "connection": name}) == star
    # Delta puts sqrt3 times the voltage on each phase, so torque (V^2) triples.
    delta = solve_induction_motor({**_IM, "connection": "delta"})
    assert delta["developed_torque_Nm"] == pytest.approx(3 * star["developed_torque_Nm"])
    with pytest.raises(ValueError, match="connection"):
        solve_induction_motor({**_IM, "connection": "zigzag"})


def test_zero_load_torque_is_kept(tmp_path) -> None:
    dc = {"kind": "dc", "v_dc": 120, "ra_ohm": 1, "k_torque": 0.5, "t_load_nm": 0}
    # No armature drop: 120/0.5 = 240 rad/s = 2291.83 rpm
    assert run_drives_study(tmp_path, dc)["value"] == pytest.approx(2291.831, abs=1e-3)
    im = {"kind": "im", "f_hz": 50, "poles": 4, "t_rated_nm": 20, "slip_rated": 0.04, "t_load_nm": 0}
    assert run_drives_study(tmp_path, im)["value"] == pytest.approx(1500.0)


@pytest.mark.parametrize(
    "problem",
    [{}, {"kind": "im"}, {"kind": "im_ec", **_IM, "slip": 0}, {"kind": "im_ec", **{k: v for k, v in _IM.items() if k != "slip"}}],
)
def test_drives_reject_missing_inputs(tmp_path, problem: dict) -> None:
    out = run_drives_study(tmp_path, problem)
    assert out["ok"] is False and out["unchecked"] is True and out["error"]
