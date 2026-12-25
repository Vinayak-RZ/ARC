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


IS, VT = 1e-14, 0.02585  # a small silicon diode at 300 K: about 0.7 V at a few milliamps


def _diode(v: float) -> float:
    return IS * math.expm1(min(v / VT, 700.0))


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
                    [0, isc],
                    [vth, 0],
                    title="Voltage at the terminals",
                    x_label="I",
                    x_unit="A",
                    y_label="V",
                    y_unit="V",
                )
            ],
        }
    if kind == "load_line":
        vin = float(body.get("vin", 5))
        r = float(body.get("r_ohm", 1000))
        if not (vin > 0 and r > 0):
            raise ValueError("vin and r_ohm must be positive")
        # Shockley diode at room temperature. The current rises with v and the line falls, so they cross once.
        low, high = 0.0, vin
        for _ in range(100):
            v = (low + high) / 2
            low, high = (low, v) if _diode(v) > (vin - v) / r else (v, high)
        xs = [i * vin / 200 for i in range(201)]
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "v_d": v,
            "i_a": (vin - v) / r,
            "figures": [
                _wave(
                    xs,
                    None,
                    series=[
                        {"id": "line", "label": "supply and resistor", "y": [(vin - u) / r for u in xs]},
                        {"id": "diode", "label": "diode", "y": [min(_diode(u), 1.2 * vin / r) for u in xs]},
                    ],
                    title="Diode load line",
                    x_label="V",
                    x_unit="V",
                    y_label="I",
                    y_unit="A",
                    markers=[{"x": v, "label": "works here"}],
                )
            ],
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
