"""Syllabus simulator: machine."""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.simulators._figure import (
    _wave,
)

KIND = "machine"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "kind": {"type": "string", "enum": ["transformer", "induction", "synchronous", "dc"]},
    "slip": {"type": "number"},
    "v": {"type": "number"},
    "ra": {"type": "number"},
    "kt": {"type": "number"},
    "t_load": {"type": "number"},
    "kva": {"type": "number"},
    "v_lv": {"type": "number"},
    "v_hv": {"type": "number"},
    "oc_v": {"type": "number"},
    "oc_i": {"type": "number"},
    "oc_p": {"type": "number"},
    "sc_v": {"type": "number"},
    "sc_i": {"type": "number"},
    "sc_p": {"type": "number"},
    "load_frac": {"type": "number"},
    "pf": {"type": "number"},
    "f_hz": {"type": "number"},
    "poles": {"type": "integer"},
    "r1": {"type": "number"},
    "x1": {"type": "number"},
    "r2": {"type": "number"},
    "x2": {"type": "number"},
    "xm": {"type": "number"},
    "i": {"type": "number"},
    "pf_type": {"type": "string", "enum": ["lag", "lead", "unity"]},
    "xs": {"type": "number"},
}


def machine_case(body: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.solvers.machines import (
        induction_torque_slip,
        synchronous_regulation,
        transformer_oc_sc,
    )

    kind = str(body.get("kind") or "transformer")
    if kind == "transformer":
        out = transformer_oc_sc(
            float(body.get("kva") or 10),
            float(body.get("v_lv") or 230),
            float(body.get("v_hv") or 2300),
            float(body.get("oc_v") or 230),
            float(body.get("oc_i") or 2),
            float(body.get("oc_p") or 200),
            float(body.get("sc_v") or 120),
            float(body.get("sc_i") or 4),
            float(body.get("sc_p") or 300),
            float(body.get("load_frac") or 1),
            float(body.get("pf") or 0.8),
        )
        loads = [i / 10 for i in range(1, 11)]
        etas = []
        for frac in loads:
            row = transformer_oc_sc(
                float(body.get("kva") or 10),
                float(body.get("v_lv") or 230),
                float(body.get("v_hv") or 2300),
                float(body.get("oc_v") or 230),
                float(body.get("oc_i") or 2),
                float(body.get("oc_p") or 200),
                float(body.get("sc_v") or 120),
                float(body.get("sc_i") or 4),
                float(body.get("sc_p") or 300),
                frac,
                float(body.get("pf") or 0.8),
            )
            etas.append(float(row["eta_percent"]))
        nums = {k: float(v) for k, v in out.items() if isinstance(v, (int, float)) and math.isfinite(float(v))}
        return {
            "ok": True,
            "tool": "machine-model",
            **nums,
            "figures": [
                _wave(
                    loads,
                    etas,
                    title="Efficiency vs load",
                    x_label="load",
                    x_unit="pu",
                    y_label="η",
                    y_unit="%",
                    markers=[{"x": float(body.get("load_frac") or 1), "label": "load"}],
                )
            ],
        }
    if kind == "induction":
        slip = float(body.get("slip") or 0.04)
        row = induction_torque_slip(
            float(body.get("v") or 400),
            float(body.get("f_hz") or 50),
            int(body.get("poles") or 4),
            float(body.get("r1") or 0.5),
            float(body.get("x1") or 1.2),
            float(body.get("r2") or 0.4),
            float(body.get("x2") or 1.2),
            float(body.get("xm") or 40),
            slip,
        )
        slips = [i / 100 for i in range(1, 100)]
        torques = []
        for s in slips:
            trow = induction_torque_slip(
                float(body.get("v") or 400),
                float(body.get("f_hz") or 50),
                int(body.get("poles") or 4),
                float(body.get("r1") or 0.5),
                float(body.get("x1") or 1.2),
                float(body.get("r2") or 0.4),
                float(body.get("x2") or 1.2),
                float(body.get("xm") or 40),
                s,
            )
            torques.append(float(trow["torque_Nm"]))
        return {
            "ok": True,
            "tool": "machine-model",
            "torque_nm": float(row["torque_Nm"]),
            "s_tmax": float(row["s_tmax"]),
            "torque_max_nm": float(row["torque_max_Nm"]),
            "torque_start_nm": float(row["torque_start_Nm"]),
            "sync_rad_s": float(row["sync_rad_s"]),
            "figures": [
                _wave(
                    slips,
                    torques,
                    title="Torque vs slip",
                    x_label="s",
                    y_label="T",
                    y_unit="N·m",
                    markers=[{"x": slip, "label": "s"}],
                )
            ],
        }
    if kind == "synchronous":
        row = synchronous_regulation(
            float(body.get("v") or 230),
            float(body.get("i") or 10),
            float(body.get("pf") or 0.8),
            str(body.get("pf_type") or "lag"),
            float(body.get("xs") or 8),
            float(body.get("ra") or 0.5),
        )
        return {
            "ok": True,
            "tool": "machine-model",
            "regulation_percent": float(row["regulation_percent"]),
            "e_mag_v": float(row["e_mag_V"]),
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": float(body.get("v") or 230), "im": 0},
                        {"name": "E", "re": float(row["e_re_V"]), "im": float(row["e_im_V"])},
                        {"name": "jXs I", "re": float(row["e_re_V"]) - float(body.get("v") or 230), "im": float(row["e_im_V"])},
                    ],
                }
            ],
        }
    if kind == "dc":
        v = float(body.get("v") or 220)
        ra = float(body.get("ra") or 0.5)
        kt = float(body.get("kt") or 1.2)
        t_load = float(body.get("t_load") or 20)
        ia = t_load / kt if kt else 0.0
        ea = v - ia * ra
        omega = ea / kt if kt else 0.0
        ts = [t_load * i / 20 for i in range(21)]
        speeds = [(v - (t / kt) * ra) / kt if kt else 0.0 for t in ts]
        return {
            "ok": True,
            "tool": "machine-model",
            "ia_a": ia,
            "omega_rad_s": omega,
            "figures": [
                _wave(
                    ts,
                    speeds,
                    title="Shunt speed vs torque",
                    x_label="T",
                    x_unit="N·m",
                    y_label="ω",
                    y_unit="rad/s",
                    markers=[{"x": t_load, "label": "T"}],
                )
            ],
        }
    raise ValueError("kind must be transformer, induction, synchronous, or dc")


run = machine_case
