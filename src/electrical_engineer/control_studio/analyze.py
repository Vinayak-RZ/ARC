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


def _plot_path(base: Path, theme: str) -> Path:
    if theme == "dark":
        return base.with_name(f"{base.stem}_dark{base.suffix}")
    return base


def analyze(diagram: dict[str, Any], *, run_dir: Path | None = None) -> dict[str, Any]:
    if not control_available():
        return {"ok": False, "error": "python-control missing", "unchecked": True}
    import matplotlib

    matplotlib.use("Agg")
    import numpy as np

    from electrical_engineer.visual_kit.design_tokens import get_theme

    closed, meta = compose_closed_loop(diagram)
    run_dir = run_dir or Path("runs") / "_control_studio_scratch"
    run_dir.mkdir(parents=True, exist_ok=True)
    num = [float(x) for x in closed.num[0][0].tolist()]
    den = [float(x) for x in closed.den[0][0].tolist()]
    poles = np.roots(den).tolist()
    zeros = np.roots(num).tolist() if len(num) > 1 else []

    try:
        ol, ol_meta = open_loop_with_controller(diagram)
    except StudioError:
        ol = closed
        ol_meta = {"mode": "fallback_closed"}

    margins = extract_margins(ol)
    bode_png = run_dir / "studio_bode.png"
    nyquist_png = run_dir / "studio_nyquist.png"
    rlocus_png = run_dir / "studio_root_locus.png"

    for theme_name in ("light", "dark"):
        theme = get_theme(theme_name)
        plot_bode(ol, _plot_path(bode_png, theme_name), margins, theme)
        plot_nyquist(ol, _plot_path(nyquist_png, theme_name), theme)
        plot_root_locus(ol, closed, _plot_path(rlocus_png, theme_name), theme)

    return {
        "ok": True,
        "unchecked": bool(meta["unchecked_reasons"]),
        "unchecked_reasons": meta["unchecked_reasons"],
        "num": num,
        "den": den,
        "poles": [complex(p).real for p in poles] if poles else [],
        "zeros": [complex(z).real for z in zeros] if zeros else [],
        **margins,
        "compose": {**meta, "open_loop": ol_meta},
        "paths": {
            "bode": str(bode_png),
            "nyquist": str(nyquist_png),
            "root_locus": str(rlocus_png),
        },
    }
