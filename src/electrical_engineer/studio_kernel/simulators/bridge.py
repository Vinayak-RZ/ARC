"""Syllabus simulator: bridge."""

from __future__ import annotations

import math
from typing import Any

KIND = "bridge"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "kind": {"type": "string", "enum": ["wheatstone", "kelvin", "maxwell", "hay", "schering"]},
    "r1": {"type": "number"},
    "r2": {"type": "number"},
    "r3": {"type": "number"},
    "l3": {"type": "number"},
    "c3": {"type": "number"},
    "r4": {"type": "number"},
    "f_hz": {"type": "number", "description": "Only the Hay bridge depends on it"},
}


_DEFAULTS = {
    "wheatstone": {"r2": 100, "r3": 100, "r4": 100},
    "kelvin": {"r2": 100, "r3": 1000, "r4": 1000},
    "maxwell": {"r2": 100, "r3": 1000, "c3": 1e-6, "r4": 1000},
    "hay": {"r2": 100, "r3": 1000, "c3": 1e-6, "r4": 100, "f_hz": 1000},
    "schering": {"r2": 1000, "r4": 100, "c3": 1e-7},
}


def bridge(body: dict[str, Any]) -> dict[str, Any]:
    """The unknown arm at balance, from ``Z1 Z4 = Z2 Z3``. Z1 is the unknown.

    Maxwell has C across R4, Hay has C in series with R4, and in Schering C is the standard capacitor Z3.
    """
    kind = str(body.get("kind", "wheatstone"))
    if kind not in _DEFAULTS:
        raise ValueError("unknown bridge")
    p = {k: float(body.get(k, default)) for k, default in _DEFAULTS[kind].items()}
    if any(not v >= 0 for v in p.values()):
        raise ValueError("a part of the bridge cannot have a value below zero")
    name, rx = "Rx", None
    if kind in {"wheatstone", "kelvin"}:
        unknown = p["r2"] * p["r3"] / p["r4"]
    elif kind == "maxwell":
        name, unknown, rx = "Lx", p["r2"] * p["r3"] * p["c3"], p["r2"] * p["r3"] / p["r4"]
    elif kind == "hay":
        wc = 2 * math.pi * p["f_hz"] * p["c3"]
        name, unknown = "Lx", p["r2"] * p["r3"] * p["c3"] / (1 + (wc * p["r4"]) ** 2)
        rx = p["r2"] * p["r3"] * p["r4"] * wc**2 / (1 + (wc * p["r4"]) ** 2)
    else:
        name, unknown = "Cx", p["c3"] * p["r4"] / p["r2"]
    return {
        "ok": True,
        "tool": "measurement-model",
        "unknown": unknown,
        "unknown_name": name,
        **({} if rx is None else {"rx_ohm": rx}),
        "figures": [
            {
                "title": f"{kind} balance",
                "diagram": "bridge",
                "unknown_name": name,
                "unknown": unknown,
                "arms": [
                    ["Z1", unknown],
                    ["Z2", p["r2"]],
                    ["Z3", p.get("r3", p.get("c3"))],
                    ["Z4", p.get("r4", float(body.get("r4", 100)))],
                ],
            }
        ],
    }


run = bridge
