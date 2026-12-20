"""Server-rendered frequency-domain plots for Control Studio (Bode, Nyquist, root locus).

Sized for a narrow results column (~480 px wide) and an expanded overlay (~1100 px wide):
8 x 5 in at 160 dpi, tight bounding box, 12 pt ticks, 13 pt axis labels, 2 px lines, and a
transparent figure so the PNG sits on whatever surface the UI uses (text colour follows the theme).
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

PLOT_DPI = 160
FIG_W, FIG_H = 8.0, 5.0
TICK_PT = 12.0
LABEL_PT = 13.0
NOTE_PT = 11.5
LINE_W = 2.2


def _prep(theme):
    import matplotlib as mpl

    from electrical_engineer.visual_kit.mpl_theme import arc_rcparams

    mpl.rcParams.update(arc_rcparams(theme))
    mpl.rcParams.update(
        {
            "axes.labelsize": LABEL_PT,
            "xtick.labelsize": TICK_PT,
            "ytick.labelsize": TICK_PT,
            "legend.fontsize": NOTE_PT,
            "lines.linewidth": LINE_W,
            "axes.facecolor": "none",
            "figure.facecolor": "none",
            "savefig.facecolor": "none",
        }
    )


def _style_axes(ax, theme) -> None:
    ax.set_facecolor("none")
    ax.tick_params(colors=theme.ink, labelsize=TICK_PT, length=4, width=1.0)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color(theme.hairline_strong)
        ax.spines[side].set_linewidth(1.2)
    ax.grid(True, color=theme.hairline, linewidth=0.8, alpha=0.7)
    ax.set_axisbelow(True)
    ax.xaxis.label.set_color(theme.ink)
    ax.yaxis.label.set_color(theme.ink)
    ax.xaxis.label.set_size(LABEL_PT)
    ax.yaxis.label.set_size(LABEL_PT)


def _note(ax, x, y, text: str, theme, edge: str, *, dx: int = 8, dy: int = 8, ha: str = "left") -> None:
    ax.annotate(
        text,
        xy=(x, y),
        xytext=(dx, dy),
        textcoords="offset points",
        fontsize=NOTE_PT,
        color=theme.ink,
        ha=ha,
        bbox={"boxstyle": "round,pad=0.3", "facecolor": theme.surface, "edgecolor": edge, "linewidth": 1.2},
        arrowprops={"arrowstyle": "-", "color": edge, "linewidth": 1.0},
        zorder=6,
    )


def _save(fig, path: Path) -> None:
    fig.savefig(path, dpi=PLOT_DPI, bbox_inches="tight", pad_inches=0.06, transparent=True)


def _decade_label(x: float, _pos: float) -> str:
    if x <= 0:
        return ""
    return rf"$10^{{{round(math.log10(x))}}}$"


def _freq_window(sys, margins: dict[str, Any]) -> tuple[float, float]:
    """Decade-aligned x range around the system's corner frequencies and crossovers."""
    import numpy as np

    marks: list[float] = []
    for poly in (getattr(sys, "num", None), getattr(sys, "den", None)):
        try:
            roots = np.roots(np.atleast_1d(np.squeeze(poly)).astype(float))
        except (TypeError, ValueError):
            continue
        marks += [abs(r) for r in roots if abs(r) > 1e-9]
    for key in ("gain_crossover_rad_s", "phase_crossover_rad_s"):
        v = margins.get(key)
        if isinstance(v, (int, float)) and math.isfinite(v) and v > 0:
            marks.append(float(v))
    if not marks:
        return 1e-2, 1e2
    lo = math.floor(math.log10(min(marks))) - 1
    hi = math.ceil(math.log10(max(marks))) + 1
    lo, hi = max(lo, -3), min(hi, 4)
    if hi - lo < 3:
        hi = lo + 3
    return 10.0**lo, 10.0**hi


