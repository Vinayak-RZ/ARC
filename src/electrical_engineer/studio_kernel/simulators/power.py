"""Syllabus simulator: power."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _wave,
)

KIND = "power"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {"v_kv": {"type": "number"}, "r_ohm": {"type": "number"}, "x_ohm": {"type": "number"}, "p_mw": {"type": "number"}, "q_mvar": {"type": "number"}}


def power_study(body: dict[str, Any]) -> dict[str, Any]:
    """Two-bus short line. pandapower when it runs; otherwise V_r = V_s − I Z with I = S*/V_s."""
    vsend = float(body.get("v_kv", 11))
    r = float(body.get("r_ohm", 1))
    x = float(body.get("x_ohm", 2))
    p_mw = float(body.get("p_mw", 1))
    q_mvar = float(body.get("q_mvar", 0.2))
    if vsend <= 0:
        raise ValueError("v_kv must be positive")
    v_s = vsend * 1e3
    s_va = complex(p_mw, q_mvar) * 1e6
    i_line = s_va.conjugate() / v_s
    v_r = v_s - i_line * complex(r, x)
    vm_pu = abs(v_r) / v_s
    vr_kv = abs(v_r) / 1e3
    angle = math.degrees(math.atan2(v_r.imag, v_r.real)) if v_r else 0.0
    tool = "short-line"
    try:
        import pandapower as pp

        net = pp.create_empty_network()
        b0 = pp.create_bus(net, vn_kv=vsend)
        b1 = pp.create_bus(net, vn_kv=vsend)
        pp.create_ext_grid(net, b0)
        pp.create_line_from_parameters(
            net, b0, b1, length_km=1, r_ohm_per_km=r, x_ohm_per_km=x, c_nf_per_km=0, max_i_ka=1
        )
        pp.create_load(net, b1, p_mw=p_mw, q_mvar=q_mvar)
        pp.runpp(net)
        vm_pu = float(net.res_bus.vm_pu.iloc[1])
        vr_kv = vm_pu * vsend
        tool = "pandapower"
    except (ImportError, OSError, ValueError, RuntimeError, AttributeError, TypeError, KeyError, IndexError):
        # Optional pandapower path; short-line analytic already set above.
        tool = "short-line"
    return {
        "ok": True,
        "unchecked": False,
        "tool": tool,
        "vm_pu": vm_pu,
        "vr_kv": vr_kv,
        "angle_deg": angle,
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
            _wave(
                [0, 1],
                [vsend, vr_kv],
                title="Voltage profile",
                x_label="bus",
                y_label="V",
                y_unit="kV",
            ),
        ],
    }


run = power_study
