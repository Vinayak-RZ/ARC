"""Learning Lab tokens for Visual Kit."""

from __future__ import annotations

from electrical_engineer.visual_kit.design_tokens import (
    DK_CANVAS,
    FONT_SANS_STACK,
    LIGHT,
    LL_CANVAS,
    LL_COBALT,
    get_theme,
)


def test_light_theme_learning_lab_palette() -> None:
    t = get_theme("light")
    assert t.canvas == LL_CANVAS == "#F4F6F8"
    assert t.surface == "#FFFFFF"
    assert t.ink == "#1B2430"
    assert t.muted == "#59697C"
    assert t.body == "#465568"
    assert t.primary == LL_COBALT == "#285FC5"
    assert t.primary_dark == "#1D47A3"
    assert t.copper == "#E07A3F"
    assert t.success == "#1A6B45"
    assert t.fault == t.critical == "#D0312D"
    assert t.hairline == "#D5DDE6"
    assert t.bg == t.surface
    assert t.font_family == "DejaVu Sans"
    assert "Geist" in FONT_SANS_STACK
    assert "Inter" in FONT_SANS_STACK


def test_dark_theme_is_paired() -> None:
    d = get_theme("dark")
    assert d.name == "dark"
    assert d.canvas == DK_CANVAS
    assert d.primary != LIGHT.primary
