"""Time-domain simulation and Visual Kit plot export."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from electrical_engineer.control_studio.compose import (
    compose_closed_loop,
    only_first_source,
    other_source_responses,
    reduce_diagram,
)
from electrical_engineer.control_studio.library import num_param
from electrical_engineer.control_studio.schema import StudioError
from electrical_engineer.engines.control_runner import control_available
from electrical_engineer.runner.runs import safe_join


def _plot_path(base: Path, theme: str) -> Path:
    if theme == "dark":
        return base.with_name(f"{base.stem}_dark{base.suffix}")
    return base


def _source_filter(source: dict[str, Any] | None):
    """The source as (filter, r(t)): a unit step through the filter is exactly the source signal."""
    import control
    import numpy as np

    p = (source or {}).get("params") or {}
    kind = (source or {}).get("type") or "step"
    if kind == "ramp":
        m = num_param(p, "slope", default=1.0)
        return control.tf([m], [1.0, 0.0]), lambda t: m * t
    a = num_param(p, "amplitude", default=1.0)
    if kind == "sine":
        w = 2.0 * math.pi * num_param(p, "frequency_hz", default=1.0)
        return control.tf([a * w, 0.0], [1.0, 0.0, w * w]), lambda t: a * np.sin(w * t)
    return control.tf([a], [1.0]), lambda t: np.full_like(t, a)


def _proper(sys) -> bool:
    import numpy as np

    return len(np.trim_zeros(sys.num[0][0], "f")) <= len(np.trim_zeros(sys.den[0][0], "f"))


def _other_sources(diagram: dict[str, Any], mode: str) -> tuple[list[tuple[Any, ...]], list[str], bool]:
    """[(source block, T, T*shape, r(t))] for the sources after the first, unchecked reasons, and
    whether the first source is the setpoint the error is measured from.

    All or nothing: if one cannot be added, none is, and the reason says so.
    """
    if not mode.startswith("wired"):  # a model from meta: compose_closed_loop has said what is left out
        return [], [], True
    wired = reduce_diagram(diagram)

    def first_only(why: Any):  # what is shown is the first source alone, so its own level stands
        return [], [only_first_source(diagram, wired["sources"], why)], True

    try:
        responses, reasons = other_source_responses(diagram)
    except StudioError as exc:
        return first_only(getattr(exc, "plain", exc))
    parts = []
    for block, name, tf in responses:
        try:
            shape, reference = _source_filter(block)
        except (ValueError, TypeError):
            return first_only(f"{name} has a value Arc cannot read")
        driven = tf * shape
        if not _proper(driven):
            return first_only(f"the response to {name} jumps without limit (a derivative with nothing to smooth it)")
        parts.append((block, tf, driven, reference))
    if parts and not wired["has_setpoint"]:
        reasons.append("Arc cannot tell which source is the setpoint, so no setpoint error is shown")
        return parts, reasons, False
    return parts, reasons, True


def _error_constants(num, den, kind: str, size: float) -> dict[str, Any]:
    """Steady-state error r - y of a stable T(s) = num/den, by the final value theorem."""
    import numpy as np

    err = np.polysub(den, num) / den[-1]  # (1 - T)*den, scaled so its last term is 1 - T(0)
    e0 = float(err[-1])
    tracks = abs(e0) <= 1e-6
    out: dict[str, Any] = {
        "ess_step": 0.0 if tracks else e0 * (size if kind == "step" else 1.0),
        "Kp": None if tracks else (1.0 - e0) / e0,
    }
    if kind == "ramp":  # finite only when the step error is zero
        out["ess_ramp"] = size * float(err[-2]) if tracks and len(err) > 1 else 0.0 if tracks else None
    return out


def _output_unit(diagram: dict[str, Any]) -> str:
    for b in diagram.get("blocks") or []:
        if b.get("type") == "plant_dc_motor":
            return "rad/s"
    return ""


def _round_window_nice(x: float) -> float:
    """Round up to 1, 2, or 5 × 10^n for Auto simulation windows."""
    if not math.isfinite(x) or x <= 0:
        return 10.0
    exp = math.floor(math.log10(x))
    mag = 10.0**exp
    norm = x / mag
    step = 1.0 if norm <= 1.0 else 2.0 if norm <= 2.0 else 5.0 if norm <= 5.0 else 10.0
    out = step * mag
    if out < x - 1e-12:
        if step == 1.0:
            step = 2.0
        elif step == 2.0:
            step = 5.0
        elif step == 5.0:
            step = 10.0
        else:
            step = 10.0
            mag *= 10.0
        out = step * mag
    return float(min(600.0, max(2.0, out)))


def _auto_t_final(margins: dict[str, Any] | None, *, t_settle: float | None = None) -> float:
    if t_settle is not None and math.isfinite(t_settle) and t_settle > 0:
        return _round_window_nice(8.0 * t_settle)
    wcg = (margins or {}).get("gain_crossover_rad_s")
    if wcg and math.isfinite(float(wcg)) and float(wcg) > 0:
        return _round_window_nice(max(10.0, 6.0 / float(wcg)))
    return 10.0


def _interpolate_settle_time(t, y, settle_idx: int, y_ss: float, band: float) -> float:
    """Linear crossing time when the response last enters the ±2% band."""
    if settle_idx >= len(y) - 1:
        return float(t[settle_idx])
    ti = float(t[settle_idx])
    tj = float(t[settle_idx + 1])
    yi = float(y[settle_idx])
    yj = float(y[settle_idx + 1])
    ai = abs(yi - y_ss)
    aj = abs(yj - y_ss)
    if ai <= band:
        return ti
    if aj > band:
        return ti
    if abs(ai - aj) < 1e-15:
        return ti
    frac = (ai - band) / (ai - aj)
    frac = max(0.0, min(1.0, frac))
    return ti + frac * (tj - ti)


def _step_metrics(t, y, setpoint: float | None, window_s: float, *, stable: bool = True) -> dict[str, Any]:
    import numpy as np

    t = np.asarray(t, dtype=float)
    y = np.asarray(y, dtype=float)
    sp = abs(setpoint or 1.0)
    if len(y) < 2:
        return {
            "status": "not_settled",
            "settled": False,
            "window_s": window_s,
            "value_at_end": float(y[-1]) if len(y) else None,
            "setpoint": setpoint,
        }
    # Flatness first: a response that has stopped moving has a final value y_ss.
    tail_n = max(3, int(len(y) * 0.1))
    tail = y[-tail_n:]
    y_ss = float(tail.mean())
    flat = stable and float(tail.max() - tail.min()) <= 0.01 * max(abs(y_ss), 1e-9)
    # Textbook definitions (Ogata, Nise, Franklin and Powell): settling time and percent
    # overshoot are measured against the FINAL value, not the setpoint. The setpoint only
    # enters through the steady-state error e_ss = (setpoint - y_ss) / setpoint.
    sse_pct = None if setpoint is None else abs(setpoint - y_ss) / sp * 100.0
    on_target = sse_pct is None or sse_pct <= 2.0
    if not flat:
        status = "not_settled"
    elif on_target:
        status = "settled"
    else:
        status = "settled_off_target"
    metrics: dict[str, Any] = {
        "status": status,
        "settled": status == "settled",
        "window_s": window_s,
        "final_value": y_ss if flat else float(y[-1]),
        "value_at_end": float(y[-1]),
        "setpoint": setpoint,
        "steady_state_error_pct": round(sse_pct, 1) if flat and sse_pct is not None else None,
        "on_target": on_target if flat and sse_pct is not None else None,
        "t_settle_s": None,
        "overshoot_pct": None,
        "band_pct": 2.0 if flat else None,
    }
    if flat:
        band = 0.02 * max(abs(y_ss), 1e-9)
        settle_idx = 0
        for i in range(len(y) - 1, -1, -1):
            if abs(float(y[i]) - y_ss) > band:
                settle_idx = i
                break
        peak = float(np.max(y)) if y_ss >= 0 else float(np.min(y))
        over = abs(peak - y_ss) / abs(y_ss) * 100.0 if abs(y_ss) > 1e-9 else None  # no percent of zero
        peak_idx = int(np.argmax(y)) if y_ss >= 0 else int(np.argmin(y))
        metrics["t_settle_s"] = _interpolate_settle_time(t, y, settle_idx, y_ss, band)
        metrics["overshoot_pct"] = None if over is None else round(over, 2)
        metrics["peak_t_s"] = float(t[peak_idx])
        metrics["peak_value"] = peak
    if status == "not_settled":
        slope = float((y[-1] - y[-tail_n]) / max(float(t[-1] - t[-tail_n]), 1e-9))
        metrics["tail_slope"] = slope
        metrics["aria_summary"] = (
            f"Closed-loop step response, not settled within {window_s:.0f} s, "
            f"at {y[-1]:.3g}" + ("" if setpoint is None else f" toward setpoint {setpoint:g}")
        )
    elif status == "settled_off_target":
        direction = "below" if y_ss < setpoint else "above"
        metrics["direction"] = direction
        metrics["aria_summary"] = (
            f"Step response settles in {metrics['t_settle_s']:.2g} s at a final value of {y_ss:.3g}, "
            f"{sse_pct:.1f}% {direction} setpoint"
        )
    else:
        metrics["aria_summary"] = (
            f"Closed-loop step response settled in {metrics['t_settle_s']:.2g} s "
            f"at {y_ss:.3g} within {window_s:.0f} s"
        )
    return metrics


def _draw_curves(curves: list[tuple[Path, Any, Any, str]], unit: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    from electrical_engineer.visual_kit.design_tokens import get_theme
    from electrical_engineer.visual_kit.mpl_theme import apply_theme

    for theme_name in ("light", "dark"):
        theme = get_theme(theme_name)
        for base, tt, yy, title in curves:
            path = _plot_path(base, theme_name)
            _, ax = plt.subplots(figsize=(theme.fig_w, theme.fig_h))
            apply_theme(ax, theme)
            ax.plot(tt, yy, color=theme.primary, linewidth=1.5)
            ax.set_xlabel("Time (s)")
            ax.set_ylabel("Output" + (f" ({unit})" if unit else ""))
            ax.set_title(title)
            fig = ax.figure
            fig.patch.set_facecolor(theme.canvas)
            plt.tight_layout()
            plt.savefig(path, dpi=theme.dpi, facecolor=theme.canvas)
            plt.close()


def simulate(
    diagram: dict[str, Any],
    *,
    run_dir: Path | None = None,
    t_final: float | str = 10.0,
    margins: dict[str, Any] | None = None,
    plots: bool = True,
) -> dict[str, Any]:
    if not control_available():
        return {"ok": False, "error": "python-control missing", "unchecked": True}
    import control
    import numpy as np

    from electrical_engineer.engines.solvers.control import routh_hurwitz

    sys, meta = compose_closed_loop(diagram)
    num, den = sys.num[0][0], sys.den[0][0]
    routh = routh_hurwitz(den.tolist())
    stable = bool(routh["stable"])
    source = meta.get("source")
    kind = source["type"] if source else "step"
    shape, reference = _source_filter(source)
    driven = sys * shape
    others, more, has_setpoint = _other_sources(diagram, meta["mode"])
    reasons = list(dict.fromkeys([*meta["unchecked_reasons"], *more]))
    # Routh describes the loop seen from the first source; the summed response also needs the other paths stable.
    stable = stable and all(routh_hurwitz(tf.den[0][0].tolist())["stable"] for _, tf, _, _ in others)

    def respond(times):
        """The response to all sources together."""
        tt, yy = control.step_response(driven, T=times)
        for _, _, part, _ in others:
            yy = yy + control.step_response(part, T=times)[1]
        return tt, yy

    run_dir = run_dir or safe_join(Path("runs"), "_control_studio_scratch")
    if t_final == "auto" or t_final is None:
        t_probe = np.linspace(0, 10.0, 500)
        t_p, y_p = respond(t_probe)
        level = float(reference(t_p)[-1]) if has_setpoint else None
        probe = _step_metrics(t_p, y_p, level, 10.0, stable=stable)
        t_final = _auto_t_final(margins, t_settle=probe.get("t_settle_s"))
    t_final = float(t_final)
    run_dir.mkdir(parents=True, exist_ok=True)
    step_png = run_dir / "studio_step.png"
    impulse_png = run_dir / "studio_impulse.png"
    t = np.linspace(0, t_final, max(500, int(t_final * 50)))
    t_step, y_step = respond(t)
    t_imp, y_imp = control.impulse_response(sys, T=t)

    r_step = reference(t_step)
    size_in = float(np.max(np.abs(r_step))) if kind == "sine" else float(r_step[-1])  # of the first source
    setpoint = size_in if has_setpoint else None
    unit = _output_unit(diagram)
    metrics = _step_metrics(t_step, y_step, setpoint, t_final, stable=stable)
    if kind != "step":
        metrics["aria_summary"] = f"Closed-loop {kind} response, {y_step[-1]:.3g} at {t_final:g} s"
    step_series = {
        "t": [float(x) for x in t_step],
        "y": [float(x) for x in y_step],
        "setpoint": setpoint,
        "unit": unit,
        "input": kind,
        "r": [float(x) for x in r_step],
        "metrics": metrics,
    }

    if plots:
        curves = [(step_png, t_step, y_step, f"Closed-loop {kind} response"), (impulse_png, t_imp, y_imp, "Impulse response")]
        _draw_curves(curves, unit)

    # The final value exists only for a stable loop driven by a step, and is T(0)*amplitude whatever the window.
    steps = kind == "step" and all(block["type"] == "step" for block, *_ in others)
    y_ss = float(num[-1] / den[-1]) * size_in if stable and steps else None
    if y_ss is not None:
        y_ss += sum(float(tf.num[0][0][-1] / tf.den[0][0][-1]) * float(r(t_step)[-1]) for _, tf, _, r in others)
    size = float(shape.num[0][0][0])
    error_constants = _error_constants(num, den, kind, size) if stable else None
    if others and error_constants:
        # The error the other sources leave: r - y of the sum, which exists only when every source is a step.
        error_constants["ess_step"] = None
        if not has_setpoint:
            error_constants["Kp"] = None
        elif steps:
            ess = setpoint - y_ss
            error_constants["ess_step"] = 0.0 if abs(ess) <= 1e-6 else ess
        if "ess_ramp" in error_constants:
            error_constants["ess_ramp"] = None
    return {
        "ok": True,
        "unchecked": bool(reasons),
        "unchecked_reasons": reasons,
        "tool": "python-control",
        "step_png": str(step_png),
        "impulse_png": str(impulse_png),
        "y_ss": y_ss,
        "y_final": float(y_step[-1]),
        "step_series": step_series,
        "compose": meta,
        "routh": routh,
        "error_constants": error_constants,
    }
