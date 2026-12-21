"""Laplace view panels: pole-zero map, Bode magnitude and phase, h(t) and the response y(t)."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio import sdomain
from electrical_engineer.signals_studio.figures import Panel, panel_maker
from electrical_engineer.signals_studio.schema import DEFAULTS


def t_end(poles: list[complex]) -> float:
    """The browser's time window: about 7 time constants of the slowest stable pole."""
    if c.stability(poles) == "stable":
        return min(60.0, max(1.0, 7 / min(-q.real for q in poles if -q.real > 1e-6)))
    return min(60.0, 12 / max(0.5, *[abs(q) for q in poles]))


def bode_grid(poles: list[complex], zeros: list[complex]) -> np.ndarray:
    """log₁₀ ω: two decades either side of the roots' geometric mean, as the browser draws it."""
    mags = [abs(r) for r in [*poles, *zeros] if abs(r) > 1e-6]
    centre = math.log10(math.prod(mags) ** (1 / len(mags))) if mags else 0.0
    return np.linspace(centre - 2, centre + 2, 401)


@panel_maker("laplace")
def laplace_panels(params: dict[str, Any]) -> list[Panel]:
    p = {**DEFAULTS["laplace"], **params}
    gain = float(p["gain"])
    poles, zeros = c.expand_roots(p["roots"], "pole"), c.expand_roots(p["roots"], "zero")
    num, den = [v * gain for v in c._poly(zeros)], c._poly(poles)
    lw = bode_grid(poles, zeros)
    H = np.array([c.h_jw(num, den, 10**v) for v in lw])
    T = t_end(poles)
    ts = np.linspace(0, T, 501)
    terms, _ = sdomain.pfe(num, poles)
    sysy = c.response_system(p, num, poles)
    if sysy["exact"]:
        y = sdomain.pfe_at(sysy["terms"], ts)
    else:
        y = c.convolve_grid(sysy["terms"], sysy["direct"], c._vectorize(p["x"]), ts)
    time = [
        {"label": "impulse response h(t)", "x": ts, "y": sdomain.pfe_at(terms, ts), "style": "line"},
        {"label": f"response y(t) {c._INPUT_NAME[sysy['kind']]}", "x": ts, "y": y, "style": "line"},
    ]
    if sysy["kind"] == "typed":
        time.append({"label": "input x(t)", "x": ts, "y": c._vectorize(p["x"])(ts), "style": "line"})
    return [
        {
            "id": "splane", "title": "Poles (×) and zeros (○) in the s-plane", "x_label": "σ", "x_unit": "1/s",
            "y_label": "jω", "y_unit": "rad/s",
            "series": [
                {"label": "poles", "x": [q.real for q in poles], "y": [q.imag for q in poles], "style": "points"},
                {"label": "zeros", "x": [q.real for q in zeros], "y": [q.imag for q in zeros], "style": "points"},
            ],
        },
        {
            "id": "bode_mag", "title": "Bode magnitude |H(jω)|", "x_label": "log₁₀ ω", "x_unit": "rad/s",
            "y_label": "|H|", "y_unit": "dB",
            "series": [{"label": "|H(jω)|", "x": lw, "y": 20 * np.log10(np.maximum(np.abs(H), 1e-12)), "style": "line"}],
        },
        {
            "id": "bode_phase", "title": "Bode phase ∠H(jω)", "x_label": "log₁₀ ω", "x_unit": "rad/s",
            "y_label": "∠H", "y_unit": "°",
            "series": [{"label": "∠H(jω)", "x": lw, "y": np.degrees(np.arctan2(H.imag, H.real)), "style": "line"}],
        },
        {"id": "time", "title": "h(t) and the response y(t)", "x_label": "t", "x_unit": "s", "y_label": "amplitude",
         "y_unit": "", "series": time},
    ]  # fmt: skip
