"""Syllabus simulator: bridge."""

from __future__ import annotations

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
}


_DEFAULTS = {
    "wheatstone": {"r2": 100, "r3": 100, "r4": 100},
    "kelvin": {"r2": 100, "r3": 1000, "r4": 1000},
    "maxwell": {"r2": 100, "r3": 1000, "c3": 1e-6},
    "hay": {"r2": 100, "r3": 1000, "c3": 1e-6},
    "schering": {"r2": 1000, "r4": 100, "c3": 1e-7},
}


def bridge(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind", "wheatstone"))
    if kind not in _DEFAULTS:
        raise ValueError("unknown bridge")
    p = {k: float(body.get(k, default)) for k, default in _DEFAULTS[kind].items()}
    if kind in {"wheatstone", "kelvin"}:
        unknown = p["r2"] * p["r3"] / p["r4"]
        name = "Rx"
    elif kind in {"maxwell", "hay"}:
        unknown = p["r2"] * p["r3"] * p["c3"]
        name = "Lx"
    else:
        unknown = p["c3"] * p["r2"] / p["r4"]
        name = "Cx"
    return {
        "ok": True,
        "tool": "measurement-model",
        "unknown": unknown,
        "unknown_name": name,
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
