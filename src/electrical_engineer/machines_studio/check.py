"""The second method: the shared solvers, and the one rule for "verified".

``induction_torque_slip`` (Thevenin circuit) checks torques and the peak; ``solve_induction_motor``
(series-parallel impedance) checks current and speed. Its ``slip_at_max_torque`` is a simplified
formula and is never used here. Both take reactances at the supply frequency, star connected.
"""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.engines.induction_motor import solve_induction_motor
from electrical_engineer.engines.solvers.machines import induction_torque_slip

TOLERANCE = 1e-6  # relative


def thevenin(circuit: dict[str, float], slip: float) -> dict[str, float] | None:
    """Torque at ``slip`` plus peak and starting torque; None when the solver cannot answer (slip <= 0)."""
    c = circuit
    try:
        return induction_torque_slip(
            c["v_line_v"], c["f_hz"], c["poles"], c["r1"], c["x1"], c["r2"], c["x2"], c["xm"], slip
        )
    except (ValueError, ArithmeticError):
        return None


def series_parallel(circuit: dict[str, float], slip: float) -> dict[str, float] | None:
    """Stator current and speed at ``slip``; None when the solver cannot answer (slip 0)."""
    c = circuit
    try:
        return solve_induction_motor(
            {
                "v_line_v": c["v_line_v"], "f_hz": c["f_hz"], "poles": c["poles"], "slip": slip,
                "r1_ohm": c["r1"], "x1_ohm": c["x1"], "r2_ohm": c["r2"], "x2_ohm": c["x2"], "xm_ohm": c["xm"],
            }
        )
    except (ValueError, ArithmeticError):
        return None


def agrees(a: float, b: float, rel: float = TOLERANCE) -> bool:
    return math.isclose(a, b, rel_tol=rel, abs_tol=1e-9)


def value(main: float | None, second: float | None, unit: str, *, why: str = "", also: bool = True) -> dict[str, Any]:
    """One result with its status. ``also`` is a further condition (the values it is built from)."""
    out: dict[str, Any] = {"value": main, "unit": unit, "status": "unchecked"}
    if main is not None and second is not None and also and agrees(main, second):
        out["status"] = "verified"
    elif main is None or second is None:
        out["reason"] = why or "The second method cannot answer here."
    else:
        out["reason"] = "The second method gives a different number. Do not rely on this one."
    return out
