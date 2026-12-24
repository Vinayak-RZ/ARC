from __future__ import annotations

import cmath
import math

import numpy as np
import pytest
from scipy import integrate, signal

from electrical_engineer.engines.ed_lambda import EdCase
from electrical_engineer.engines.ee_v2_solvers import (
    breakaway_real_axis,
    ccm_buck,
    dc_motor_shunt,
    ed_with_losses,
    induction_air_gap_split,
    load_flow_json,
    phasor_pfc,
    rc_step,
    rl_step,
    rlc_natural,
    steady_state_error_type,
    three_phase_balanced,
    transformer_regulation,
    z_inverse,
)


def test_rc_step_one_tau() -> None:
    r = rc_step(10.0, 1000.0, 1e-3, 1.0)
    assert abs(r["tau_s"] - 1.0) < 1e-9
    assert abs(r["vc_V"] - 10.0 * (1.0 - math.exp(-1.0))) < 1e-6
    assert abs(r["i_A"] - 10.0 * math.exp(-1.0) / 1000.0) < 1e-6


def test_rl_step_one_tau() -> None:
    r = rl_step(12.0, 4.0, 0.5, 0.125)
    assert abs(r["tau_s"] - 0.125) < 1e-9
    assert abs(r["i_A"] - 3.0 * (1.0 - math.exp(-1.0))) < 1e-6


def test_rlc_natural_parallel_underdamped() -> None:
    r = rlc_natural(200.0, 0.1, 1e-5, 12.0, 0.05, 0.001)
    assert r["damping"] == "underdamped"
    assert r["topology"] == "parallel"
    assert abs(r["zeta"] - 0.25) < 1e-9
    assert abs(r["vc_V"] + 0.004949) < 1e-3


def test_phasor_pfc_series_rl() -> None:
    z = complex(10.0, 10.0)
    r = phasor_pfc(400.0, z)
    v_ph = 400.0 / math.sqrt(3.0)
    z_mag_sq = 200.0
    assert abs(r["V_phase_V"] - v_ph) < 1e-6
    assert abs(r["P_W"] - 3.0 * v_ph * v_ph * 10.0 / z_mag_sq) < 1e-3
    assert abs(r["Q_VAR"] - 3.0 * v_ph * v_ph * 10.0 / z_mag_sq) < 1e-3
    assert abs(r["Q_c_for_unity_VAR"] + r["Q_VAR"]) < 1e-6


def test_three_phase_wye_power() -> None:
    r = three_phase_balanced(230.0, 10.0, connection="wye")
    assert abs(r["V_line_V"] - 230.0 * math.sqrt(3.0)) < 1e-6
    assert abs(r["P_W"] - math.sqrt(3.0) * r["V_line_V"] * 10.0) < 1e-3


def test_three_phase_delta_power() -> None:
    r = three_phase_balanced(400.0, 5.0, connection="delta")
    assert abs(r["V_line_V"] - 400.0) < 1e-6
    assert abs(r["I_line_A"] - 5.0 * math.sqrt(3.0)) < 1e-6
    p = math.sqrt(3.0) * 400.0 * 5.0 * math.sqrt(3.0)
    assert abs(r["P_W"] - p) < 1e-3


def test_transformer_regulation_lag_pf() -> None:
    r = transformer_regulation(11000.0, 0.01, 0.05, 0.8, 1.0)
    sin_phi = 0.6
    reg_frac = 0.01 * 0.8 + 0.05 * sin_phi
    assert abs(r["regulation_fraction"] - reg_frac) < 1e-9
    assert abs(r["regulation_percent"] - 100.0 * reg_frac) < 1e-6
    assert abs(r["V_full_load_V"] - 11000.0 * (1.0 - reg_frac)) < 1e-3


def test_dc_motor_shunt_steady() -> None:
    r = dc_motor_shunt(120.0, 2.0, 0.1, 0.1, 1.0)
    assert abs(r["Ia_A"] - 10.0) < 1e-9
    assert abs(r["omega_rad_s"] - 1000.0) < 1e-6
    assert abs(r["Ea_V"] - 100.0) < 1e-6


def test_induction_air_gap_split() -> None:
    r = induction_air_gap_split(10_000.0, 0.04, 0.5)
    assert abs(r["P_rotor_copper_W"] - 400.0) < 1e-6
    assert abs(r["P_mech_W"] - 9600.0) < 1e-6


def test_ccm_buck_duty_and_l() -> None:
    r = ccm_buck(12.0, 5.0, 100e-6, 47e-6, 100e3, 30.0, i_out=2.0)
    d = 5.0 / 12.0
    assert abs(r["D"] - d) < 1e-9
    delta_i = (12.0 - 5.0) * d / (100e-6 * 100e3)
    assert abs(r["delta_I_A"] - delta_i) < 1e-6
    # At the CCM boundary i_L falls exactly to zero: ripple = 2 I_out = 4 A, and ripple scales as 1/L.
    assert r["L_min_CCM_H"] == pytest.approx(100e-6 * r["delta_I_A"] / 4.0)