def plot_bode(sys, path: Path, margins: dict[str, Any], theme) -> None:
    """Open-loop Bode: magnitude over phase on a shared frequency axis, GM/PM marked."""
    import matplotlib.pyplot as plt
    import numpy as np
    from matplotlib.ticker import FixedLocator, FuncFormatter, MultipleLocator

    _prep(theme)
    x_lo, x_hi = _freq_window(sys, margins)
    omega = np.logspace(math.log10(x_lo), math.log10(x_hi), 1500)
    resp = _freq_response(sys, omega)
    mag_db = 20 * np.log10(np.maximum(np.abs(resp), 1e-15))
    phase_deg = np.degrees(np.unwrap(np.angle(resp)))

    fig, (ax_m, ax_p) = plt.subplots(2, 1, figsize=(FIG_W, FIG_H), sharex=True, gridspec_kw={"hspace": 0.1})
    for ax in (ax_m, ax_p):
        _style_axes(ax, theme)
    ax_m.semilogx(omega, mag_db, color=theme.primary)
    ax_p.semilogx(omega, phase_deg, color=theme.primary)
    ax_m.axhline(0, color=theme.muted, linewidth=1.2, linestyle="--")
    ax_p.axhline(-180, color=theme.muted, linewidth=1.2, linestyle="--")
    ax_m.set_ylabel("Magnitude (dB)")
    ax_p.set_ylabel("Phase (°)")
    ax_p.set_xlabel("Frequency ω (rad/s)")
    ax_m.tick_params(labelbottom=False)
    decades = [10.0**p for p in range(round(math.log10(x_lo)), round(math.log10(x_hi)) + 1)]
    ax_p.set_xlim(x_lo, x_hi)
    ax_p.xaxis.set_major_locator(FixedLocator(decades))
    ax_p.xaxis.set_major_formatter(FuncFormatter(_decade_label))
    span = float(phase_deg.max() - phase_deg.min())
    ax_p.yaxis.set_major_locator(MultipleLocator(45 if span <= 270 else 90))
    ax_m.yaxis.set_major_locator(plt.MaxNLocator(5))

    wgc, wpc = margins.get("gain_crossover_rad_s"), margins.get("phase_crossover_rad_s")
    gm_db, pm = margins.get("gain_margin_db"), margins.get("phase_margin_deg")
    if _finite(wgc) and x_lo <= wgc <= x_hi:
        ph = float(np.interp(wgc, omega, phase_deg))
        for ax in (ax_m, ax_p):
            ax.axvline(wgc, color=theme.fault, linewidth=1.2, linestyle=":")
        ax_m.plot(wgc, 0.0, "o", color=theme.fault, markersize=8, zorder=5)
        ax_p.plot(wgc, ph, "o", color=theme.fault, markersize=8, zorder=5)
        if _finite(pm):
            ax_p.plot([wgc, wgc], [-180, ph], color=theme.fault, linewidth=3.0, solid_capstyle="butt", zorder=4)
            _note(ax_p, wgc, (ph - 180) / 2, f"PM = {pm:.1f}°", theme, theme.fault, dx=10, dy=0)
        _note(ax_m, wgc, 0.0, f"ωgc = {wgc:.3g}", theme, theme.fault, dx=-14, dy=-34, ha="right")
    if _finite(wpc) and x_lo <= wpc <= x_hi:
        mg = float(np.interp(wpc, omega, mag_db))
        for ax in (ax_m, ax_p):
            ax.axvline(wpc, color=theme.warning, linewidth=1.2, linestyle=":")
        ax_m.plot(wpc, mg, "s", color=theme.warning, markersize=8, zorder=5)
        ax_p.plot(wpc, -180.0, "s", color=theme.warning, markersize=8, zorder=5)
        if _finite(gm_db):
            ax_m.plot([wpc, wpc], [mg, 0.0], color=theme.warning, linewidth=3.0, solid_capstyle="butt", zorder=4)
            _note(ax_m, wpc, mg / 2, f"GM = {gm_db:.1f} dB", theme, theme.warning, dx=16, dy=18)
        _note(ax_p, wpc, -180.0, f"ωpc = {wpc:.3g}", theme, theme.warning, dx=10, dy=-26)
    _save(fig, path)
    plt.close(fig)


