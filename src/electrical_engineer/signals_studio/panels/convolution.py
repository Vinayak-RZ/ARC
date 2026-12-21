"""Convolution panels: continuous x(τ), h(t − τ) and y(t) with the cursor; discrete stems of x[k], h[n − k] and y[n]."""

from __future__ import annotations

from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio.figures import Panel, panel_maker


def _s(label: str, x: Any, y: Any, style: str = "line") -> dict[str, Any]:
    return {"label": label, "x": np.asarray(x, dtype=float).tolist(), "y": np.asarray(y, dtype=float).tolist(), "style": style}


@panel_maker("convolution")
def convolution_panels(p: dict[str, Any]) -> list[Panel]:
    if p.get("mode") == "dt":
        x, x0, h, h0 = c.dt_sequences(p)
        y = np.convolve(x, h)
        start = x0 + h0
        lo, hi = c.dt_window(x, x0, h, h0, y.size)
        n = min(hi, max(lo, int(p["n"])))
        ks = np.arange(lo, hi + 1)

        def at(seq: list[float], s0: int, k: np.ndarray) -> np.ndarray:
            idx = k - s0
            ok = (idx >= 0) & (idx < len(seq))
            return np.where(ok, np.asarray(seq)[np.clip(idx, 0, len(seq) - 1)], 0.0)

        xk, hk = at(x, x0, ks), at(h, h0, n - ks)
        yn = float(y[n - start]) if 0 <= n - start < y.size else 0.0
        return [
            {"id": "terms", "title": f"x[k] and h[{n} − k]", "x_label": "k", "x_unit": "", "y_label": "", "y_unit": "",
             "series": [_s("x[k]", ks, xk, "stem"), _s(f"h[{n} − k]", ks, hk, "stem"), _s("x[k]·h[n − k]", ks, xk * hk, "points")]},
            {"id": "output", "title": f"y[n] = Σ x[k]h[n − k]; y[{n}] = {c._fmt(yn, 4)}", "x_label": "n", "x_unit": "", "y_label": "y[n]",
             "y_unit": "", "series": [_s("y[n]", start + np.arange(y.size), y, "stem"), _s(f"y[{n}]", [n], [yn], "points")]},
        ]
    xs, hs = c._sig(p["x"]), c._sig(p["h"])
    view, taus, ts, _ = c._conv_grids(xs, hs)
    x, h = c.make_signal(xs), c.make_signal(hs)
    t0 = min(view[1], max(view[0], float(p["t"])))
    xt = x(taus)
    y = np.array([c.trapz(taus, xt * h(t - taus)) for t in ts])
    pt = np.linspace(view[0], view[1], 801)
    y0 = c.trapz(taus, xt * h(t0 - taus))
    return [
        {"id": "overlap", "title": f"x(τ) and h({c._fmt(t0)} − τ)", "x_label": "τ", "x_unit": "s", "y_label": "", "y_unit": "",
         "series": [_s("x(τ)", pt, x(pt)), _s("h(t − τ)", pt, h(t0 - pt)), _s("x(τ)·h(t − τ)", pt, x(pt) * h(t0 - pt))]},
        {"id": "output", "title": f"y(t) = (x * h)(t); y({c._fmt(t0)}) = {c._fmt(y0, 4)}", "x_label": "t", "x_unit": "s", "y_label": "y(t)",
         "y_unit": "", "series": [_s("y(t)", ts, y), _s("cursor", [t0], [y0], "points")]},
    ]
