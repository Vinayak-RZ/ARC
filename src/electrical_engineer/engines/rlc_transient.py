"""Series RLC step response from rest, in closed form."""

from __future__ import annotations

import math
from typing import Any, Literal


def _step_error(zeta: float, x: float) -> float:
    """1 - vc/V at x = ωn·t for a series RLC step from rest."""
    if abs(zeta - 1.0) < 1e-9:
        return (1.0 + x) * math.exp(-x)
    if zeta < 1.0:
        wd = math.sqrt(1.0 - zeta * zeta)
        return math.exp(-zeta * x) * (math.cos(wd * x) + zeta / wd * math.sin(wd * x))
    b = math.sqrt(zeta * zeta - 1.0)
    slow, fast = 1.0 / (zeta + b), zeta + b  # pole magnitudes over ωn
    return (fast * math.exp(-slow * x) - slow * math.exp(-fast * x)) / (2.0 * b)


def _settling_x(zeta: float, band: float) -> float | None:
    """ωn·t at which the step enters the ±band for good; None when it never settles (R = 0)."""
    if zeta <= 0:
        return None
    if zeta < 1.0 - 1e-9:
        # Extrema are at x = kπ/√(1-ζ²) with |error| = e^(-ζx). The last one outside the band is k.
        half = math.pi / math.sqrt(1.0 - zeta * zeta)
        k = math.floor(math.log(1.0 / band) / (zeta * half))
        lo, hi = k * half, (k + 1) * half
    else:
        lo, hi = 0.0, 1.0
        while _step_error(zeta, hi) > band:
            hi *= 2.0
    sign = math.copysign(1.0, _step_error(zeta, lo))
    for _ in range(80):
        mid = (lo + hi) / 2.0
        if sign * _step_error(zeta, mid) > band:
            lo = mid
        else:
            hi = mid
    return hi


def _underdamped_peak(v_step: float, zeta: float, wn: float) -> tuple[float, float]:
    wd = wn * math.sqrt(1.0 - zeta * zeta)
    vc_peak = v_step * (1.0 + math.exp(-math.pi * zeta / math.sqrt(1.0 - zeta * zeta)))
    t_peak = math.pi / wd
    return vc_peak, t_peak


def forward_euler_vc_peak(
    r_ohm: float, l_h: float, c_f: float, v_step: float, *, steps_per_wn: float = 10.0
) -> tuple[float, float]:
    """Intentionally coarse forward Euler peak (demo bad-derive path)."""
    wn = 1.0 / math.sqrt(l_h * c_f)
    h = 1.0 / (steps_per_wn * wn)
    t_end = max(5.0 / wn, 3.0 * h)
    state = (0.0, 0.0)
    v_peak = 0.0
    t_peak = 0.0
    t = 0.0
    while t < t_end:
        di = (v_step - state[1] - r_ohm * state[0]) / l_h * h
        dvc = (state[0] / c_f) * h
        state = (state[0] + di, state[1] + dvc)
        t += h
        if state[1] > v_peak:
            v_peak = state[1]
            t_peak = t
    return v_peak, t_peak


def series_rlc_step(
    r_ohm: float,
    l_h: float,
    c_f: float,
    v_step: float,
    *,
    zeta_target: float | None = None,
) -> dict[str, Any]:
    if l_h <= 0 or c_f <= 0 or r_ohm < 0:
        raise ValueError("R, L, C must be positive for series RLC")
    wn = 1.0 / math.sqrt(l_h * c_f)
    zeta = (r_ohm / 2.0) * math.sqrt(c_f / l_h)
    if zeta < 1.0 - 1e-9:
        damping: Literal["underdamped", "overdamped", "critically_damped"] = "underdamped"
    elif zeta > 1.0 + 1e-9:
        damping = "overdamped"
    else:
        damping = "critically_damped"

    if damping == "underdamped":
        vc_peak, t_peak = _underdamped_peak(v_step, zeta, wn)
    else:
        # No overshoot: vc rises to V, so report V and the time it is within 1 ppm.
        vc_peak, t_peak = v_step, _settling_x(zeta, 1e-6) / wn

    x_settle = _settling_x(zeta, 0.02)
    settling_s = None if x_settle is None else x_settle / wn
    t_plot_end = max(5.0 * (settling_s or 0.0), 12.0 / wn, 0.02)
    n = 480
    times = [t_plot_end * k / (n - 1) for k in range(n)]
    vc_trace_ms = [[t * 1000.0, v_step * (1.0 - _step_error(zeta, wn * t))] for t in times]
    overshoot_pct = max(0.0, (float(vc_peak) - v_step) / v_step * 100.0) if v_step else 0.0

    return {
        "damping_type": damping,
        "zeta": zeta,
        "omega_n_rad_s": wn,
        "Vc_peak_V": float(vc_peak),
        "t_Vc_peak_s": float(t_peak),
        "settling_time_2pct_s": settling_s,
        "settling_2pct_entry_s": settling_s,
        "overshoot_pct": overshoot_pct,
        "vc_trace_ms": vc_trace_ms,
        "engine": "rlc_analytic",
    }


def given(problem: dict[str, Any], *keys: str, default: float) -> float:
    """First key that has a value. 0 is a value: R = 0 is a lossless circuit, not a missing one."""
    return float(next((problem[k] for k in keys if problem.get(k) not in (None, "")), default))


def solve_from_problem(problem: dict[str, Any]) -> dict[str, Any]:
    r = given(problem, "r_ohm", "R", default=4.0)
    l = given(problem, "l_h", "L", default=0.5)
    c = given(problem, "c_f", "C", default=0.02)
    v = given(problem, "v_step", "V", default=12.0)
    return series_rlc_step(r, l, c, v)
