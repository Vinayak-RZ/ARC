"""Discrete view panels: x[n] stems; |X(Ω)| (DTFT), |D_r| (DTFS) or the DFT with the DTFT overlaid;
and, in Z mode, the z-plane (unit circle, poles, zeros), h[n] and |H(e^jΩ)|."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio import zdomain as zd
from electrical_engineer.signals_studio.figures import Panel, panel_maker
from electrical_engineer.signals_studio.schema import DEFAULTS

PI = math.pi


def _panel(pid: str, title: str, x_label: str, y_label: str, series: list[dict[str, Any]], x_unit: str = "", y_unit: str = "") -> Panel:
    return {"id": pid, "title": title, "x_label": x_label, "x_unit": x_unit, "y_label": y_label, "y_unit": y_unit, "series": series}


def _s(label: str, x: Any, y: Any, style: str = "line") -> dict[str, Any]:
    return {"label": label, "x": list(x), "y": list(y), "style": style}


@panel_maker("discrete")
def discrete_panels(params: dict[str, Any]) -> list[Panel]:
    p = {**DEFAULTS["discrete"], **(params or {})}
    g = c._vectorize(p["expr"], "n")
    mode = p.get("mode", "dtft")
    if mode == "z":
        m = c.z_model(p)
        ns = np.arange(0, max(30, int(p["z_n"]) + 5) + 1)
        h = c.impulse_z(m["b"], m["a"], ns.size)
        step = zd.lfilter(m["b"], m["a"], [1.0] * ns.size)
        th = np.linspace(0, 2 * PI, 241)
        r = m["rmax"]
        series = [_s("unit circle", np.cos(th), np.sin(th))]
        if r > 0:
            series.append(_s(f"ROC edge |z| = {r:.3g}", r * np.cos(th), r * np.sin(th)))
        series += [
            _s("poles", [z.real for z in m["poles"]], [z.imag for z in m["poles"]], "points"),
            _s("zeros", [z.real for z in m["zeros"]], [z.imag for z in m["zeros"]], "points"),
        ]
        om = np.linspace(-PI, PI, 601)
        H = [abs(zd.freq_z(m["b"], m["a"], float(w))) for w in om]
        return [
            {**_panel("zplane", "z-plane: poles, zeros and the ROC (outside the ROC edge, causal)", "Re z", "Im z", series), "equal_aspect": True},
            _panel("h", "Impulse and step response", "n", "h[n]", [_s("h[n]", ns, h, "stem"), _s("step s[n]", ns, step, "points")]),
            _panel("H", "|H(e^jΩ)|", "Ω", "|H|", [_s("|H(e^jΩ)|", om, H)], x_unit="rad/sample"),
        ]
    if mode == "dft":
        d = c.dft_model(p)
        N, L = d["N"], d["L"]
        ns = np.arange(N)
        om = np.linspace(0, 2 * PI, 801)
        dtft = [abs(c.dtft_at(np.arange(L), d["xs"], float(w))) for w in om]
        return [
            _panel("x", f"x[n], {L} samples and {N - L} zeros", "n", "x[n]", [_s("x[n]", ns, d["padded"], "stem")]),
            _panel("dft", f"|X[k]| at Ω = 2πk/{N}, with the DTFT", "Ω", "|X|",
                   [_s("|X(e^jΩ)| (DTFT)", om, dtft), _s("|X[k]| (DFT)", _bins(N), d["mags"], "stem")], x_unit="rad/sample"),
        ]
    n0, n1, N0 = int(p["n0"]), int(p["n1"]), int(p["N0"])
    ns = np.arange(n0, n1 + 1)
    xs = g(np.mod(ns, N0)) if p["periodic"] else g(ns)
    out = [_panel("x", "x[n]", "n", "x[n]", [_s("x[n]", ns, xs, "stem")])]
    if p["periodic"]:
        D = np.abs(np.fft.fft(g(np.arange(N0))) / N0)
        out.append(_panel("dtfs", "|D_r| (DTFS)", "r", "|D_r|", [_s("|D_r|", np.arange(N0), D, "stem")]))
    else:
        om = np.linspace(-2 * PI, 2 * PI, 1201)
        X = np.abs(np.exp(-1j * np.outer(om, ns)) @ xs)
        out.append(_panel("dtft", "|X(e^jΩ)| over two periods", "Ω", "|X|", [_s("|X(e^jΩ)|", om, X)], x_unit="rad/sample"))
    return out


def _bins(N: int) -> np.ndarray:
    return 2 * PI * np.arange(N) / N
