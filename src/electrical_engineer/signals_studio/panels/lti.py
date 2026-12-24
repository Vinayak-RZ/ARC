"""LTI view panels: input, impulse response and output in time; |X|, |H| and |Y| = |X|·|H|."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio import zdomain as zd
from electrical_engineer.signals_studio.figures import Panel, panel_maker
from electrical_engineer.signals_studio.schema import DEFAULTS


def _s(label: str, x: Any, y: Any, style: str = "line") -> dict[str, Any]:
    return {"label": label, "x": list(x), "y": list(y), "style": style}


def _panel(pid: str, title: str, x_label: str, x_unit: str, y_label: str, series: list[dict[str, Any]]) -> Panel:
    return {"id": pid, "title": title, "x_label": x_label, "x_unit": x_unit, "y_label": y_label, "y_unit": "", "series": series}


@panel_maker("lti")
def lti_panels(params: dict[str, Any]) -> list[Panel]:
    p = {**DEFAULTS["lti"], **(params or {})}
    if p["system"] == "diff":
        md = c.lti_dt_model(p)
        om = np.linspace(-math.pi, math.pi, 401)
        X = np.array([abs(c.dtft_at(md["ns"], md["x"], float(w))) for w in om])
        H = np.array([abs(zd.freq_z(md["b"], md["a"], float(w))) for w in om])
        return [
            _panel("time", "x[n], h[n] and y[n] = (x * h)[n]", "n", "", "amplitude",
                   [_s("x[n]", md["ns"], md["x"], "stem"), _s("h[n]", md["ns"], md["h"], "points"), _s("y[n]", md["ns"], md["y"], "stem")]),
            _panel("freq", "|X|, |H| and |Y| = |X|·|H|", "Ω", "rad/sample", "magnitude",
                   [_s("|X(e^jΩ)|", om, X), _s("|H(e^jΩ)|", om, H), _s("|Y(e^jΩ)|", om, X * H)]),
        ]
    md = c.lti_ct_model(p)
    m = md["m"]
    stride = max(1, math.ceil((md["q1"] - md["q0"]) / 400))
    qs = np.arange(md["q0"], md["q1"] + 1, stride)
    ts = qs / m
    x = c._vectorize(p["x"])(ts)
    hk = md["hk"]
    ih = qs - md["kh0"]
    h = np.where((ih >= 0) & (ih < hk.size), hk[np.clip(ih, 0, hk.size - 1)], 0.0)
    if md["sys"] is not None:  # h(0) holds ½·h(0⁺) for the integral; draw h(0⁺)
        h = np.where(qs == 0, 2 * h, h)
    y = c.lti_y(md, qs)
    reach = max([abs(z) for z in md["poles"]] + [0.0])
    span = (md["kx1"] - md["kx0"]) / m
    wmax = c.nice_up(min(200.0, max(5.0, 40 / max(span, 0.05), 3 * reach)))
    ws = np.linspace(0, wmax, 401)
    X, H = c.lti_spectra(md, ws)
    return [
        _panel("time", "x(t), h(t) and y(t) = (x * h)(t)", "t", "s", "amplitude", [_s("x(t)", ts, x), _s("h(t)", ts, h), _s("y(t)", ts, y)]),
        _panel("freq", "|X|, |H| and |Y| = |X|·|H|", "ω", "rad/s", "magnitude",
               [_s("|X(jω)|", ws, np.abs(X)), _s("|H(jω)|", ws, np.abs(H)), _s("|Y(jω)|", ws, np.abs(X * H))]),
    ]
