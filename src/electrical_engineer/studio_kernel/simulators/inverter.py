"""Syllabus simulator: inverter."""

from __future__ import annotations

import itertools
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
    "l_h": {"type": "number"},
    "f_hz": {"type": "number"},
}


def _pulses(kind: str, ma: float, mf: int) -> list[tuple[float, float, int]]:
    """One cycle of the output as (start, end, sign), in cycles. SPWM switches where the sine meets the carrier."""
    if kind != "spwm":
        return [(0.0, 0.5, 1), (0.5, 1.0, -1)]
    edges = [0.0]
    for half in range(2 * mf):
        lo, hi = half / (2 * mf), (half + 1) / (2 * mf)
        rising = half % 2 == 0
        start = lo
        for _ in range(48):  # the carrier runs from one side of the sine to the other, so bisection finds the meeting
            mid = (lo + hi) / 2
            ramp = 2 * (mid - start) * 2 * mf - 1
            above = ma * math.sin(2 * _PI * mid) >= (ramp if rising else -ramp)
            if above == rising:
                lo = mid
            else:
                hi = mid
        edges.append((lo + hi) / 2)
    edges.append(1.0)
    return [(a, b, 1 if n % 2 == 0 else -1) for n, (a, b) in enumerate(itertools.pairwise(edges)) if b > a]


def _harmonics(pulses: list[tuple[float, float, int]], vdc: float, orders: list[int]) -> list[float]:
    """Peak of each harmonic, integrated exactly over the pulses."""
    mags = []
    for h in orders:
        w = 2 * _PI * h
        c = sum(v * (math.sin(w * b) - math.sin(w * a)) for a, b, v in pulses)
        s = sum(v * (math.cos(w * a) - math.cos(w * b)) for a, b, v in pulses)
        mags.append(2 * vdc * math.hypot(s, c) / w)
    return mags


def _inverter_wave(kind: str, vdc: float, ma: float, mf: int, cycles: int = 2) -> tuple[list[float], list[float], list[float]]:
    """Output and its wanted part. Each switching instant appears twice, so the edges are upright."""
    points: list[tuple[float, float]] = []
    for n in range(cycles):
        for a, b, v in _pulses(kind, ma, mf):
            inside = [k / 120 for k in range(120) if a < k / 120 < b]
            points += [(n + x, v * vdc) for x in (a, *inside, b)]
    xs = [x for x, _ in points]
    peak = ma * vdc if kind == "spwm" else 4 * vdc / _PI
    return xs, [v for _, v in points], [peak * math.sin(2 * _PI * x) for x in xs]


def _current(xs: list[float], vab: list[float], r_ohm: float, l_h: float, f_hz: float) -> list[float]:
    """Load current once it repeats. In each stretch of steady voltage it closes in on v/R at the rate R/L."""
    if l_h <= 0:
        return [v / r_ohm for v in vab]
    rate = r_ohm / l_h / f_hz  # per cycle

    def run(i: float) -> list[float]:
        out = [i]
        for n in range(1, len(xs)):
            goal = vab[n] / r_ohm
            i = goal + (i - goal) * math.exp(-rate * (xs[n] - xs[n - 1]))
            out.append(i)
        return out

    # After the two cycles drawn, a start of i becomes end + i * fade. It repeats when those are equal.
    fade = math.exp(-rate * (xs[-1] - xs[0]))
    return run(run(0.0)[-1] / (1 - fade))


def _orders(kind: str, mf: int) -> list[int]:
    """Harmonics worth showing: the low odd ones, or for SPWM those around the switching frequency."""
    return [1, 3, 5, 7] if kind != "spwm" else sorted({1, max(mf - 2, 1), mf, mf + 2})


def _inverter_svg(body: dict[str, Any], kind: str, vdc: float, ma: float, mf: int, r_ohm: float, l_h: float, f_hz: float) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    xs, vab, fund = _inverter_wave(kind, vdc, ma, mf)
    orders = _orders(kind, mf)
    mags = _harmonics(_pulses(kind, ma, mf), vdc, orders)
    t_ms = [x / f_hz * 1e3 for x in xs]
    io = _current(xs, vab, r_ohm, l_h, f_hz)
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
        axes[0].set_title("Square wave · two cycles")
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
    if mf > 400:
        raise ValueError("mf must be at most 400")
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
    l_h = float(body.get("l_h", 0))
    if min(r_ohm, f_hz) <= 0 or min(ma, l_h) < 0:
        raise ValueError("r_ohm and f_hz must be positive, ma and l_h not negative")
    xs, vab, fund = _inverter_wave(kind, vdc, ma, mf)
    orders = _orders(kind, mf)
    mags = _harmonics(_pulses(kind, ma, mf), vdc, orders)
    harm = [{"h": h, "mag": mag} for h, mag in zip(orders, mags)]
    t_ms = [x / f_hz * 1e3 for x in xs]
    series = [{"id": "vab", "label": "output", "style": "primary", "y": vab}, {"id": "fund", "label": "wanted", "style": "secondary", "y": fund}]
    return {
        "ok": True,
        "unchecked": False,
        "tool": "converter-model",
        "ma": ma,
        "mf": mf,
        "vdc": vdc,
        "vab_peak_v": abs(vdc),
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
            _wave(t_ms, _current(xs, vab, r_ohm, l_h, f_hz), title="Load current", x_label="t", x_unit="ms", y_label="i", y_unit="A"),
        ],
        "figure_svg": "" if body.get("skip_svg") else _inverter_svg(body, kind, vdc, ma, mf, r_ohm, l_h, f_hz),
    }


run = inverter
