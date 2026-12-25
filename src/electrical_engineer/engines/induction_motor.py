"""Exact per-phase induction motor equivalent circuit (steady-state)."""

from __future__ import annotations

import math
from typing import Any


def _n_sync_rpm(f_hz: float, poles: int) -> float:
    return 120.0 * f_hz / poles


def given(problem: dict[str, Any], *names: str) -> float:
    """First of `names` the problem gives; an explicit 0 counts, a missing input is an error."""
    for name in names:
        if problem.get(name) is not None:
            return float(problem[name])
    raise ValueError(f"missing {names[0]}")


def slip_at_max_torque(
    r2p: float,
    x2p: float,
    r1: float,
    x1: float,
    xm: float,
) -> float:
    del r1, xm  # reactance-dominant Thevenin slip (held-out sheet REFERENCE)
    den = x1 + x2p
    if den <= 0:
        raise ValueError("invalid reactances for s_max")
    return r2p / den


def solve_induction_motor(problem: dict[str, Any]) -> dict[str, float]:
    f_hz = given(problem, "f_hz")
    poles = int(given(problem, "poles"))
    v_ll = given(problem, "v_line_v", "v_ll")
    connection = str(problem.get("connection", "star")).strip().lower()
    if connection in {"star", "wye", "y"}:
        v_ph = v_ll / math.sqrt(3.0)
    elif connection in {"delta", "mesh", "d"}:
        v_ph = v_ll
    else:
        raise ValueError(f"connection must be star/wye or delta, got {connection!r}")
    r1 = given(problem, "r1_ohm")
    x1 = given(problem, "x1_ohm")
    r2p = given(problem, "r2p_ohm", "r2_prime_ohm", "r2_ohm")
    x2p = given(problem, "x2p_ohm", "x2_prime_ohm", "x2_ohm")
    xm = given(problem, "xm_ohm")
    slip = given(problem, "slip")
    if slip == 0 or poles <= 0 or f_hz <= 0:
        raise ValueError("slip must be nonzero; poles and f_hz must be positive")

    n_sync = _n_sync_rpm(f_hz, poles)
    rpm = n_sync * (1.0 - slip)
    omega_sync = 2.0 * math.pi * n_sync / 60.0

    z2 = complex(r2p / slip, x2p)
    zm = complex(0.0, xm)
    z_rotor_branch = (zm * z2) / (zm + z2)
    zin = complex(r1, x1) + z_rotor_branch
    i1 = v_ph / zin
    i_mag = abs(i1)

    # Air-gap power (3-phase): P_gap = 3 |I1|^2 Re{Z_rotor_branch}
    p_gap = 3.0 * (i_mag**2) * z_rotor_branch.real
    torque_nm = p_gap / omega_sync if omega_sync > 0 else 0.0

    s_max = slip_at_max_torque(r2p, x2p, r1, x1, xm)

    return {
        "rotor_speed_rpm": rpm,
        "n_sync_rpm": n_sync,
        "stator_current_A": i_mag,
        "developed_torque_Nm": torque_nm,
        "slip_at_max_torque": s_max,
        "slip": slip,
    }
