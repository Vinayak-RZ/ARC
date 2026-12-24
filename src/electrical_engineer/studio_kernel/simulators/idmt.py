"""Syllabus simulator: idmt."""

from __future__ import annotations

from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _wave,
)

KIND = "idmt"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "i_fault_a": {"type": "number"},
    "ct_primary_a": {"type": "number"},
    "plug_setting": {"type": "number"},
    "tms": {"type": "number"},
    "curve": {"type": "string", "enum": ["standard", "very", "extreme", "long"]},
}


def idmt(body: dict[str, Any]) -> dict[str, Any]:
    curves = {"standard": (0.14, 0.02), "very": (13.5, 1.0), "extreme": (80.0, 2.0), "long": (120.0, 1.0)}
    k, a = curves.get(str(body.get("curve") or "standard"), curves["standard"])
    i_fault = float(body.get("i_fault_a") or 400)
    ct = float(body.get("ct_primary_a") or 100)
    plug = float(body.get("plug_setting") or 1)
    tms = float(body.get("tms") or 0.2)
    psm = i_fault / (ct * plug)
    if psm <= 1:
        raise ValueError("relay does not operate")
    t_op = (k * tms) / (psm**a - 1)
    xs = [1.5, 2, 3, 5, 8, 10]
    ys = [(k * tms) / (x**a - 1) for x in xs]
    return {
        "ok": True,
        "tool": "protection-study",
        "t_operate_s": t_op,
        "psm": psm,
        "figures": [_wave(xs, ys, title="IDMT time vs PSM")],
    }


run = idmt