def plot_nyquist(sys, path: Path, theme) -> None:
    """Open-loop Nyquist locus L(jω) with the critical point -1 and the unit circle."""
    import matplotlib.pyplot as plt
    import numpy as np

    _prep(theme)
    omega = np.logspace(-3, 3.5, 4000)
    resp = _freq_response(sys, omega)
    fig, ax = plt.subplots(figsize=(FIG_W, FIG_H))
    _style_axes(ax, theme)
    ax.axhline(0, color=theme.hairline_strong, linewidth=1.0)
    ax.axvline(0, color=theme.hairline_strong, linewidth=1.0)
    theta = np.linspace(0, 2 * np.pi, 400)
    ax.plot(np.cos(theta), np.sin(theta), color=theme.muted, linewidth=1.2, linestyle=":", label="|L| = 1")
    ax.plot(resp.real, resp.imag, color=theme.primary, label="ω > 0")
    ax.plot(resp.real, -resp.imag, color=theme.primary, linestyle="--", alpha=0.65, label="ω < 0")
    ax.plot([-1], [0], "P", color=theme.fault, markersize=13, zorder=6, label="−1")
    # Direction of increasing frequency, at the point nearest |L| = 1.
    idx = int(np.argmin(np.abs(np.abs(resp) - 1.0)))
    idx = min(max(idx, 1), len(resp) - 2)
    ax.annotate(
        "",
        xy=(resp[idx + 1].real, resp[idx + 1].imag),
        xytext=(resp[idx - 1].real, resp[idx - 1].imag),
        arrowprops={"arrowstyle": "-|>", "color": theme.primary, "linewidth": 2.0, "mutation_scale": 22},
        zorder=5,
    )
    near = resp[np.abs(resp) <= 3.0]
    pts = np.concatenate([near.real, near.real, [-1.5, 1.0]])
    pts_i = np.concatenate([near.imag, -near.imag, [-1.0, 1.0]])
    pad = 0.15 * max(pts.max() - pts.min(), pts_i.max() - pts_i.min())
    ax.set_xlim(pts.min() - pad, pts.max() + pad)
    ax.set_ylim(pts_i.min() - pad, pts_i.max() + pad)
    ax.set_aspect("equal", adjustable="datalim")
    ax.set_xlabel("Real part of L(jω)")
    ax.set_ylabel("Imaginary part of L(jω)")
    leg = ax.legend(loc="best", frameon=True, facecolor=theme.surface, edgecolor=theme.hairline)
    for t in leg.get_texts():
        t.set_color(theme.ink)
    _save(fig, path)
    plt.close(fig)


def plot_root_locus(sys, closed, path: Path, theme) -> None:
    """Root locus of the open loop L(s); closed-loop poles at K = 1 are marked."""
    import control
    import matplotlib.pyplot as plt
    import numpy as np

    _prep(theme)
    gains = np.concatenate([[0.0], np.logspace(-4, 5, 3000)])
    data = control.root_locus_map(sys, gains=gains)
    loci = np.asarray(data.loci)
    poles = np.asarray(data.poles, dtype=complex)
    zeros = np.asarray(data.zeros, dtype=complex)
    try:
        cl = np.roots(np.atleast_1d(np.squeeze(closed.den)).astype(float))
    except (TypeError, ValueError):
        cl = np.array([], dtype=complex)

    fig, ax = plt.subplots(figsize=(FIG_W, FIG_H))
    _style_axes(ax, theme)
    ax.axvline(0, color=theme.muted, linewidth=1.2, linestyle="--")
    ax.axhline(0, color=theme.hairline_strong, linewidth=1.0)
    for k in range(loci.shape[1]):
        ax.plot(loci[:, k].real, loci[:, k].imag, color=theme.primary, linewidth=LINE_W)
    ax.plot(poles.real, poles.imag, "x", color=theme.ink, markersize=11, markeredgewidth=2.4, label="Poles of L", zorder=5)
    if zeros.size:
        ax.plot(zeros.real, zeros.imag, "o", markerfacecolor="none", color=theme.ink, markersize=10, markeredgewidth=2.0, label="Zeros of L", zorder=5)
    if cl.size:
        ax.plot(cl.real, cl.imag, "s", color=theme.fault, markersize=9, label="Closed-loop poles (K = 1)", zorder=6)
    anchor = np.concatenate([poles, zeros, cl, [0j]])
    xr = float(anchor.real.max() - anchor.real.min())
    yr = float(np.abs(anchor.imag).max())
    xpad = 0.3 * xr + 0.6
    ypad = max(0.35 * yr, 0.3 * (xr + 1.0))
    ax.set_xlim(anchor.real.min() - xpad, anchor.real.max() + xpad)
    ax.set_ylim(-(yr + ypad), yr + ypad)
    ax.set_xlabel("Real axis (1/s)")
    ax.set_ylabel("Imaginary axis (rad/s)")
    leg = ax.legend(loc="lower left", frameon=True, facecolor=theme.surface, edgecolor=theme.hairline)
    for t in leg.get_texts():
        t.set_color(theme.ink)
    _save(fig, path)
    plt.close(fig)


def _finite(x: Any) -> bool:
    return isinstance(x, (int, float)) and math.isfinite(x)


def _freq_response(sys, omega):
    import control
    import numpy as np

    resp = control.frequency_response(sys, omega)
    return np.asarray(resp.complex, dtype=complex).reshape(-1)
