"""Learning Lab design tokens — canonical palette for Arc Visual Kit plots.

UI (`ui/src/tokens.css`) may mirror these on a stacked PR; keep plot colors here
so diagram goldens and the redesigned Learning Lab stay merge-friendly.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

ThemeName = Literal["light", "dark"]

# --- Learning Lab light ---
LL_CANVAS = "#F4F6F8"
LL_SURFACE = "#FFFFFF"
LL_INK = "#1B2430"
LL_SECONDARY = "#465568"
LL_MUTED = "#59697C"
LL_BORDER = "#D5DDE6"
LL_HAIRLINE_STRONG = "#BEC9D6"
LL_COBALT = "#285FC5"
LL_COBALT_700 = "#1D47A3"
LL_COPPER = "#E07A3F"
LL_SUCCESS = "#1A6B45"
LL_WARNING = "#E0A526"
LL_CRITICAL = "#D0312D"
LL_GRID = "#E1E7EE"

FONT_SANS_STACK: tuple[str, ...] = ("Geist", "Inter", "DejaVu Sans", "Liberation Sans", "sans-serif")
SCHEMDRAW_FONT = "DejaVu Sans"

# --- Learning Lab dark (matched contrast / hue) ---
DK_CANVAS = "#111821"
DK_SURFACE = "#1E2835"
DK_INK = "#F2F5F9"
DK_SECONDARY = "#B8C4D3"
DK_MUTED = "#A9B7C9"
DK_BORDER = "#354356"
DK_HAIRLINE_STRONG = "#485A70"
DK_COBALT = "#8BB4FF"
DK_COBALT_700 = "#C3D9FF"
DK_COPPER = "#E8935F"
DK_SUCCESS = "#75D9A4"
DK_WARNING = "#F1BD53"
DK_CRITICAL = "#FF928B"
DK_GRID = "#293646"


def _rgba_hex(hex_color: str, alpha: float) -> tuple[float, float, float, float]:
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4))
    return (r / 255, g / 255, b / 255, alpha)


@dataclass(frozen=True)
class ArcTheme:
    name: ThemeName
    canvas: str
    surface: str
    ink: str
    muted: str
    body: str
    primary: str
    primary_dark: str
    copper: str
    success: str
    warning: str
    critical: str
    accent: str
    fault: str
    post: str
    pre: str
    mech: str
    area_accel: tuple[float, float, float, float]
    area_decel: tuple[float, float, float, float]
    grid: str
    hairline: str
    hairline_strong: str
    font_family: str
    font_sans: tuple[str, ...]
    title_size: float
    label_size: float
    tick_size: float
    annotation_size: float
    dpi: int
    fig_w: float
    fig_h: float

    @property
    def bg(self) -> str:
        """Plot/card fill (surface). Legacy name used by schemdraw and patches."""
        return self.surface


LIGHT = ArcTheme(
    name="light",
    canvas=LL_CANVAS,
    surface=LL_SURFACE,
    ink=LL_INK,
    muted=LL_MUTED,
    body=LL_SECONDARY,
    primary=LL_COBALT,
    primary_dark=LL_COBALT_700,
    copper=LL_COPPER,
    success=LL_SUCCESS,
    warning=LL_WARNING,
    critical=LL_CRITICAL,
    accent=LL_COPPER,
    fault=LL_CRITICAL,
    post=LL_COBALT,
    pre=LL_COBALT_700,
    mech=LL_INK,
    area_accel=_rgba_hex(LL_CRITICAL, 0.16),
    area_decel=_rgba_hex(LL_SUCCESS, 0.18),
    grid=LL_GRID,
    hairline=LL_BORDER,
    hairline_strong=LL_HAIRLINE_STRONG,
    font_family=SCHEMDRAW_FONT,
    font_sans=FONT_SANS_STACK,
    title_size=13.0,
    label_size=11.0,
    tick_size=9.5,
    annotation_size=9.0,
    dpi=200,
    fig_w=7.5,
    fig_h=4.6,
)

DARK = ArcTheme(
    name="dark",
    canvas=DK_CANVAS,
    surface=DK_SURFACE,
    ink=DK_INK,
    muted=DK_MUTED,
    body=DK_SECONDARY,
    primary=DK_COBALT,
    primary_dark=DK_COBALT_700,
    copper=DK_COPPER,
    success=DK_SUCCESS,
    warning=DK_WARNING,
    critical=DK_CRITICAL,
    accent=DK_COPPER,
    fault=DK_CRITICAL,
    post=DK_COBALT,
    pre=DK_COBALT_700,
    mech=DK_INK,
    area_accel=_rgba_hex(DK_CRITICAL, 0.22),
    area_decel=_rgba_hex(DK_SUCCESS, 0.24),
    grid=DK_GRID,
    hairline=DK_BORDER,
    hairline_strong=DK_HAIRLINE_STRONG,
    font_family=SCHEMDRAW_FONT,
    font_sans=FONT_SANS_STACK,
    title_size=13.0,
    label_size=11.0,
    tick_size=9.5,
    annotation_size=9.0,
    dpi=200,
    fig_w=7.5,
    fig_h=4.6,
)


def get_theme(name: ThemeName = "light") -> ArcTheme:
    return DARK if name == "dark" else LIGHT
