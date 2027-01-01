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
    "e": {"type": "number", "description": "synchronous: voltage made inside. Then v, i and pf are the load's rating, and the terminal voltage is worked out"},
}


def machine_case(body: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.solvers.machines import (
        induction_torque_slip,
        synchronous_regulation,
        transformer_oc_sc,
    )
    from electrical_engineer.machines_studio import others

    kind = str(body.get("kind", "transformer"))
    if kind == "transformer":
        out = transformer_oc_sc(
            float(body.get("kva", 10)),
            float(body.get("v_lv", 230)),
            float(body.get("v_hv", 2300)),
            float(body.get("oc_v", 230)),
            float(body.get("oc_i", 2)),
            float(body.get("oc_p", 200)),
            float(body.get("sc_v", 120)),
            float(body.get("sc_i", 4)),
            float(body.get("sc_p", 300)),
            float(body.get("load_frac", 1)),
            float(body.get("pf", 0.8)),
        )
        loads = [i / 20 for i in range(1, 31)]  # up to half as much again as the rating
        etas = []
        for frac in loads:
            row = transformer_oc_sc(
                float(body.get("kva", 10)),
                float(body.get("v_lv", 230)),
                float(body.get("v_hv", 2300)),
                float(body.get("oc_v", 230)),
                float(body.get("oc_i", 2)),
                float(body.get("oc_p", 200)),
                float(body.get("sc_v", 120)),
                float(body.get("sc_i", 4)),
                float(body.get("sc_p", 300)),
                frac,
                float(body.get("pf", 0.8)),
            )
            etas.append(float(row["eta_percent"]))
        nums = {k: float(v) for k, v in out.items() if isinstance(v, (int, float)) and math.isfinite(float(v))}
        return {
            "ok": True,
            "tool": "machine-model",
            **nums,
            "values": others.transformer_values(body, out),
            "figures": [
                _wave(
                    loads,
                    etas,
                    title="Efficiency vs load",
                    x_label="load",
                    x_unit="pu",
                    y_label="η",
                    y_unit="%",
                    markers=[{"x": float(body.get("load_frac", 1)), "label": "load"}],
                )
            ],
        }
    if kind == "induction":
        slip = float(body.get("slip", 0.04))
        row = induction_torque_slip(
            float(body.get("v", 400)),
            float(body.get("f_hz", 50)),
            int(body.get("poles", 4)),
            float(body.get("r1", 0.5)),
            float(body.get("x1", 1.2)),
            float(body.get("r2", 0.4)),
            float(body.get("x2", 1.2)),
            float(body.get("xm", 40)),
            slip,
        )
        slips = [i / 100 for i in range(1, 100)]
        torques = []
        for s in slips:
            trow = induction_torque_slip(
                float(body.get("v", 400)),
                float(body.get("f_hz", 50)),
                int(body.get("poles", 4)),
                float(body.get("r1", 0.5)),
                float(body.get("x1", 1.2)),
                float(body.get("r2", 0.4)),
                float(body.get("x2", 1.2)),
                float(body.get("xm", 40)),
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
        v, i = float(body.get("v", 230)), float(body.get("i", 10))
        pf, pf_type = float(body.get("pf", 0.8)), str(body.get("pf_type", "lag"))
        xs, ra = float(body.get("xs", 8)), float(body.get("ra", 0.5))
        row = synchronous_regulation(v, i, pf, pf_type, xs, ra)
        if "e" in body:
            # Everything is in proportion: the same load at another voltage is the same triangle at another size.
            e = float(body["e"])
            if e <= 0:
                raise ValueError("e must be positive")
            inside = max(row["e_mag_V"], others.RESONANCE * v)  # at resonance nothing is left of it
            v, i = v * e / inside, i * e / inside
            row = synchronous_regulation(v, i, pf, pf_type, xs, ra)
        return {
            "ok": True,
            "tool": "machine-model",
            "regulation_percent": float(row["regulation_percent"]),
            "e_mag_v": float(row["e_mag_V"]),
            "values": others.synchronous_values(v, i, pf, pf_type, xs, ra, row, given_e=body.get("e")),
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": v, "im": 0},
                        {"name": "E", "re": float(row["e_re_V"]), "im": float(row["e_im_V"])},
                        {"name": "I (Ra + jXs)", "re": float(row["e_re_V"]) - v, "im": float(row["e_im_V"])},
                    ],
                }
            ],
        }
    if kind == "dc":
        v = float(body.get("v", 220))
        ra = float(body.get("ra", 0.5))
        kt = float(body.get("kt", 1.2))
        t_load = float(body.get("t_load", 20))
        if kt <= 0:
            raise ValueError("kt must be positive")
        ia = t_load / kt
        ea = v - ia * ra
        omega = ea / kt
        ts = [t_load * i / 20 for i in range(21)]
        speeds = [(v - (t / kt) * ra) / kt for t in ts]
        return {
            "ok": True,
            "tool": "machine-model",
            "ia_a": ia,
            "omega_rad_s": omega,
            "values": others.dc_values(v, ra, kt, t_load),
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
