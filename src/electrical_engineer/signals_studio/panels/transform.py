"""Fourier transform panels: x(t), |X(f)| and the phase ∠X(f), on the view's own grids
(``compute.transform_model``). Impulses in x(t) are drawn as stems of their area."""

from __future__ import annotations

from typing import Any

import numpy as np

from electrical_engineer.signals_studio.compute import make_signal, transform_model
from electrical_engineer.signals_studio.figures import Panel, panel_maker


@panel_maker("transform")
def transform_panels(p: dict[str, Any]) -> list[Panel]:
    m = transform_model(p)
    TS, fs = m["TS"], m["fs"]
    time = [{"label": "x(t)", "x": TS, "y": m["x"](TS), "style": "line"}]
    if m["impulses"]:
        time.append({"label": "impulses in x (area)", "x": [t for t, _ in m["impulses"]], "y": [w for _, w in m["impulses"]], "style": "stem"})
    mag = [{"label": "|X(f)|", "x": fs, "y": m["mags"], "style": "line"}]
    if p.get("compare"):
        plain = {**m["sig"], "width": 1.0, "shift": 0.0, "reverse": False}
        time.insert(0, {"label": "original (w = 1, no shift)", "x": TS, "y": make_signal(plain)(TS), "style": "line"})
        pm = transform_model({**p, "signal": plain, "modulate": False})
        mag.insert(0, {"label": "original", "x": fs, "y": np.abs(pm["X"](fs)), "style": "line"})
    return [
        {"id": "time", "title": "x(t)", "x_label": "t", "x_unit": "s", "y_label": "x(t)", "y_unit": "", "series": time},
        {"id": "magnitude", "title": "Magnitude spectrum |X(f)|", "x_label": "f", "x_unit": "Hz", "y_label": "|X(f)|", "y_unit": "", "series": mag},
        {"id": "phase", "title": "Phase ∠X(f) (blank where |X| < 1% of its peak)", "x_label": "f", "x_unit": "Hz", "y_label": "∠X(f)", "y_unit": "rad",
         "series": [{"label": "phase", "x": fs, "y": m["phase"], "style": "line"}]},
    ]
