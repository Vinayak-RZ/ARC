"""Fourier series panels: the wave and its partial sum, the line spectrum |cₙ|, and the optional
error, power and phase plots the view can turn on. Same maths as ``compute.series_model``."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio.compute import TWO_PI, filter_series_coeffs, series_model
from electrical_engineer.signals_studio.figures import Panel, panel_maker


def _lines(c: dict[str, Any], values: np.ndarray, dc: float) -> tuple[list[float], list[float]]:
    """Stems at n·f0 for the harmonics with a non-zero amplitude, plus DC when it isn't zero."""
    xs: list[float] = [0.0] if abs(dc) > 1e-9 else []
    ys: list[float] = [abs(dc)] if abs(dc) > 1e-9 else []
    for i, a in enumerate(c["amp"]):
        if a > 1e-9:
            xs.append((i + 1) * c["f0"])
            ys.append(float(values[i]))
    return xs, ys


@panel_maker("series")
def series_panels(p: dict[str, Any]) -> list[Panel]:
    m = series_model(p)
    c, ts, N = m["c"], m["ts"], m["N"]
    time = [
        {"label": f"partial sum, N = {N}", "x": ts, "y": m["approx"], "style": "line"},
        {"label": "x(t)", "x": ts, "y": m["target"], "style": "line"},
    ]
    if m["shown"]:
        time.append({"label": "impulses in x (area)", "x": [t for t, _ in m["shown"]], "y": [w for _, w in m["shown"]], "style": "stem"})
    if p.get("system", "none") != "none":
        out = filter_series_coeffs(c, p["system"], float(p["cutoff"]))
        n = np.arange(1, N + 1)[:, None]
        th = TWO_PI * n * c["f0"] * ts
        y = out["a0"] + (out["an"][:, None] * np.cos(th) + out["bn"][:, None] * np.sin(th)).sum(axis=0)
        time.insert(1, {"label": f"output y(t) after the {p['system']} RC", "x": ts, "y": y, "style": "line"})
    lx, ly = _lines(c, c["amp"], c["a0"])
    panels: list[Panel] = [
        {"id": "time", "title": "x(t) and its partial sum", "x_label": "t", "x_unit": "s", "y_label": "amplitude", "y_unit": "", "series": time},
        {"id": "spectrum", "title": "Line spectrum |cₙ| (amplitude per harmonic)", "x_label": "f", "x_unit": "Hz", "y_label": "|cₙ|", "y_unit": "",
         "series": [{"label": "amplitude per harmonic", "x": lx, "y": ly, "style": "stem"}]},
    ]
    if p.get("show_error"):
        panels.insert(1, {"id": "error", "title": "Error x(t) − partial sum", "x_label": "t", "x_unit": "s", "y_label": "x − partial sum", "y_unit": "",
                          "series": [{"label": "error", "x": ts, "y": m["target"] - m["approx"], "style": "line"}]})
    if p.get("show_power") and not m["impulses"]:
        mean_sq = float(np.mean(m["target"] ** 2))
        if mean_sq > 0:
            px, py = _lines(c, 100 * c["amp"] ** 2 / 2 / mean_sq, 100 * c["a0"] ** 2 / mean_sq)
            panels.append({"id": "power", "title": "Power in each harmonic (Parseval)", "x_label": "f", "x_unit": "Hz", "y_label": "% of power",
                           "y_unit": "%", "series": [{"label": "power in each harmonic", "x": px, "y": py, "style": "stem"}]})
    if p.get("show_phase"):
        keep = c["amp"] > 1e-9
        n = np.arange(1, N + 1)[keep]
        phase = np.arctan2(-c["bn"][keep], c["an"][keep])
        panels.append({"id": "phase", "title": "Phase φₙ", "x_label": "f", "x_unit": "Hz", "y_label": "phase", "y_unit": "rad",
                       "series": [{"label": "phase φₙ", "x": n * c["f0"], "y": phase, "style": "stem"}]})
    for panel in panels:
        for s in panel["series"]:
            s["y"] = [v if math.isfinite(v) else math.nan for v in np.asarray(s["y"], dtype=float)]
    return panels
