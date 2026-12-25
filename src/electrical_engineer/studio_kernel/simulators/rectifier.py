"""Syllabus simulator: rectifier."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _PI,
    _SQRT2,
    _mpl_svg,
    _style,
    _theme,
    _wave,
)

KIND = "rectifier"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {"topology": {"type": "string"}, "load": {"type": "string"}, "v_rms": {"type": "number"}, "io_a": {"type": "number"}, "ls_h": {"type": "number"}, "f_hz": {"type": "number"}, "alpha_deg": {"type": "number"}, "r_ohm": {"type": "number"}}


def _rect_vo(p: dict[str, Any]) -> float:
    """Mean load voltage; same formulas as ``voClosedForm`` in ui/src/studio-engine/labs/rectifier.js."""
    topo = str(p.get("topology", "full1"))
    load = str(p.get("load", "R"))
    v_rms = float(p.get("v_rms", 230))
    alpha = math.radians(float(p.get("alpha_deg", 0)))
    io = float(p.get("io_a", 0))
    ls = float(p.get("ls_h", 0))
    f_hz = float(p.get("f_hz", 50))
    w = 2 * _PI * f_hz
    cos_a = math.cos(alpha)
    vm = _SQRT2 * v_rms
    on_r = load == "R" and ls <= 0  # current follows vo, so each pulse ends where its voltage reaches zero
    if load == "RL" and alpha > _PI / 2 and topo in ("full1", "hw3", "half3", "full3"):
        return 0.0  # no source in the load to hold up a negative mean voltage
    if topo in ("hw1", "half1"):
        return (vm / (2 * _PI)) * (1 + cos_a)
    if topo == "semi1":
        return (vm / _PI) * (1 + cos_a) - (w * ls * io) / _PI
    if topo == "full1":
        if on_r:
            return (vm / _PI) * (1 + cos_a)
        return (2 * vm * cos_a) / _PI - (2 * w * ls * io) / _PI
    vll_pk = _SQRT2 * v_rms
    if topo in ("hw3", "half3"):
        vm_ph = vll_pk / math.sqrt(3)
        if on_r and alpha > _PI / 6:
            return (3 * vm_ph / (2 * _PI)) * (1 + math.cos(min(alpha + _PI / 6, _PI)))
        return ((3 * math.sqrt(3) * vm_ph) / (2 * _PI)) * cos_a - (3 * w * ls * io) / (2 * _PI)
    if topo == "semi3":
        return ((3 * vll_pk) / (2 * _PI)) * (1 + cos_a) - (3 * w * ls * io) / (2 * _PI)
    if topo == "full3":
        if on_r and alpha > _PI / 3:
            return (3 * vll_pk / _PI) * (1 + math.cos(min(alpha + _PI / 3, _PI)))
        return ((3 * vll_pk) / _PI) * cos_a - (3 * w * ls * io) / _PI
    raise ValueError(f"unknown topology {topo}")


def _rect_traces(p: dict[str, Any], mu_deg: float) -> tuple[list[float], list[tuple[str, list[float]]], list[float]]:
    """Two mains cycles of the chosen converter: angles, supply voltages, load voltage.

    A thyristor carries the current from its firing until the next one fires. On a plain resistor it stops
    earlier, when its voltage reaches zero. While two overlap, a three-phase output is the mean of what each would give.
    """
    topo = str(p.get("topology", "full1")).replace("half", "hw")
    load = str(p.get("load", "R"))
    alpha = float(p.get("alpha_deg", 0))
    three = topo.endswith("3")
    peak = _SQRT2 * float(p.get("v_rms", 230)) / (math.sqrt(3) if three else 1)
    stops = load == "R" and float(p.get("ls_h", 0)) <= 0
    count, natural = (3, 30.0) if three else (2, 0.0)  # legs, and the angle at which the first could conduct
    step = 360.0 / count

    def leg(k: int, deg: float) -> float:
        """Voltage of leg k. The two legs of a single-phase bridge are the two ends of the supply."""
        if three:
            return peak * math.sin(math.radians(deg - 120 * k))
        return peak / 2 * math.sin(math.radians(deg - 180 * k))

    def last_fired(deg: float, first: float) -> tuple[int, float]:
        turn = math.floor((deg - first) / step + 1e-9)
        return turn % count, deg - first - turn * step

    def output(deg: float) -> float:
        if topo == "hw1":
            local = deg % 360
            return 2 * leg(0, deg) if alpha <= local <= 180 else 0.0
        k, since = last_fired(deg, natural + alpha)
        top = leg(k, deg)
        if since < mu_deg:
            if not three:
                return 0.0  # one supply, and its inductance takes all of the voltage
            top = (top + leg(k - 1, deg)) / 2
        if topo == "hw3":
            low = 0.0
        elif topo.startswith("semi"):
            low = min(leg(j, deg) for j in range(count))
        else:  # the lower half of the bridge does the same on the negative peaks
            k, since = last_fired(deg, natural + alpha + (60 if three else 180))
            j = (k + 2) % 3 if three else k
            low = leg(j, deg)
            if since < mu_deg:
                low = (low + leg(j - 1, deg)) / 2
        return max(0.0, top - low) if stops else top - low

    degs = [float(d) for d in range(721)]
    vo = [output(d) for d in degs]
    if load == "RL" and alpha > 90 and topo in ("full1", "hw3", "full3"):
        # The coil gives back all it took, then the current stops, so every pulse has equal areas above and below.
        first = natural + alpha
        pulse = 60.0 if topo == "full3" else step
        area = 0.0
        flowing = True
        for n, deg in enumerate(degs):
            if (deg - first) % pulse < 1:
                area, flowing = 0.0, True
            area += vo[n]
            flowing = flowing and area > 0
            if not flowing:
                vo[n] = 0.0
    if three:
        supply = [(f"v{name}", [leg(k, d) for d in degs]) for k, name in enumerate("abc")]
    else:
        supply = [("vs", [2 * leg(0, d) for d in degs])]
    return degs, supply, vo


NAMES = {
    "hw1": "Single-phase half wave", "semi1": "Single-phase semi-converter", "full1": "Single-phase bridge",
    "hw3": "Three-phase half wave", "semi3": "Three-phase semi-converter", "full3": "Three-phase bridge",
}


def _rect_svg(body: dict[str, Any], title: str, degs: list[float], supply: list[tuple[str, list[float]]], vo: list[float], io: list[float]) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=True, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    for (_, ys), color in zip(supply, (theme.primary, theme.copper, theme.muted), strict=False):
        axes[0].plot(degs, ys, color=color, linewidth=1.15)
    axes[0].set_ylabel("vs (V)")
    axes[0].set_title(f"{title} · two cycles")
    axes[1].plot(degs, vo, color=theme.copper, linewidth=1.15)
    axes[1].set_ylabel("vo (V)")
    axes[2].plot(degs, io, color=theme.success, linewidth=1.15)
    axes[2].set_ylabel("io (A)")
    axes[2].set_xlabel("ωt (deg)")
    return _mpl_svg(fig)


def _first_pair(topo: str, alpha: float) -> list[str]:
    """Devices that carry the current just after the first firing, named as on the drawing."""
    if topo == "semi3":
        return ["T1", "D2" if alpha < 60 else "D3"]
    return {"hw1": ["T"], "semi1": ["T1", "D2"], "full1": ["T1", "T2"], "hw3": ["T1"], "full3": ["T1", "T6"]}[topo]


def rectifier(body: dict[str, Any]) -> dict[str, Any]:
    alpha = float(body.get("alpha_deg", 0))
    v_rms = float(body.get("v_rms", 230))
    topo = str(body.get("topology", "full1")).replace("half", "hw")
    vm = _SQRT2 * v_rms
    r_ohm = float(body.get("r_ohm", 10))
    if r_ohm <= 0 or not 0 <= alpha <= 180:
        raise ValueError("r_ohm must be positive and alpha_deg within 0 to 180")
    ls = float(body.get("ls_h", 0))
    io = float(body.get("io_a", 0))
    if ls > 0 and io <= 0:
        # No current given: it is the one the load draws. The output falls in proportion to it, so solve the line.
        ideal, at_one = _rect_vo({**body, "io_a": 0}), _rect_vo({**body, "io_a": 1})
        io = max(0.0, ideal / (r_ohm + ideal - at_one))
        body = {**body, "io_a": io}
    vo = _rect_vo(body)
    overlap = 0.0
    if ls > 0 and io > 0 and vm > 0 and topo != "hw1":
        from electrical_engineer.engines.solvers.power_electronics import _mu_deg

        swing = 1 if topo == "semi1" else 2  # in a full bridge the supply current turns from -Io to +Io
        overlap = _mu_deg(math.cos(math.radians(alpha)), swing * 2 * _PI * float(body.get("f_hz", 50)) * ls * io, vm, math.radians(alpha))
    xs, supply, ys = _rect_traces(body, overlap)
    smooth = str(body.get("load", "R")) != "R" or ls > 0
    load_i = [io or max(0.0, vo) / r_ohm] * len(xs) if smooth else [y / r_ohm for y in ys]
    lines = [{"id": name, "label": name, "style": style, "y": y} for (name, y), style in zip(supply, ("primary", "secondary", "positive"), strict=False)]
    return {
        "ok": True,
        "tool": "converter-model",
        "vo_v": vo,
        "alpha_deg": alpha,
        "overlap_deg": overlap,
        "devices_on": _first_pair(topo, alpha),
        "figures": [
            _wave(xs, None, title="Source voltage", x_label="ωt", x_unit="°", y_label="vs", y_unit="V", series=lines),
            _wave(xs, ys, title="Load voltage", x_label="ωt", x_unit="°", y_label="vo", y_unit="V"),
            _wave(xs, load_i, title="Load current", x_label="ωt", x_unit="°", y_label="io", y_unit="A"),
        ],
        "figure_svg": "" if body.get("skip_svg") else _rect_svg(body, NAMES[topo], xs, supply, ys, load_i),
    }


run = rectifier
