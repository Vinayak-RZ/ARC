"""Plot panels for each Signals Studio view, computed on the server so a headless agent can show them.

A view's panels come from ``signals_studio/panels/<view>.py``: a function decorated with
``@panel_maker("<view>")`` that takes the view's params and returns a list of panels::

    {"id": "time", "title": "x(t) and y(t)", "x_label": "t", "x_unit": "s", "y_label": "amplitude",
     "y_unit": "", "series": [{"label": "x(t)", "x": [...], "y": [...], "style": "line"}]}

``style`` is ``line``, ``stem`` or ``points``. ``draw`` renders panels with the design tokens
(``visual_kit``) to SVG and PNG; ``to_csv`` writes every series in long form.
"""

from __future__ import annotations

import csv
import importlib
import io
import math
import pkgutil
from collections.abc import Callable
from pathlib import Path
from typing import Any

from electrical_engineer.signals_studio.schema import VIEWS, SignalsStudioError

Panel = dict[str, Any]
_MAKERS: dict[str, Callable[[dict[str, Any]], list[Panel]]] = {}
_loaded = False


def panel_maker(view: str) -> Callable[[Callable[[dict[str, Any]], list[Panel]]], Callable[[dict[str, Any]], list[Panel]]]:
    def register(fn: Callable[[dict[str, Any]], list[Panel]]) -> Callable[[dict[str, Any]], list[Panel]]:
        if view not in VIEWS:
            raise ValueError(f"panel_maker for unknown view {view!r}")
        _MAKERS[view] = fn
        return fn

    return register


def _load() -> None:
    global _loaded
    if _loaded:
        return
    from electrical_engineer.signals_studio import panels as pkg

    for info in pkgutil.iter_modules(pkg.__path__):
        importlib.import_module(f"{pkg.__name__}.{info.name}")
    _loaded = True


def views_with_panels() -> list[str]:
    _load()
    return [v for v in VIEWS if v in _MAKERS]


def panels(view: str, params: dict[str, Any]) -> list[Panel]:
    _load()
    if view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}")
    maker = _MAKERS.get(view)
    if maker is None:
        return []
    out = maker(params)
    for p in out:
        for s in p["series"]:
            s["x"] = [float(v) for v in s["x"]]
            s["y"] = [float(v) for v in s["y"]]
    return out


def to_csv(view: str, items: list[Panel]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["view", "panel", "series", "x", "y", "x_unit", "y_unit"])
    for p in items:
        for s in p["series"]:
            for x, y in zip(s["x"], s["y"]):
                if not (math.isfinite(x) and math.isfinite(y)):
                    continue  # NaN gaps separate drawn segments (spectral replicas); they are not data
                w.writerow([view, p["id"], s["label"], f"{x:.9g}", f"{y:.9g}", p.get("x_unit", ""), p.get("y_unit", "")])
    return buf.getvalue()


def draw(title: str, items: list[Panel], out: Path, *, theme_name: str = "light") -> list[Path]:
    """Draw the panels stacked in one figure; write ``out.svg`` and ``out.png``. Returns both paths."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    from electrical_engineer.visual_kit.design_tokens import get_theme
    from electrical_engineer.visual_kit.mpl_theme import apply_theme

    theme = get_theme("dark" if theme_name == "dark" else "light")
    colors = [theme.primary, theme.copper, theme.success, theme.accent, theme.muted]
    n = max(1, len(items))
    fig, axes = plt.subplots(n, 1, figsize=(7.2, 2.4 * n), squeeze=False)
    for ax, p in zip(axes[:, 0], items):
        apply_theme(ax, theme)
        for i, s in enumerate(p["series"]):
            c = colors[i % len(colors)]
            if s.get("style") == "stem":
                ax.vlines(s["x"], 0, s["y"], color=c, linewidth=1.2)
                ax.plot(s["x"], s["y"], "o", color=c, markersize=3, label=s["label"])
            elif s.get("style") == "points":
                ax.plot(s["x"], s["y"], "o", color=c, markersize=3.5, label=s["label"])
            else:
                ax.plot(s["x"], s["y"], color=c, linewidth=1.5, label=s["label"])
        unit = lambda u: f" ({u})" if u else ""
        ax.set_xlabel(p.get("x_label", "") + unit(p.get("x_unit")), fontsize=8)
        ax.set_ylabel(p.get("y_label", "") + unit(p.get("y_unit")), fontsize=8)
        ax.set_title(p.get("title", ""), fontsize=9.5, color=theme.ink, loc="left")
        ax.tick_params(labelsize=7.5)
        if p.get("equal_aspect"):
            ax.set_aspect("equal", adjustable="datalim")  # a z- or s-plane: circles stay round
        if len(p["series"]) > 1:
            ax.legend(frameon=False, fontsize=7, loc="upper right", labelcolor=theme.ink)
    if not items:
        axes[0, 0].text(0.5, 0.5, "No plot for this view yet", ha="center", va="center", color=theme.muted)
        axes[0, 0].set_axis_off()
    fig.suptitle(title, fontsize=10.5, color=theme.ink, x=0.02, ha="left")
    fig.tight_layout()
    paths = [out.with_suffix(".svg"), out.with_suffix(".png")]
    fig.savefig(paths[0], format="svg")
    fig.savefig(paths[1], format="png", dpi=144)
    plt.close(fig)
    return paths
