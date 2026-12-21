"""The model. MCP tools, HTTP routes, the CLI and the tests all call these functions."""

from __future__ import annotations

import math
from typing import Any

from .schema import StudioError


def compute(r_ohm: float, c_farad: float) -> dict[str, Any]:
    """Time constant and -3 dB cutoff of a first-order RC section."""
    if r_ohm <= 0 or c_farad <= 0:
        raise StudioError("r_ohm and c_farad must be > 0")
    tau = r_ohm * c_farad
    # Say which numbers a solver checked. Here the formula is exact, so nothing is left unchecked.
    return {"tau_s": tau, "fc_hz": 1.0 / (2 * math.pi * tau), "unchecked": []}