def test_buck_critical_inductance() -> None:
    # Vo = 3 V, R = 10 ohm. (1-D) R/(2 fs) = 0.75 * 10/1e5 = 75 uH
    r = ccm_buck(12.0, 3.0, 100e-6, 47e-6, 50e3, 30.0, i_out=0.3)
    assert r["L_min_CCM_H"] == pytest.approx(75e-6)


@pytest.mark.parametrize(("r", "vc0", "i0"), [(0.5, 1.0, 0.0), (0.5, -1.0, 2.0), (2.0, 1.0, 0.5), (0.2, 1.0, 0.5)])
def test_rlc_natural_matches_ode(r: float, vc0: float, i0: float) -> None:
    # L = C = 1: critical at R = 0.5. dv/dt = -(i + v/R)/C, di/dt = v/L.
    sol = integrate.solve_ivp(lambda _t, y: [-(y[1] + y[0] / r), y[0]], (0, 1), [vc0, i0], rtol=1e-10, atol=1e-12)
    out = rlc_natural(r, 1.0, 1.0, vc0, i0, 1.0)
    assert out["vc_V"] == pytest.approx(sol.y[0, -1], abs=1e-8)
    assert out["i_A"] == pytest.approx(sol.y[1, -1], abs=1e-8)


def test_rlc_natural_critical_by_hand() -> None:
    # v = (1 - t) e^-t, so i_L = integral of v = t e^-t = 0.3679 A at t = 1 s.
    out = rlc_natural(0.5, 1.0, 1.0, 1.0, 0.0, 1.0)
    assert out["damping"] == "critically_damped"
    assert out["i_A"] == pytest.approx(math.exp(-1))


def test_ed_with_losses_penalty_not_naive_pd() -> None:
    case = EdCase.eec301_default()
    b_full = [
        [1e-4, 2e-5, 1e-5],
        [2e-5, 1.5e-4, 2e-5],
        [1e-5, 2e-5, 1.2e-4],
    ]
    r = ed_with_losses(case, b_full, 500.0)
    assert r["P_loss"] > 0.0
    assert abs(r["sum_P_minus_loss"] - 500.0) < 0.5
    limits = case.units
    for i in range(3):
        u = limits[i]
        if u.pmin < r["P"][i] < u.pmax:
            assert abs(r["IC"][i] * r["penalty_factor"][i] - r["lam"]) < 0.05


def _two_bus(**extra) -> dict:
    return {
        "base_mva": 100,
        "buses": [{"id": 1, "type": "slack", "vn_kv": 110}, {"id": 2, "type": "pq", "vn_kv": 110}],
        "lines": [{"from": 1, "to": 2, "r_pu": 0.01, "x_pu": 0.1}],
        "loads": [{"bus": 2, "p_mw": 100, "q_mvar": 50}],
        **extra,
    }


def test_load_flow_json_dc_two_bus() -> None:
    net = {
        "force_dc": True,
        "buses": [{"id": 0, "type": "slack"}, {"id": 1, "type": "pq"}],
        "lines": [{"from": 0, "to": 1, "x_pu": 0.2}],
        "loads": [{"bus": 1, "p_mw": 2.0}],
    }
    r = load_flow_json(net)
    assert r["ok"] is True
    assert r["tool"] == "dc-approx"
    # theta = -P X with P = 2 MW on the 100 MVA default base = 0.02 pu, so -0.004 rad (MW is not pu)
    assert r["buses"][1]["va_degree"] == pytest.approx(math.degrees(-0.004))
    assert "vm_pu" not in r["buses"][1]


@pytest.mark.parametrize(
    "line",
    [
        {"r_pu": 0.01, "x_pu": 0.1},
        # Zb = 110^2/100 = 121 ohm
        {"r_ohm": 1.21, "x_ohm": 12.1},
        {"r_ohm_per_km": 0.121, "x_ohm_per_km": 1.21, "length_km": 10},
    ],
)
def test_load_flow_line_units_match_two_bus_hand_solution(line: dict) -> None:
    pytest.importorskip("pandapower")
    v = 1 + 0j
    for _ in range(200):  # V2 = 1 - Z (S/V2)*
        v = 1 - complex(0.01, 0.1) * (complex(1.0, 0.5) / v).conjugate()
    assert abs(v) == pytest.approx(0.9302750, abs=1e-6)
    bus2 = load_flow_json(_two_bus(lines=[{"from": 1, "to": 2, **line}]))["buses"][1]
    assert bus2["bus"] == 2
    assert bus2["vm_pu"] == pytest.approx(abs(v), abs=1e-6)
    assert bus2["va_degree"] == pytest.approx(math.degrees(cmath.phase(v)), abs=1e-5)


