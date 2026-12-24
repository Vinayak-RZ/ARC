"""The studio's saved state and how it is checked. Raise ``StudioError`` with a message a student can act on."""

from __future__ import annotations

from typing import Any


class StudioError(ValueError):
    """A value the studio can't take."""


def empty_diagram(title: str = "Untitled") -> dict[str, Any]:
    return {"title": title, "r_ohm": 1000.0, "c_farad": 1e-6}


def parse_diagram(raw: Any) -> dict[str, Any]:
    """Return a clean copy of a diagram, or raise StudioError."""
    if not isinstance(raw, dict):
        raise StudioError("diagram must be an object")
    out = empty_diagram(str(raw.get("title") or "Untitled"))
    for key in ("r_ohm", "c_farad"):
        if key in raw:
            try:
                out[key] = float(raw[key])
            except (TypeError, ValueError):
                raise StudioError(f"{key} must be a number") from None
            if out[key] <= 0:
                raise StudioError(f"{key} must be > 0")
    return out
