"""Figure helpers shared by the syllabus simulators: data traces and matplotlib SVG."""

from __future__ import annotations

import math
from typing import Any

_PI = math.pi


_SQRT2 = math.sqrt(2.0)


def _wave(
    xs: list[float],
    ys: list[float] | None,
    *,
    title: str,
    x_label: str = "x",
    x_unit: str = "",
    y_label: str = "y",
    y_unit: str = "",
    series: list[dict[str, Any]] | None = None,
    markers: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    fig: dict[str, Any] = {
        "title": title,
        "x": xs,
        "x_label": x_label,
        "x_unit": x_unit,
        "y_label": y_label,
        "y_unit": y_unit,
    }
    if series:
        fig["series"] = series
    else:
        fig["y"] = ys or []
    if markers:
        fig["markers"] = markers
    return fig


def _mpl_svg(fig) -> str:
    """Matplotlib SVG markup for the page. The browser draws this; there is no PNG."""
    import io
    import re

    import matplotlib.pyplot as plt

    buf = io.StringIO()
    fig.savefig(buf, format="svg")
    plt.close(fig)
    raw = buf.getvalue()
    start = raw.find("<svg")
    svg = raw[start:] if start >= 0 else raw
    end = svg.find(">")
    head, rest = svg[:end], svg[end:]
    head = re.sub(r'\s(?:width|height)="[^"]*"', "", head)
    return head + rest


def _theme(body: dict[str, Any]):
    from electrical_engineer.visual_kit.design_tokens import get_theme

    name = "dark" if str(body.get("theme") or "light") == "dark" else "light"
    return get_theme(name)


def _style(ax, theme) -> None:
    from electrical_engineer.visual_kit.mpl_theme import apply_theme

    apply_theme(ax, theme)
    ax.tick_params(labelsize=7.5)
    ax.xaxis.label.set_fontsize(8)
    ax.yaxis.label.set_fontsize(8)
    ax.title.set_fontsize(10)


def _legend(ax, theme) -> None:
    ax.legend(frameon=False, fontsize=7, loc="upper right", labelcolor=theme.ink)
