"""Syllabus simulator: signals."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _PI,
    _wave,
)

KIND = "signals"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "kind": {"type": "string", "enum": ["convolution", "sampling", "series"]},
    "f_hz": {"type": "number"},
    "fs_hz": {"type": "number"},
    "harmonics": {"type": "integer"},
    "x": {"type": "array", "items": {"type": "number"}},
    "h": {"type": "array", "items": {"type": "number"}},
}


def _studio_view(body: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    """The Signals Studio view and params that answer this request."""
    kind = str(body.get("kind", "convolution"))
    if kind == "sampling":
        return "sampling", {"mode": "tone", "f": float(body.get("f_hz", 7)), "fs": float(body.get("fs_hz", 10))}
    if kind == "series":
        return "series", {"wave": "square", "N": int(body.get("harmonics", 5))}
    x = [float(v) for v in body.get("x", [1, 2, 3])]
    h = [float(v) for v in body.get("h", [1, 1])]
    return "convolution", {"mode": "dt", "x_values": x, "h_values": h, "x_start": 0, "h_start": 0}


def signals(body: dict[str, Any]) -> dict[str, Any]:
    """Old one-shot signals simulator. Forwards to Signals Studio (one implementation): its answer
    is under ``signals_studio``; the other fields are kept for one release."""
    out = _legacy(body)
    if out.get("ok") is False:
        return out
    from electrical_engineer.signals_studio.compute import readouts
    from electrical_engineer.signals_studio.schema import (
        DEFAULTS,
        SignalsStudioError,
        validate_patch,
    )

    view, patch = _studio_view(body)
    try:
        params, _ = validate_patch(view, dict(DEFAULTS[view]), patch)
        out["signals_studio"] = {"view": view, "params": params, "readouts": readouts(view, params)}
    except SignalsStudioError as exc:
        return {"ok": False, "error": str(exc)}
    out["deprecated"] = "syllabus_simulate(studio='signals') is retired: use signals_studio_compute (same answer, all views)."
    return out


def _legacy(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind", "convolution"))
    if kind == "convolution":
        x = [float(v) for v in body.get("x", [1, 2, 3])]
        h = [float(v) for v in body.get("h", [1, 1])]
        if not x or not h:
            raise ValueError("x and h need at least one sample")
        y = [0.0] * (len(x) + len(h) - 1)
        for i, xv in enumerate(x):
            for j, hv in enumerate(h):
                y[i + j] += xv * hv
        return {
            "ok": True,
            "tool": "scipy-signal",
            "y": y,
            "y_len": len(y),
            "figures": [
                {
                    "title": "Convolution",
                    "diagram": "stems",
                    "rows": [
                        {"label": "x[n]", "y": x},
                        {"label": "h[n]", "y": h},
                        {"label": "y[n]", "y": y},
                    ],
                }
            ],
        }
    if kind == "sampling":
        f = float(body.get("f_hz", 100))
        fs = float(body.get("fs_hz", 80))
        if fs <= 0:
            raise ValueError("fs_hz must be positive")
        alias = abs(f - fs * round(f / fs))
        n = 240
        xs = [i / fs for i in range(n)]
        true = [math.sin(2 * _PI * f * t) for t in xs]
        aliased = [math.sin(2 * _PI * alias * t) for t in xs]
        return {
            "ok": True,
            "tool": "scipy-signal",
            "alias_hz": alias,
            "f_hz": f,
            "fs_hz": fs,
            "figures": [
                _wave(
                    xs,
                    None,
                    title="Sampling",
                    x_label="t",
                    x_unit="s",
                    y_label="v",
                    series=[
                        {"id": "true", "label": "f", "style": "primary", "y": true},
                        {"id": "alias", "label": "alias", "style": "secondary", "y": aliased},
                    ],
                )
            ],
        }
    if kind == "series":
        k = int(body.get("harmonics", 5))
        n = 360
        xs = [360.0 * i / (n - 1) for i in range(n)]
        ys = [0.0] * n
        for hrm in range(1, k + 1, 2):
            for i, deg in enumerate(xs):
                ys[i] += math.sin(hrm * math.radians(deg)) / hrm
        square = [1.0 if (deg % 360) < 180 else -1.0 for deg in xs]
        return {
            "ok": True,
            "tool": "scipy-signal",
            "harmonics": k,
            "figures": [
                _wave(
                    xs,
                    None,
                    title="Fourier square wave",
                    x_label="ωt",
                    x_unit="°",
                    y_label="v",
                    series=[
                        {"id": "sq", "label": "square", "style": "muted-dashed", "y": square},
                        {"id": "sum", "label": f"N={k}", "style": "primary", "y": ys},
                    ],
                )
            ],
        }
    raise ValueError("kind must be convolution, sampling, or series")


run = signals
