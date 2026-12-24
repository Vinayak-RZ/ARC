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
    kind = str(body.get("kind", "thevenin"))
    if kind == "thevenin":
        vin = float(body.get("vin", 10))
        r1 = float(body.get("r1", 1000))
        r2 = float(body.get("r2", 1000))
        vth = vin * r2 / (r1 + r2)
        rth = r1 * r2 / (r1 + r2)
        isc = vin / r1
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
        vin = float(body.get("vin", 5))
        r = float(body.get("r_ohm", 1000))
        xs = [i * vin / 20 for i in range(21)]
        line = [(vin - v) / r for v in xs]
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "figures": [_wave(xs, line, title="Diode load line")],
        }
    if kind == "ac":
        v = float(body.get("v_rms", 10))
        r = float(body.get("r_ohm", 10))
        x = float(body.get("x_ohm", 10))
        z = math.hypot(r, x)
        if z == 0:
            raise ValueError("r_ohm and x_ohm cannot both be 0")
        i = v / z
        pf = r / z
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
