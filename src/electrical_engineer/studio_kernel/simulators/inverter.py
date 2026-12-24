"""Syllabus simulator: inverter."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _PI,
    _legend,
    _mpl_svg,
    _style,
    _theme,
    _wave,
)

KIND = "inverter"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "kind": {"type": "string", "enum": ["six-step", "spwm"]},
    "vdc": {"type": "number"},
    "ma": {"type": "number"},
    "mf": {"type": "integer"},
    "r_ohm": {"type": "number"},
    "f_hz": {"type": "number"},
}


def _harmonics(samples: list[float], orders: list[int]) -> list[float]:
    n = len(samples)
    mags = []
    for h in orders:
        s = 0.0
        c = 0.0
        for i, y in enumerate(samples):
            ang = 2 * _PI * h * i / n
            s += y * math.sin(ang)
            c += y * math.cos(ang)
        mags.append(2 * math.hypot(s, c) / n)
    return mags


def _inverter_wave(kind: str, vdc: float, ma: float, mf: int, cycles: float, n: int) -> tuple[list[float], list[float], list[float]]:
    xs = [cycles * i / (n - 1) for i in range(n)]
    if kind == "spwm":
        vab, fund = [], []
        for x in xs:
            ref = ma * math.sin(2 * _PI * x)
            p = (x * mf) % 1.0
            tri = -1 + 4 * p if p < 0.5 else 1 - 4 * (p - 0.5)
            vab.append(vdc if ref >= tri else -vdc)
            fund.append(ma * vdc * math.sin(2 * _PI * x))
        return xs, vab, fund
    vab = [vdc if (x % 1) < 0.5 else -vdc for x in xs]
    return xs, vab, vab


def _inverter_svg(body: dict[str, Any], kind: str, vdc: float, ma: float, mf: int, r_ohm: float, f_hz: float) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    xs, vab, fund = _inverter_wave(kind, vdc, ma, mf, 2.0, 801 if kind == "spwm" else 401)
    one = [v for x, v in zip(xs, vab) if x < 1.0]
    orders = [1, 3, 5, 7] if kind != "spwm" else [1, max(mf - 2, 1), mf, mf + 2]
    mags = _harmonics(one, orders)
    t_ms = [x / f_hz * 1e3 for x in xs]
    io = [v / r_ohm if r_ohm else 0.0 for v in vab]
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=False, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    if kind == "spwm":
        axes[0].plot(t_ms, vab, color=theme.primary, linewidth=0.8, label="vab")
        axes[0].plot(t_ms, fund, color=theme.copper, linewidth=1.15, label="fundamental")
        _legend(axes[0], theme)
        axes[0].set_title("Bipolar SPWM · two cycles")
    else:
        va = [vdc / 2 if (x % 1) < 0.5 else -vdc / 2 for x in xs]
        axes[0].plot(t_ms, va, color=theme.primary, linewidth=1.1, label="va")
        axes[0].plot(t_ms, [-v for v in va], color=theme.copper, linewidth=1.1, label="vb")
        _legend(axes[0], theme)
        axes[0].set_title("H-bridge six-step · two cycles")
        axes[0].set_ylabel("va, vb (V)" if kind != "spwm" else "vab (V)")
    axes[1].plot(t_ms, vab, color=theme.primary, linewidth=1.05, label="vab")
    twin = axes[1].twinx()
    _style(twin, theme)
    twin.plot(t_ms, io, color=theme.success, linewidth=1.05, label="io")
    twin.set_ylabel("io (A)")
    axes[1].set_ylabel("vab (V)")
    axes[1].set_xlabel("Time (ms)")
    axes[2].bar([str(h) for h in orders], mags, color=theme.primary, width=0.65)
    axes[2].set_xlabel("Harmonic")
    axes[2].set_ylabel("Peak (V)")
    return _mpl_svg(fig)


def inverter(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind", "six-step"))
    vdc = float(body.get("vdc", 100))
    ma = float(body.get("ma", 0.8))
    mf = int(body.get("mf", 15))
    if mf < 1:
        raise ValueError("mf must be at least 1")
    if ma > 1:
        return {
            "ok": False,
            "unchecked": True,
            "cannot_do": "CD-SPWM-OVERMOD",
            "error": "ma > 1 is unchecked",
            "figures": [],
        }
    r_ohm = float(body.get("r_ohm", 10))
    f_hz = float(body.get("f_hz", 50))
    xs, vab, fund = _inverter_wave(kind, vdc, ma, mf, 2.0, 481)
    one = [v for x, v in zip(xs, vab) if x < 1.0]
    orders = [1, 3, 5, 7] if kind != "spwm" else [1, max(mf - 2, 1), mf, mf + 2]
    mags = _harmonics(one, orders)
    harm = [{"h": h, "mag": mag} for h, mag in zip(orders, mags)]
    vab_peak = max((abs(v) for v in one), default=float(vdc))
    t_ms = [x / f_hz * 1e3 for x in xs]
    series = [{"id": "vab", "label": "vab", "style": "primary", "y": vab}]
    if kind == "spwm":
        series.append({"id": "fund", "label": "fund", "style": "secondary", "y": fund})
    return {
        "ok": True,
        "unchecked": False,
        "tool": "converter-model",
        "ma": ma,
        "mf": mf,
        "vdc": vdc,
        "vab_peak_v": vab_peak,
        "v1_peak_v": mags[0] if mags else 0.0,
        "figures": [
            _wave(
                t_ms,
                None,
                title="Load voltage, two cycles",
                x_label="t",
                x_unit="ms",
                y_label="v",
                y_unit="V",
                series=series,
            ),
            {"title": "Harmonics", "bars": harm},
        ],
        "figure_svg": "" if body.get("skip_svg") else _inverter_svg(body, kind, vdc, ma, mf, r_ohm, f_hz),
    }


run = inverter
