import math

import numpy as np
import pytest
from scipy.integrate import solve_ivp

from electrical_engineer.engines.rlc_transient import series_rlc_step, solve_from_problem


def test_p6_sheet_rlc() -> None:
    r = series_rlc_step(4.0, 0.5, 0.02, 12.0)
    assert r["damping_type"] == "underdamped"
    assert abs(r["Vc_peak_V"] - 15.045920575021169) < 0.01
    assert abs(r["t_Vc_peak_s"] - 0.3428) < 0.01
    assert abs(r["settling_time_2pct_s"] - 0.8409) < 0.02


def test_home_example_rlc_peak() -> None:
    """R=10 Ω, L=10 mH, C=100 µF, 10 V step — checked headline example."""
    r = series_rlc_step(10.0, 0.01, 100e-6, 10.0)
    zeta = 0.5
    exact_peak = 10.0 * (1.0 + math.exp(-math.pi * zeta / math.sqrt(1.0 - zeta**2)))
    assert abs(r["Vc_peak_V"] - exact_peak) < 0.01
    assert abs(r["Vc_peak_V"] - 11.630) < 0.01
    assert abs(r["t_Vc_peak_s"] - 3.628e-3) < 0.05e-3


def test_critical_damping_settling_2pct_ms() -> None:
    """R = 20 Ω → ζ = 1, ωn = 1000 rad/s; 2% envelope crossing ≈ 5.83 ms."""
    r = series_rlc_step(20.0, 0.01, 100e-6, 10.0)
    assert r["damping_type"] == "critically_damped"
    t_ms = 1000.0 * float(r["settling_2pct_entry_s"])
    assert abs(t_ms - 5.83) < 0.02


def _settling_by_integration(r: float, l: float, c: float, t_end: float) -> float:
    """Last time |vc - 1| exceeds 2%, from scipy on L i' = 1 - vc - R i, C vc' = i."""
    sol = solve_ivp(lambda _t, y: [(1 - y[1] - r * y[0]) / l, y[0] / c], (0, t_end), [0, 0], rtol=1e-10, atol=1e-12, dense_output=True)
    t = np.linspace(0, t_end, 400_001)
    return float(t[np.nonzero(np.abs(sol.sol(t)[1] - 1) > 0.02)[0][-1]])


@pytest.mark.parametrize(
    ("r", "l", "c", "t_end"),
    [
        (0.4, 1, 1, 60),  # zeta = 0.2, envelope 4/(zeta wn) = 20 s; was 4.96 s, the first pass through the band
        (0.4, 1e-6, 1e-6, 60e-6),
        (4.0, 0.5, 0.02, 3),
        (10.0, 0.01, 100e-6, 0.02),
        (20.0, 0.01, 100e-6, 0.02),  # critical
        (200.0, 0.01, 100e-6, 0.2),  # zeta = 10
    ],
)
def test_settling_is_the_last_entry_to_the_band(r: float, l: float, c: float, t_end: float) -> None:
    out = series_rlc_step(r, l, c, 10.0)
    want = _settling_by_integration(r, l, c, t_end)
    assert out["settling_time_2pct_s"] == pytest.approx(want, abs=t_end / 200_000)
    assert out["settling_2pct_entry_s"] == out["settling_time_2pct_s"]
    assert out["vc_trace_ms"][-1][0] / 1e3 > want  # the plot reaches the settled part


def test_settling_named_value_and_lossless() -> None:
    assert series_rlc_step(0.4, 1, 1, 10)["settling_time_2pct_s"] == pytest.approx(19.6, abs=0.1)
    lossless = solve_from_problem({"r_ohm": 0, "l_h": 1, "c_f": 1, "v_step": 5})
    assert lossless["settling_time_2pct_s"] is None
    assert lossless["Vc_peak_V"] == pytest.approx(10)  # rings between 0 and 2 V