@pytest.mark.parametrize(
    "change",
    [
        {"buses": []},
        {"lines": [{"from": 1, "to": 2}]},
        {"gens": [{"bus": 2, "p_mw": 100}]},
        {"buses": [{"id": 1, "type": "slack"}, {"id": 2, "type": "pv"}]},
        {"buses": [{"id": 1, "type": "slack"}, {"id": 2}], "lines": [{"from": 1, "to": 2, "x_ohm": 5}]},
    ],
)
@pytest.mark.parametrize("force_dc", [True, False])
def test_load_flow_rejects_networks_it_cannot_represent(change: dict, force_dc: bool) -> None:
    with pytest.raises(ValueError):
        load_flow_json(_two_bus(force_dc=force_dc, **change))


def test_load_flow_beyond_voltage_collapse_is_rejected() -> None:
    pytest.importorskip("pandapower")
    # Lossless limit is V^2/2X = 5 pu; 10 + j5 pu has no solution.
    with pytest.raises(ValueError, match="converge"):
        load_flow_json(_two_bus(loads=[{"bus": 2, "p_mw": 1000, "q_mvar": 500}]))


def test_z_inverse_first_order() -> None:
    r = z_inverse({"den": [1.0, -0.5], "num": [1.0]})
    assert len(r["poles_z_inv"]) == 1
    assert abs(r["poles_z_inv"][0]["re"] - 0.5) < 1e-9


@pytest.mark.parametrize(
    ("num", "den"),
    [
        ([1], [1, -0.75, 0.125]),
        ([1, 0.5, 0.2], [2, -1.8, 0.4]),
        ([1, 1], [1, 1, 0.5]),
        ([0, 1], [1, -0.5]),
        ([1], [1, -1, 0.25]),
    ],
)
def test_z_inverse_rebuilds_the_impulse_response(num: list, den: list) -> None:
    out = z_inverse({"num": num, "den": den})
    n = np.arange(12)
    p, r = ([complex(q["re"], q["im"]) for q in out[k]] for k in ("poles_z_inv", "residues"))
    if len(p) == 2 and abs(p[0] - p[1]) < 1e-6:
        h = (r[0] + r[1] * (n + 1)) * p[0] ** n
    else:
        h = sum(rk * pk**n for rk, pk in zip(r, p))
    h[: len(out["direct"])] += out["direct"]
    np.testing.assert_allclose(h, signal.lfilter(num, den, n == 0), atol=1e-9)


def test_z_inverse_residues_by_hand() -> None:
    # 1/((1 - 0.5/z)(1 - 0.25/z)): 1/(1 - 0.25/0.5) = 2 at 0.5 and 1/(1 - 0.5/0.25) = -1 at 0.25
    out = z_inverse({"num": [1], "den": [1, -0.75, 0.125]})
    got = {round(p["re"], 9): r["re"] for p, r in zip(out["poles_z_inv"], out["residues"])}
    assert got == pytest.approx({0.5: 2.0, 0.25: -1.0})


@pytest.mark.parametrize(
    ("poles", "zeros", "expected"),
    [
        # 3s^2 + 6s + 2 = 0 -> -0.4226 and -1.5774; at -1.5774 K = -s(s+1)(s+2) = -0.385
        ([0, -1, -2], [], [-1 + 1 / math.sqrt(3)]),
        # (2s+2)(s+4) - (s^2+2s) = s^2 + 8s + 8 = 0 -> -4 +- 2 sqrt 2, breakaway (K = 0.34) then break-in
        ([0, -2], [-4], [-4 + 2 * math.sqrt(2), -4 - 2 * math.sqrt(2)]),
        ([-1], [], []),
        ([-1, -1, -1], [], [-1.0]),
    ],
)
def test_breakaway_points_have_positive_gain(poles: list, zeros: list, expected: list) -> None:
    assert breakaway_real_axis(poles=poles, zeros=zeros) == pytest.approx(expected, abs=1e-6)


def test_breakaway_three_pole_locus() -> None:
    pts = breakaway_real_axis(poles=[0.0, -3.0, -6.0], zeros=[])
    assert any(-3.0 < p < 0.0 and abs(p + 1.268) < 0.05 for p in pts)


def test_steady_state_errors() -> None:
    t0 = steady_state_error_type(0, 9.0)
    assert abs(t0["ess_step"] - 0.1) < 1e-9
    t1 = steady_state_error_type(1, 4.0)
    assert t1["ess_step"] == 0.0
    assert abs(t1["ess_ramp"] - 0.25) < 1e-9
    t2 = steady_state_error_type(2, 2.0)
    assert abs(t2["ess_parabolic"] - 0.5) < 1e-9
