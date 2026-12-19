"""Layout bbox should fit the studio canvas at fitView minZoom (regression for clipped Step/Scope)."""

from __future__ import annotations

from electrical_engineer.control_studio.goldens import pid_dc_motor
from electrical_engineer.control_studio.layout import BLOCK_W, ORIGIN_X, layout_chain


def _block_span(block: dict) -> tuple[float, float]:
    w = 56.0 if block.get("type") == "sum" else float(BLOCK_W)
    x = float(block.get("x") or 0)
    return x, x + w


def test_pid_golden_bbox_fits_viewport_at_min_zoom() -> None:
    diagram = layout_chain(pid_dc_motor())
    blocks = diagram["blocks"]
    min_x = min(_block_span(b)[0] for b in blocks)
    max_x = max(_block_span(b)[1] for b in blocks)
    width = max_x - min_x
    # 1280px viewport, three-column Control Studio (studio.css, .cs-ctl wide grid): the app nav takes
    # ~54px, the palette 168px and the results column max(440px, 36%). The inspector is a strip under
    # the canvas, so it does not take width from it.
    studio_w = 1280.0 - 54.0
    results_w = max(440.0, 0.36 * studio_w)
    canvas_w = studio_w - 168.0 - results_w
    # FitViewOnChange clamps fitView zoom to [0.85, 1.25], so the diagram is drawn at 0.85 at least.
    min_fit_zoom = 0.85
    assert width > 0
    assert min_x >= ORIGIN_X - 4
    assert width * min_fit_zoom <= canvas_w, (
        f"diagram width {width:.0f}px at zoom {min_fit_zoom} exceeds the {canvas_w:.0f}px canvas"
    )
