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


def bridge(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "wheatstone")
    p = {k: float(body.get(k) or 0) for k in ("r1", "r2", "r3", "l3", "c3", "r4")}
    if kind == "wheatstone":
        r2, r3, r4 = p["r2"] or 100, p["r3"] or 100, p["r4"] or 100
        unknown = r2 * r3 / r4
        name = "Rx"
    elif kind == "kelvin":
        r2, r3, r4 = p["r2"] or 100, p["r3"] or 1000, p["r4"] or 1000
        unknown = r2 * r3 / r4
        name = "Rx"
    elif kind in {"maxwell", "hay"}:
        r2, r3, c3 = p["r2"] or 100, p["r3"] or 1000, p["c3"] or 1e-6
        unknown = r2 * r3 * c3
        name = "Lx"
    elif kind == "schering":
        c3 = p["c3"] or 1e-7
        unknown = c3 * (p["r2"] or 1000) / (p["r4"] or 100)
        name = "Cx"
    else:
        raise ValueError("unknown bridge")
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
                    ["Z2", p["r2"] or 100],
                    ["Z3", p["r3"] or p["c3"] or 100],
                    ["Z4", p["r4"] or 100],
                ],
            }
        ],
    }


run = bridge
