"""Syllabus simulator: digital."""

from __future__ import annotations

from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _wave,
)

KIND = "digital"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "gates": {"description": "gate names, as a list or a comma-separated string such as \"AND,NOT\""},
    "delay_ns": {"type": "number"},
}


def digital_timing(body: dict[str, Any]) -> dict[str, Any]:
    raw = body.get("gates") or ["AND", "NOT"]
    if isinstance(raw, str):
        gates = [part.strip() for part in raw.split(",") if part.strip()]
    elif not isinstance(raw, (list, tuple)):
        raise ValueError("gates must be a list or a comma-separated string")  # noqa: TRY004
    else:
        gates = [str(g) for g in raw]
    delay = float(body.get("delay_ns") or 2)
    n = 240
    total = delay * max(len(gates), 1) * 2
    xs = [total * i / (n - 1) for i in range(n)]
    pulse = [1.0 if delay <= t <= delay * 2 else 0.0 for t in xs]
    out = [1.0 if delay * (len(gates) + 1) <= t <= delay * (len(gates) + 2) else 0.0 for t in xs]
    return {
        "ok": True,
        "tool": "digital-studio",
        "gate_count": len(gates),
        "delay_ns": delay,
        "path_ns": delay * len(gates),
        "figures": [
            _wave(
                xs,
                None,
                title="Gate chain",
                x_label="t",
                x_unit="ns",
                y_label="logic",
                series=[
                    {"id": "in", "label": "in", "style": "secondary", "y": pulse},
                    {"id": "out", "label": "out", "style": "primary", "y": out},
                ],
            )
        ],
    }


run = digital_timing
