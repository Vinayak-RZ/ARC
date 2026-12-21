"""Syllabus simulator: meter."""

from __future__ import annotations

from typing import Any

KIND = "meter"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {"kind": {"type": "string"}, "rm": {"type": "number"}, "im_fs": {"type": "number"}, "i_range": {"type": "number"}, "v_range": {"type": "number"}}


def meter(body: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.solvers.measurements import meter_range_extension

    kind = str(body.get("kind") or "ammeter_shunt")
    row = meter_range_extension(
        kind,
        float(body.get("rm") or 100),
        float(body.get("im_fs") or 0.001),
        float(body.get("i_range") or 0.1),
        float(body.get("v_range") or 10),
    )
    return {
        "ok": True,
        "tool": "measurement-model",
        "r_ohm": row["r_ohm"],
        "rm_ohm": row["rm_ohm"],
        "im_fs_a": row["im_fs_A"],
        "figures": [
            {
                "title": "Meter extension",
                "diagram": "meter",
                "kind": kind,
                "rm": row["rm_ohm"],
                "r_ext": row["r_ohm"],
            }
        ],
    }


run = meter
