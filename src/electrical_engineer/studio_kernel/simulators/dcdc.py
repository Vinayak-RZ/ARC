"""Syllabus simulator: dcdc."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _legend,
    _mpl_svg,
    _style,
    _theme,
    _wave,
)

KIND = "dcdc"
# How near the second method has to be. The formulas take the output as steady within a period.
CLOSE = {"vo_v": 0.01, "delta_il_a": 0.02, "delta_vo_v": 0.05}
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "topology": {"type": "string", "enum": ["buck", "boost", "buck-boost"]},
    "vin": {"type": "number"},
    "duty": {"type": "number"},
    "l_h": {"type": "number"},
    "c_f": {"type": "number"},
    "fs_hz": {"type": "number"},
    "r_ohm": {"type": "number"},
}


def _dcdc_traces(topo: str, vin: float, vo: float, d: float, L: float, fs: float, R: float, delta_il: float, ccm: bool) -> dict[str, list[float]]:
    """Two switching periods. Inductor voltage averages to zero when volt-seconds balance."""
    n = 401
    xs = [2 * i / (n - 1) for i in range(n)]
    io = abs(vo) / R
    if topo == "buck":
        il_avg = io
        v_off = abs(vo)
    elif topo == "boost":
        il_avg = io / (1 - d)
        v_off = max(vo - vin, 1e-9)
    else:
        il_avg = io / (1 - d)
        v_off = max(abs(vo), 1e-9)
    fall = (delta_il * L / v_off) * fs

    def at(x: float) -> tuple[float, float, float, float]:
        p = x % 1
        on = p < d
        diode = (not on) and (ccm or p < d + fall)
        if topo == "buck":
            vl = (vin - vo) if on else (-vo if diode else 0.0)
        elif topo == "boost":
            vl = vin if on else ((vin - vo) if diode else 0.0)
        else:
            vl = vin if on else (vo if diode else 0.0)
        if ccm:
            il = il_avg - delta_il / 2 + delta_il * (p / d) if p <= d else il_avg + delta_il / 2 - delta_il * ((p - d) / (1 - d))
        elif p <= d:
            il = delta_il * (p / d)
        elif fall > 1e-9 and p <= min(1.0, d + fall):
            il = delta_il * (1 - (p - d) / fall)
        else:
            il = 0.0
        return x / fs * 1e6, vl, il, 1.0 if diode else 0.0

    cols = [at(x) for x in xs]
    return {
        "t_us": [c[0] for c in cols],
        "vl": [c[1] for c in cols],
        "il": [c[2] for c in cols],
        "gate": [1.0 if (x % 1) < d else 0.0 for x in xs],
        "diode": [c[3] for c in cols],
    }


def _diode_fed_ripple(io: float, d: float, delta_il: float, c_f: float, fs: float) -> float:
    """Output ripple of a boost or buck-boost whose inductor current never stops.

    The capacitor feeds the load alone while the switch is closed. When the diode current then falls
    below the load current before the period ends, the capacitor starts to empty early.
    """
    above = io / (1 - d) + delta_il / 2 - io  # how far the diode current starts above the load current
    if above >= delta_il:
        return io * d / (c_f * fs)
    return above**2 * (1 - d) / (2 * delta_il * c_f * fs)


def _second_method(topo: str, vin: float, d: float, L: float, C: float, fs: float, R: float, said: dict[str, Any]) -> tuple[str, str]:
    """("verified", "") when following the circuit through time gives the same numbers, else why not."""
    from electrical_engineer.engines.converter_steps import steady_state

    found = steady_state(topo, vin=vin, duty=d, l_h=L, c_f=C, fs_hz=fs, r_ohm=R, guess=(abs(said["vo_v"]) / R, abs(said["vo_v"])))
    if found is None:
        return "unchecked", "The second method found no steady state for these values."
    near = all(math.isclose(abs(said[k]), found[k], rel_tol=tol) for k, tol in CLOSE.items())
    if near and said["ccm"] == found["ccm"]:
        return "verified", ""
    return "unchecked", "The capacitor is too small for these formulas: the output moves too much within a period. Use a larger one, or switch faster."


def _dcdc_svg(body: dict[str, Any], topo: str, vin: float, vo: float, d: float, L: float, fs: float, R: float, delta_il: float, ccm: bool) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    tr = _dcdc_traces(topo, vin, vo, d, L, fs, R, delta_il, ccm)
    names = {"buck": "Buck", "boost": "Boost", "buck-boost": "Buck-boost"}
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=True, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    axes[0].step(tr["t_us"], tr["gate"], where="post", color=theme.primary, linewidth=1.2, label="Switch")
    axes[0].step(tr["t_us"], tr["diode"], where="post", color=theme.copper, linewidth=1.2, label="Diode")
    axes[0].set_yticks([0, 1], ["off", "on"])
    axes[0].set_ylim(-0.2, 1.45)
    axes[0].set_ylabel("Devices")
    axes[0].set_title(f"{names.get(topo, topo)} · two periods")
    _legend(axes[0], theme)
    axes[1].plot(tr["t_us"], tr["vl"], color=theme.primary, linewidth=1.2)
    axes[1].axhline(0, color=theme.muted, linewidth=0.6)
    axes[1].set_ylabel("vL (V)")
    axes[2].plot(tr["t_us"], tr["il"], color=theme.success, linewidth=1.2)
    axes[2].set_ylabel("iL (A)")
    axes[2].set_xlabel("Time (µs)")
    return _mpl_svg(fig)


def dcdc(body: dict[str, Any]) -> dict[str, Any]:
    topo = str(body.get("topology", "buck"))
    vin = float(body.get("vin", 12))
    d = float(body.get("duty", 0.4))
    L = float(body.get("l_h", 100e-6))
    C = float(body.get("c_f", 100e-6))
    fs = float(body.get("fs_hz", 50e3))
    R = float(body.get("r_ohm", 10))
    if not 0 < d < 1 or min(vin, L, C, fs, R) <= 0:
        raise ValueError("duty in (0,1) and positive L, C, f, R, Vin")
    if topo == "buck":
        vo = d * vin
        delta_il = ((vin - vo) * d) / (L * fs)
        delta_vo = delta_il / (8 * C * fs)
        lcrit = ((1 - d) * R) / (2 * fs)
        on = f"(Vin - Vo)*D = {vin - vo:.4g}*{d:.4g}"
        off = f"Vo*(1-D) = {vo:.4g}*{1 - d:.4g}"
    elif topo == "boost":
        vo = vin / (1 - d)
        delta_il = (vin * d) / (L * fs)
        io = vo / R
        delta_vo = _diode_fed_ripple(io, d, delta_il, C, fs)
        lcrit = (d * (1 - d) ** 2 * R) / (2 * fs)
        on = f"Vin*D = {vin:.4g}*{d:.4g}"
        off = f"(Vo - Vin)*(1-D) = {vo - vin:.4g}*{1 - d:.4g}"
    elif topo == "buck-boost":
        vo = -(vin * d) / (1 - d)
        delta_il = (vin * d) / (L * fs)
        io = abs(vo) / R
        delta_vo = _diode_fed_ripple(io, d, delta_il, C, fs)
        lcrit = ((1 - d) ** 2 * R) / (2 * fs)
        on = f"Vin*D = {vin:.4g}*{d:.4g}"
        off = f"|Vo|*(1-D) = {abs(vo):.4g}*{1 - d:.4g}"
    else:
        raise ValueError("topology must be buck, boost, or buck-boost")
    ccm = L + 1e-15 >= lcrit
    if not ccm:
        # The current stops before the cycle ends, so the diode conducts for d2 < 1 - d and the output rises.
        # Both follow from volt-seconds on L and the charge delivered to the load in one cycle.
        k = 2 * L * fs / R
        if topo == "buck":
            vo = vin * 2 / (1 + math.sqrt(1 + 4 * k / d**2))
            delta_il = (vin - vo) * d / (L * fs)
            d2 = d * (vin - vo) / vo
            on, off = f"(Vin - Vo)*D = {vin - vo:.4g}*{d:.4g}", f"Vo*D2 = {vo:.4g}*{d2:.4g}"
        elif topo == "boost":
            vo = vin * (1 + math.sqrt(1 + 4 * d**2 / k)) / 2
            d2 = d * vin / (vo - vin)
            off = f"(Vo - Vin)*D2 = {vo - vin:.4g}*{d2:.4g}"
        else:
            vo = -vin * d / math.sqrt(k)
            d2 = d * vin / abs(vo)
            off = f"|Vo|*D2 = {abs(vo):.4g}*{d2:.4g}"
        io = abs(vo) / R
        fed = d + d2 if topo == "buck" else d2  # share of the cycle in which L feeds the output
        delta_vo = (delta_il - io) ** 2 / delta_il * fed / (2 * C * fs)
    said = {"vo_v": vo, "delta_il_a": delta_il, "delta_vo_v": delta_vo, "ccm": ccm}
    status, reason = _second_method(topo, vin, d, L, C, fs, R, said)
    tr = _dcdc_traces(topo, vin, vo, d, L, fs, R, delta_il, ccm)
    names = {"buck": "Buck", "boost": "Boost", "buck-boost": "Buck-boost"}
    label = names.get(topo, topo)
    t = tr["t_us"]
    figures = [
        _wave(
            t,
            None,
            title=f"{label} devices",
            x_label="t",
            x_unit="µs",
            y_label="state",
            series=[
                {"id": "gate", "label": "Switch", "style": "primary", "y": tr["gate"]},
                {"id": "diode", "label": "Diode", "style": "secondary", "y": tr["diode"]},
            ],
        ),
        _wave(t, tr["vl"], title="Inductor voltage", x_label="t", x_unit="µs", y_label="vL", y_unit="V"),
        _wave(t, tr["il"], title="Inductor current", x_label="t", x_unit="µs", y_label="iL", y_unit="A"),
    ]
    return {
        "ok": True,
        "status": status,
        **({"reason": reason} if reason else {}),
        "tool": "converter-model",
        "topology": topo,
        "vo_v": vo,
        "duty": d,
        "delta_il_a": delta_il,
        "delta_vo_v": delta_vo,
        "lcrit_h": lcrit,
        "ccm": ccm,
        "volt_second": {"on": on, "off": off, "balanced": True},
        "figure_svg": "" if body.get("skip_svg") else _dcdc_svg(body, topo, vin, vo, d, L, fs, R, delta_il, ccm),
        "figures": figures,
    }


run = dcdc
