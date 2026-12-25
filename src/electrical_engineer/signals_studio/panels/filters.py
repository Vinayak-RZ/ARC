"""Filters panels: h(t), |H(f)|, group delay, and the typed input x(t) with the output y(t) in time and frequency."""

from __future__ import annotations

from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio.figures import Panel, panel_maker


def _line(label: str, x: np.ndarray, y: np.ndarray, style: str = "line") -> dict[str, Any]:
    return {"label": label, "x": np.asarray(x).tolist(), "y": np.asarray(y).tolist(), "style": style}


@panel_maker("filters")
def filters_panels(p: dict[str, Any]) -> list[Panel]:
    kind, W, f0 = p["type"], float(p["W"]), float(p["f0"])
    curves = c.filter_curves(p)
    ideal = p.get("design", "ideal") == "ideal"
    if ideal:
        td, L, taper = float(p["delay"]), float(p["length"]), p["taper"]
        band = f0 + W if kind == "bandpass" else W
        ts_h, h, H = c.practical_filter(kind, W, f0, td, L, taper)
        tv = np.linspace(min(-0.15 * L, td - L), max(td + L, 0.15 * L), 801)
        h_series = [_line("ideal h(t)", tv, c.ideal_impulse(kind, W, f0, td)(tv)), _line("truncated ĥ(t)", ts_h, h)]
        f_max = 2.5 * band
        fs = np.linspace(0, f_max, 401)
        gain = np.abs(H(fs))
        tau = np.full(fs.shape, td)
        H_of = H
    else:
        d = curves["design"]
        z, ps, k = d["zeros"], d["poles"], d["gain"]
        t_end = min(float(curves["tx"][-1]), 8 / min(-q.real for q in ps))
        th = np.linspace(0, max(t_end, 1e-9), 801)
        h_series = [_line("h(t)", th, c.analog_impulse(z, ps, k, th))]
        f_max = 2.5 * (f0 + W if kind == "bandpass" and p["design"] in ("butterworth", "chebyshev1") else d["f_ref"])
        fs = np.linspace(0, f_max, 401)
        gain = np.abs(c.zpk_response(z, ps, k, fs))
        tau = c.group_delay(z, ps, fs)

        def H_of(f: np.ndarray) -> np.ndarray:
            return c.zpk_response(z, ps, k, f)

    tx, xs, ty, y = curves["tx"], curves["x"], curves["ty"], curves["y"]
    X = c.numeric_transform(c._vectorize(p["input"]), float(tx[0]), float(tx[-1]))
    fx = np.linspace(0, f_max, 301)
    Xm = np.abs(X(fx))
    Ym = Xm * np.abs(H_of(fx))
    return [
        {"id": "impulse", "title": "Impulse response h(t)", "x_label": "t", "x_unit": "s", "y_label": "h(t)", "y_unit": "", "series": h_series},
        {"id": "gain", "title": "|H(f)|", "x_label": "f", "x_unit": "Hz", "y_label": "|H|", "y_unit": "", "series": [_line("|H(f)|", fs, gain)]},
        {"id": "delay", "title": "Group delay τ(f) = −dφ/dω", "x_label": "f", "x_unit": "Hz", "y_label": "τ", "y_unit": "s", "series": [_line("τ(f)", fs, tau)]},
        {"id": "time", "title": "Input x(t) and output y(t)", "x_label": "t", "x_unit": "s", "y_label": "amplitude", "y_unit": "",
         "series": [_line("x(t)", tx, xs), _line("y(t)", ty, y)]},
        {"id": "spectrum", "title": "|X(f)| and |Y(f)| = |H(f)|·|X(f)|", "x_label": "f", "x_unit": "Hz", "y_label": "magnitude", "y_unit": "",
         "series": [_line("|X(f)|", fx, Xm), _line("|Y(f)|", fx, Ym)]},
    ]
