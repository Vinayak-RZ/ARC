from __future__ import annotations

import math

import numpy as np
import pytest

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2

control = pytest.importorskip("control")


def _solve(sid: str, **kw):
    return solve_ee_v2({"solver": sid, **kw})


def test_zn_ultimate_pid() -> None:
    out = _solve("zn_ultimate", ku=10, pu_s=2, mode="PID")
    assert out["value"] == pytest.approx(6.0, rel=1e-9)
    assert out["result"]["ti_s"] == pytest.approx(1.0, rel=1e-9)
    assert out["result"]["td_s"] == pytest.approx(0.25, rel=1e-9)


def test_zn_reaction_pid() -> None:
    out = _solve("zn_reaction_curve", k_plant=2, l_s=1, t_s=10, mode="PID")
    assert out["value"] == pytest.approx(6.0, rel=1e-9)


def test_lead_compensator_alpha_band() -> None:
    out = _solve(
        "lead_compensator",
        num=[1],
        den=[1, 1, 0],
        kv_target=10,
        pm_target_deg=45,
        epsilon_deg=8,
    )
    alpha = out["value"]
    assert 3.0 <= alpha <= 5.5
    assert out["result"]["pm_comp_deg"] >= 43.0


def test_lag_compensator_pm() -> None:
    out = _solve(
        "lag_compensator",
        num=[1],
        den=[1, 1, 0],
        k=10,
        pm_target_deg=45,
        epsilon_deg=5,
    )
    assert out["result"]["pm_comp_deg"] >= 43.0


def test_second_order_overshoot() -> None:
    out = _solve("second_order_specs", zeta=0.5, wn=1)
    assert out["value"] == pytest.approx(16.30, rel=1e-2)


def test_routh_hurwitz_rhp() -> None:
    out = _solve("routh_hurwitz", coeffs=[1, 1, 2, 8])
    assert out["value"] == pytest.approx(2.0, abs=1e-9)


@pytest.mark.parametrize(
    ("coeffs", "rhp", "axis", "stability"),
    [
        ([1, 6, 11, 6], 0, 0, "stable"),  # (s+1)(s+2)(s+3)
        ([1, 0, 1], 0, 2, "marginal"),  # +-j
        ([1, 1, 0], 0, 1, "marginal"),  # s(s+1)
        ([1, 0, 2, 0, 1], 0, 4, "unstable"),  # (s^2+1)^2: t*sin(t) grows
        ([1, 0, 0], 0, 2, "unstable"),  # 1/s^2: a ramp
        ([1, 0, -1], 1, 0, "unstable"),  # (s-1)(s+1)
        ([1, 1, 2, 2, 3, 5], 2, 0, "unstable"),  # zero in the first column (np.roots: 2 in the RHP)
        ([1, 1, 5, 5, 4, 4], 0, 4, "marginal"),  # (s+1)(s^2+1)(s^2+4): a row of zeros
    ],
)
def test_routh_classifies(coeffs, rhp, axis, stability) -> None:
    out = _solve("routh_hurwitz", coeffs=coeffs)["result"]
    assert (out["rhp_roots"], out["axis_roots"], out["stability"]) == (rhp, axis, stability)
    assert out["sign_changes"] == rhp and out["stable"] is (stability == "stable")


def test_routh_table_by_hand() -> None:
    table = _solve("routh_hurwitz", coeffs=[1, 6, 11, 6])["result"]["routh_table"]
    assert table == [[1.0, 11.0], [6.0, 6.0], [pytest.approx(10.0)], [6.0]]  # 10 = (6*11 - 1*6)/6
    first = [row[0] for row in _solve("routh_hurwitz", coeffs=[1, 1, 2, 8])["result"]["routh_table"]]
    assert first == pytest.approx([1, 1, -6, 8])


def test_routh_matches_known_roots() -> None:
    """Polynomials built from integer factors, so the root locations are known exactly."""
    rng = np.random.default_rng(0)
    for _ in range(500):
        poly, rhp, axis = [1], 0, []
        for _ in range(rng.integers(1, 5)):
            re, im = int(rng.integers(-3, 4)), int(rng.integers(0, 4))
            poly = np.convolve(poly, [1, -2 * re, re * re + im * im] if im else [1, -re])
            rhp += (re > 0) * (2 if im else 1)
            axis += ([im, -im] if im else [0]) if re == 0 else []
        want = "unstable" if rhp or len(set(axis)) < len(axis) else "marginal" if axis else "stable"
        out = _solve("routh_hurwitz", coeffs=[int(c) for c in poly])["result"]
        assert (out["rhp_roots"], out["axis_roots"], out["stability"]) == (rhp, len(axis), want), list(poly)


def test_lag_beta_is_the_loop_gain_at_the_new_crossover() -> None:
    # 5/(s(s+1)(0.5s+1)), PM 40 + 5: atan(w) + atan(w/2) = 45 deg, so 0.5w^2 + 1.5w - 1 = 0.
    w = -1.5 + math.sqrt(1.5**2 + 2.0)
    beta = 5.0 / (w * math.hypot(1.0, w) * math.hypot(1.0, w / 2.0))
    out = _solve("lag_compensator", num=[5], den=[0.5, 1.5, 1, 0], pm_target_deg=40)
    assert beta == pytest.approx(7.474, abs=1e-3)
    assert out["value"] == pytest.approx(beta, rel=1e-5)
    assert out["result"]["wm_rad_s"] == pytest.approx(w, rel=1e-5)
    assert out["result"]["pm_comp_deg"] == pytest.approx(40.0, abs=1.0)


def test_lag_refuses_a_target_it_cannot_meet() -> None:
    with pytest.raises(ValueError, match="no lag compensator is needed"):
        _solve("lag_compensator", num=[0.1], den=[1, 1, 0], pm_target_deg=40)
    with pytest.raises(ValueError, match="never falls through"):
        _solve("lag_compensator", num=[1], den=[1, 1, 0, 0], pm_target_deg=40)  # 1/(s^2(s+1)) starts at -180


@pytest.mark.parametrize(
    ("num", "den", "y_ss", "stability"),
    [
        ([1], [1, -1], None, "unstable"),
        ([1], [1, 0], None, "marginal"),
        ([1], [1, 0.02, 1], 1.0, "stable"),  # G(0), however long the ringing lasts
        ([3], [1, 2], 1.5, "stable"),
    ],
)
def test_runner_final_value(tmp_path, num, den, y_ss, stability) -> None:
    from electrical_engineer.engines.control_runner import run_control_plots

    out = run_control_plots(tmp_path, {"num": num, "den": den})
    assert out["y_ss"] == out["value"] == (None if y_ss is None else pytest.approx(y_ss))
    assert out["stability"] == stability


def test_composed_value_is_the_dc_gain() -> None:
    from electrical_engineer.nodes.study import compose_control_blocks

    loop = {"unity_feedback": {"forward": "G"}}
    out = compose_control_blocks({"problem": {"blocks": [{"id": "G", "tf": "10/(s+2)"}], **loop}}, {})
    assert out["value"] == pytest.approx(10 / 12)  # 10/(s + 12) at s = 0
    out = compose_control_blocks({"problem": {"blocks": [{"id": "G", "tf": "1/s"}], "structure": "series"}}, {})
    assert out["value"] is None
