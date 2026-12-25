"""Frequency-domain and stability analysis."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.control_studio.compose import (
    compose_closed_loop,
    open_loop_with_controller,
)
from electrical_engineer.control_studio.margins import extract_margins
from electrical_engineer.control_studio.plotting import plot_bode, plot_nyquist, plot_root_locus
from electrical_engineer.control_studio.schema import StudioError
from electrical_engineer.engines.control_runner import control_available
from electrical_engineer.runner.runs import safe_join


def _plot_path(base: Path, theme: str) -> Path:
    if theme == "dark":
        return base.with_name(f"{base.stem}_dark{base.suffix}")
    return base


PLOTS = ("bode", "nyquist", "root_locus")


def _loops(diagram: dict[str, Any]) -> tuple[Any, dict[str, Any], Any, dict[str, Any]]:
    closed, meta = compose_closed_loop(diagram)
    try:
        ol, ol_meta = open_loop_with_controller(diagram)
    except StudioError:
        ol, ol_meta = closed, {"mode": "fallback_closed"}
    return closed, meta, ol, ol_meta


def draw_plot(diagram: dict[str, Any], name: str, theme_name: str, run_dir: Path) -> Path:
    """Draw one of PLOTS in one theme. Drawing is slow, so the page asks only for the plot it shows."""
    import matplotlib

    matplotlib.use("Agg")
    from electrical_engineer.visual_kit.design_tokens import get_theme

    closed, _, ol, _ = _loops(diagram)
    path, theme = _plot_path(run_dir / f"studio_{name}.png", theme_name), get_theme(theme_name)
    if name == "bode":
        plot_bode(ol, path, extract_margins(ol), theme)
    elif name == "nyquist":
        plot_nyquist(ol, path, theme)
    else:
        plot_root_locus(ol, closed, path, theme)
    return path


def analyze(diagram: dict[str, Any], *, run_dir: Path | None = None, plots: bool = True) -> dict[str, Any]:
    if not control_available():
        return {"ok": False, "error": "python-control missing", "unchecked": True}
    import numpy as np

    closed, meta, ol, ol_meta = _loops(diagram)
    run_dir = run_dir or safe_join(Path("runs"), "_control_studio_scratch")
    run_dir.mkdir(parents=True, exist_ok=True)
    num = [float(x) for x in closed.num[0][0].tolist()]
    den = [float(x) for x in closed.den[0][0].tolist()]
    poles = [{"re": float(p.real), "im": float(p.imag)} for p in np.roots(den)]
    zeros = [{"re": float(z.real), "im": float(z.imag)} for z in np.roots(num)]

    margins = extract_margins(ol)
    bode_png = run_dir / "studio_bode.png"
    nyquist_png = run_dir / "studio_nyquist.png"
    rlocus_png = run_dir / "studio_root_locus.png"

    if plots:
        for theme_name in ("light", "dark"):
            for name in PLOTS:
                draw_plot(diagram, name, theme_name, run_dir)

    return {
        "ok": True,
        "unchecked": bool(meta["unchecked_reasons"]),
        "unchecked_reasons": meta["unchecked_reasons"],
        "num": num,
        "den": den,
        "poles": poles,
        "zeros": zeros,
        **margins,
        "compose": {**meta, "open_loop": ol_meta},
        "paths": {
            "bode": str(bode_png),
            "nyquist": str(nyquist_png),
            "root_locus": str(rlocus_png),
        },
    }
