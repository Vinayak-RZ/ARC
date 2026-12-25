"""Syllabus simulator: power."""

from __future__ import annotations

import math
from typing import Any

KIND = "power"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {"v_kv": {"type": "number"}, "r_ohm": {"type": "number"}, "x_ohm": {"type": "number"}, "p_mw": {"type": "number"}, "q_mvar": {"type": "number"}}


def power_study(body: dict[str, Any]) -> dict[str, Any]:
    """Load flow of two buses joined by a short line, solved exactly.

    With P and Q taken at the far end, V_r^2 is the larger root of
    u^2 + (2(PR + QX) - V_s^2) u + (P^2 + Q^2)(R^2 + X^2) = 0. No real root means the voltage collapses.
    """
    vsend = float(body.get("v_kv", 11))
    r = float(body.get("r_ohm", 1))
    x = float(body.get("x_ohm", 2))
    p_mw = float(body.get("p_mw", 1))
    q_mvar = float(body.get("q_mvar", 0.2))
    if not vsend > 0:
        raise ValueError("v_kv must be positive")
    drop = p_mw * r + q_mvar * x  # MW times ohm is kV squared
    half = vsend**2 / 2 - drop
    rest = half**2 - (p_mw**2 + q_mvar**2) * (r**2 + x**2)
    if not (rest >= 0 and half > 0):
        raise ValueError("The line cannot carry this much. The voltage at the far end collapses.")
    vr_kv = math.sqrt(half + math.sqrt(rest))
    vm_pu = vr_kv / vsend
    # V_s = V_r + (P - jQ)(R + jX) / V_r, with V_r along the real axis
    angle = -math.degrees(math.atan2(p_mw * x - q_mvar * r, vr_kv**2 + drop))
    loss_mw = (p_mw**2 + q_mvar**2) / vr_kv**2 * r
    return {
        "ok": True,
        "unchecked": False,
        "tool": "short-line",
        "vm_pu": vm_pu,
        "vr_kv": vr_kv,
        "angle_deg": angle,
        "loss_mw": loss_mw,
        "figures": [
            {
                "title": "Two-bus",
                "diagram": "oneline",
                "vs_kv": vsend,
                "vr_kv": vr_kv,
                "r_ohm": r,
                "x_ohm": x,
                "p_mw": p_mw,
                "q_mvar": q_mvar,
            },
        ],
    }


run = power_study
