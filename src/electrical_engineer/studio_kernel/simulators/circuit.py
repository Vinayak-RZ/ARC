"""Syllabus simulator: circuit."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _wave,
)

KIND = "circuit"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "kind": {"type": "string", "enum": ["thevenin", "load_line", "ac"]},
    "vin": {"type": "number"},
    "r1": {"type": "number"},
    "r2": {"type": "number"},
    "r_ohm": {"type": "number"},
    "v_rms": {"type": "number"},
    "x_ohm": {"type": "number"},
}


def circuit_study(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "thevenin")
    if kind == "thevenin":
        vin = float(body.get("vin") or 10)
        r1 = float(body.get("r1") or 1000)
        r2 = float(body.get("r2") or 1000)
        vth = vin * r2 / (r1 + r2)
        rth = 1 / (1 / r1 + 1 / r2)
        isc = vth / rth if rth else 0.0
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "vth_v": vth,
            "rth_ohm": rth,
            "isc_a": isc,
            "figures": [
                _wave(
                    [0, rth],
                    [vth, 0],
                    title="Thevenin load line",
                    x_label="R",
                    x_unit="Ω",
                    y_label="V",
                    y_unit="V",
                )
            ],
        }
    if kind == "load_line":
        vin = float(body.get("vin") or 5)
        r = float(body.get("r_ohm") or 1000)
        xs = [i * vin / 20 for i in range(21)]
        line = [(vin - v) / r for v in xs]
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "figures": [_wave(xs, line, title="Diode load line")],
        }
    if kind == "ac":
        v = float(body.get("v_rms") or 10)
        r = float(body.get("r_ohm") or 10)
        x = float(body.get("x_ohm") or 10)
        z = math.hypot(r, x)
        i = v / z if z else 0.0
        pf = r / z if z else 1.0
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "i_rms_a": i,
            "z_ohm": z,
            "pf": pf,
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": v, "im": 0},
                        {"name": "I·Z", "re": i * r, "im": i * x},
                    ],
                }
            ],
        }
    raise ValueError("kind must be thevenin, load_line, or ac")


run = circuit_study
