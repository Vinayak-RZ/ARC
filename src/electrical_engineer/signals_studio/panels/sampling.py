"""Sampling view panels: x(t) with its samples and reconstruction; the spectrum with replicas at k·fₛ."""

from __future__ import annotations

from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio.figures import Panel, panel_maker
from electrical_engineer.signals_studio.schema import DEFAULTS

KS = (-3, -2, -1, 1, 2, 3)


def _time(ts: np.ndarray, xo: np.ndarray, rebuilt: np.ndarray, tn: np.ndarray, xs: np.ndarray, recon: str) -> Panel:
    keep = (tn >= ts[0]) & (tn <= ts[-1])
    return {
        "id": "time", "title": "x(t), its samples and the reconstruction", "x_label": "t", "x_unit": "s",
        "y_label": "amplitude", "y_unit": "",
        "series": [
            {"label": "x(t)", "x": ts, "y": xo, "style": "line"},
            {"label": c._RECON_NAME.get(recon, recon), "x": ts, "y": rebuilt, "style": "line"},
            {"label": "samples x(nTₛ)", "x": tn[keep], "y": xs[keep], "style": "stem"},
        ],
    }  # fmt: skip


def _spectrum(series: list[dict[str, Any]], y_label: str) -> Panel:
    return {"id": "spectrum", "title": "Spectrum and its replicas at k·fₛ", "x_label": "f", "x_unit": "Hz",
            "y_label": y_label, "y_unit": "", "series": series}


def _replicas(fg: np.ndarray, ys: list[np.ndarray], label: str) -> dict[str, Any]:
    """Every replica in one series, NaN between them so the lines don't join."""
    gap = np.array([np.nan])
    return {"label": label, "x": np.concatenate([v for y in ys for v in (fg, gap)]),
            "y": np.concatenate([v for y in ys for v in (y, gap)]), "style": "line"}


def typed_spectrum(a: dict[str, Any], fs: float) -> tuple[np.ndarray, np.ndarray, list[np.ndarray], np.ndarray]:
    """|X(f)|, |X(f − k·fₛ)| and |Σₖ X(f − k·fₛ)| on the plotted band (the browser's grid)."""
    f_max = max(1.6 * fs, 2 * a["band"], 1e-3)
    fg = np.linspace(-f_max, f_max, 601)
    X = a["X"]
    shifted = [X(fg - k * fs) for k in KS]
    base = X(fg)
    return fg, np.abs(base), [np.abs(v) for v in shifted], np.abs(base + sum(shifted))


@panel_maker("sampling")
def sampling_panels(params: dict[str, Any]) -> list[Panel]:
    p = {**DEFAULTS["sampling"], **params}
    fs, recon, mode = float(p["fs"]), p["recon"], p["mode"]
    if mode == "typed":
        a = c.typed_sampling(p)
        fg, base, reps, total = typed_spectrum(a, fs)
        spec = [{"label": "|X(f)|", "x": fg, "y": base, "style": "line"}]
        spec.append(_replicas(fg, reps, "replicas |X(f − k·fₛ)|"))
        spec.append({"label": "|Σ X(f − k·fₛ)| (sampled)", "x": fg, "y": total, "style": "line"})
        return [_time(a["ts"], a["xo"], a["rebuilt"], a["tn"], a["xs"], recon), _spectrum(spec, "|X|")]
    if mode == "tones":
        a = c.tones_sampling(p)
        lines_x, lines_y, rep_x, rep_y = [], [], [], []
        for tn in a["tones"]:
            for sgn in (1, -1):
                lines_x.append(sgn * tn["f"])
                lines_y.append(abs(tn["amp"]) / 2)
                for k in KS:
                    rep_x.append(sgn * tn["f"] + k * fs)
                    rep_y.append(abs(tn["amp"]) / 2)
        spec = [{"label": "tones ±fᵢ", "x": lines_x, "y": lines_y, "style": "stem"},
                {"label": "replicas ±fᵢ + k·fₛ", "x": rep_x, "y": rep_y, "style": "stem"}]
        return [_time(a["ts"], a["xo"], a["rebuilt"], a["tn"], a["xs"], recon), _spectrum(spec, "|cᵢ|")]
    if mode == "tone":
        f = float(p["f"])
        alias = c.alias_of(f, fs)[0]
        T = min(4.0, max(0.5, 3 / min(f, alias if alias > 1e-6 else f)))
        ts = np.linspace(0, T, 1201)
        removed = bool(p.get("anti_alias")) and f >= fs / 2
        tone = lambda t: np.cos(c.TWO_PI * f * np.asarray(t))
        tn, xs = c._sample(tone, fs, -1 / fs, T)
        rebuilt = np.zeros_like(ts) if removed else np.cos(c.TWO_PI * alias * ts) if recon == "ideal" else c._reconstruct(recon, tn, xs, fs, ts)
        spec = [{"label": "±f", "x": [f, -f], "y": [0.5, 0.5], "style": "stem"},
                {"label": "replicas ±f + k·fₛ", "x": [s * f + k * fs for s in (1, -1) for k in KS], "y": [0.5] * 12, "style": "stem"}]
        return [_time(ts, tone(ts), rebuilt, tn, xs, recon), _spectrum(spec, "|c|")]
    B = float(p["B"])
    ts = np.linspace(-4 / B, 4 / B, 801)
    pulse = lambda t: np.sinc(B * np.asarray(t)) ** 2
    sampled = c.filtered_pulse(B, fs / 2) if p.get("anti_alias") else pulse
    tn, xs = c._sample(sampled, fs, -12, 12)
    f_max = max(2 * B, 1.6 * fs)
    fg = np.linspace(-f_max, f_max, 1201)
    aa = bool(p.get("anti_alias"))
    tri = lambda v: np.where(aa & (np.abs(v) > fs / 2), 0.0, np.maximum(0.0, 1 - np.abs(v) / B))
    spec = [{"label": "X(f)", "x": fg, "y": tri(fg), "style": "line"}]
    spec.append(_replicas(fg, [tri(fg - k * fs) for k in KS], "replicas X(f − k·fₛ)"))
    spec.append({"label": "sampled spectrum", "x": fg, "y": tri(fg) + sum(tri(fg - k * fs) for k in KS), "style": "line"})
    return [_time(ts, pulse(ts), c._reconstruct(recon, tn, xs, fs, ts), tn, xs, recon), _spectrum(spec, "B·X")]
