"""The one place that reads a value a student typed: ``4k7``, ``1µF``, ``10m``, ``2.2meg``, ``0``."""

from __future__ import annotations

import math
import re
from decimal import Decimal
from typing import Any

_PLAIN = str.maketrans({"\u00b5": "u", "\u03bc": "u", "\u2126": "ohm", "\u03a9": "ohm", "\u2212": "-", "\u00a0": " "})
_SCALE = {"t": "1e12", "g": "1e9", "meg": "1e6", "k": "1e3", "": "1", "m": "1e-3", "u": "1e-6", "n": "1e-9", "p": "1e-12", "f": "1e-15"}
_UNIT = r"ohms?|Hz|hz|HZ|F|H|V|A|W|s|S|degC|deg|C"
_TYPED = re.compile(rf"([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d{{1,3}})?)\s*([mM][eE][gG]|[TtGgKkMmUuNnPpf])?({_UNIT})?")
# 4k7 and 4R7: the letter stands where the decimal point would be.
_LETTER_AS_POINT = re.compile(r"([+-]?\d+)([mM][eE][gG]|[TtGgKkRrMmUuNnPpf])(\d+)(?:ohms?|F|H)?")


class ValueText(ValueError):
    """What was typed is not a value. The message is for the student."""


def parse_value(typed: Any) -> float:
    """A typed value as a number, or ``ValueText`` saying why not."""
    if isinstance(typed, (int, float)) and not isinstance(typed, bool):
        if math.isfinite(typed):
            return float(typed)
        raise ValueText("This is not a number.")
    text = str(typed if typed is not None else "").strip().translate(_PLAIN)
    if not text:
        raise ValueText("A value is missing.")
    shown = text[:30]
    if m := _LETTER_AS_POINT.fullmatch(text):
        number, letter, unit = f"{m[1]}.{m[3]}", m[2], ""
    elif m := _TYPED.fullmatch(text):
        number, letter, unit = m[1], m[2] or "", m[3] or ""
    elif re.fullmatch(r"[+-]?\d+,\d+\s*\w*", text):
        raise ValueText(f"Write {shown.replace(',', '.')} with a point, not a comma.")
    else:
        raise ValueText(f"{shown!r} is not a value. Write for example 4.7k, 4k7, 10m, 1uF or 2.2meg.")
    if letter == "M" and not unit.lower().startswith(("ohm", "hz")):
        # SPICE reads M as a thousandth and people write it for a million, so it is never guessed.
        raise ValueText(f"{shown!r} could be a million or a thousandth. Write meg for a million, or m for a thousandth.")
    scale = "1e6" if letter == "M" else "1" if letter in {"R", "r"} else _SCALE[letter.lower()]
    value = float(Decimal(number) * Decimal(scale))
    if not math.isfinite(value):
        raise ValueText(f"{shown!r} is too large.")
    return value


def show_value(value: float, unit: str = "") -> str:
    """A number for people: ``4.7 k\u03a9``."""
    if value == 0 or not math.isfinite(value):
        return f"{value:g} {unit}".strip()
    power = max(-5, min(4, math.floor(math.log10(abs(value)) / 3 + 1e-12)))
    prefix = {4: "T", 3: "G", 2: "M", 1: "k", 0: "", -1: "m", -2: "\u00b5", -3: "n", -4: "p", -5: "f"}[power]
    return f"{value / 1000.0**power:.4g} {prefix}{unit}".strip()
