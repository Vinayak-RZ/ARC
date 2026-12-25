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


def _rect_traces(vm: float, alpha_deg: float, r_ohm: float) -> tuple[list[float], list[float], list[float], list[float]]:
    """Two mains cycles of a single-phase bridge on R. Thyristors conduct from α to the zero crossing."""
    n = 721
    degs = [720.0 * i / (n - 1) for i in range(n)]
    vs, vo, io = [], [], []
    for deg in degs:
        s = vm * math.sin(math.radians(deg))
        local = deg % 360.0
        if alpha_deg <= local <= 180.0 and s > 0:
            v = s
        elif 180.0 + alpha_deg <= local <= 360.0 and s < 0:
            v = -s
        else:
            v = 0.0
        vs.append(s)
        vo.append(v)
        io.append(v / r_ohm if r_ohm else 0.0)
    return degs, vs, vo, io


def _rect_svg(body: dict[str, Any], vm: float, alpha: float, r_ohm: float) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    degs, vs, vo, io = _rect_traces(vm, alpha, r_ohm)
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=True, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    axes[0].plot(degs, vs, color=theme.primary, linewidth=1.15)
    axes[0].set_ylabel("vs (V)")
    axes[0].set_title("Single-phase bridge · two cycles")
    axes[1].plot(degs, vo, color=theme.copper, linewidth=1.15)
    axes[1].set_ylabel("vo (V)")
    axes[2].plot(degs, io, color=theme.success, linewidth=1.15)
    axes[2].set_ylabel("io (A)")
    axes[2].set_xlabel("ωt (deg)")
    return _mpl_svg(fig)


def rectifier(body: dict[str, Any]) -> dict[str, Any]:
    vo = _rect_vo(body)
    alpha = float(body.get("alpha_deg", 0))
    v_rms = float(body.get("v_rms", 230))
    topo = str(body.get("topology", "full1"))
    vm = _SQRT2 * v_rms
    r_ohm = float(body.get("r_ohm", 10))
    if r_ohm <= 0 or not 0 <= alpha <= 180:
        raise ValueError("r_ohm must be positive and alpha_deg within 0 to 180")
    xs, src, ys, load_i = _rect_traces(vm, alpha, r_ohm)
    devices = ["T1", "T2"] if "full" in topo or "semi" in topo else ["T1"]
    if topo.endswith("3"):
        devices = ["T1", "T2", "T3", "D4", "D5", "D6"] if topo.startswith("semi") else ["T1", "T2", "T3", "T4", "T5", "T6"]
    ls = float(body.get("ls_h", 0))
    io = float(body.get("io_a", 0))
    overlap = 0.0
    if ls > 0 and io > 0 and vm > 0:
        from electrical_engineer.engines.solvers.power_electronics import _mu_deg

        overlap = _mu_deg(math.cos(math.radians(alpha)), 2 * 2 * _PI * float(body.get("f_hz", 50)) * ls * io, vm, math.radians(alpha))
    return {
        "ok": True,
        "tool": "converter-model",
        "vo_v": vo,
        "alpha_deg": alpha,
        "overlap_deg": overlap,
        "devices_on": devices[: 2 if alpha < 180 else 1],
        "figures": [
            _wave(xs, src, title="Source voltage", x_label="ωt", x_unit="°", y_label="vs", y_unit="V"),
            _wave(xs, ys, title="Load voltage", x_label="ωt", x_unit="°", y_label="vo", y_unit="V"),
            _wave(xs, load_i, title="Load current", x_label="ωt", x_unit="°", y_label="io", y_unit="A"),
        ],
        "figure_svg": "" if body.get("skip_svg") else _rect_svg(body, vm, alpha, r_ohm),
    }


run = rectifier
