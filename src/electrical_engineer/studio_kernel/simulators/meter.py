"""Syllabus simulator: meter."""

from __future__ import annotations

from typing import Any

KIND = "meter"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {"kind": {"type": "string"}, "rm": {"type": "number"}, "im_fs": {"type": "number"}, "i_range": {"type": "number"}, "v_range": {"type": "number"}}


def meter(body: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.solvers.measurements import meter_range_extension

    kind = str(body.get("kind", "ammeter_shunt"))
    row = meter_range_extension(
        kind,
        float(body.get("rm", 100)),
        float(body.get("im_fs", 0.001)),
        float(body.get("i_range", 0.1)),
        float(body.get("v_range", 10)),
    )
    return {
        "ok": True,
        "status": "verified" if _coil_reads_full_scale(kind, row, body) else "unchecked",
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


def _coil_reads_full_scale(kind: str, row: dict[str, Any], body: dict[str, Any]) -> bool:
    """Ask the circuit solver, separately, for the coil current at the new range."""
    from electrical_engineer.engines.circuit_mna import mna_solve

    coil = f"Rm a b {row['rm_ohm']!r}\nVsense b 0 0"
    if kind == "ammeter_shunt":
        cir = f"I1 0 a {float(body.get('i_range', 0.1))!r}\nRs a 0 {row['r_ohm']!r}\n{coil}"
    else:
        cir = f"V1 top 0 {float(body.get('v_range', 10))!r}\nRs top a {row['r_ohm']!r}\n{coil}"
    amps = mna_solve(cir, probe="i(vsense)")["value"]
    return abs(abs(amps) - row["im_fs_A"]) < 1e-9 * row["im_fs_A"]


run = meter
