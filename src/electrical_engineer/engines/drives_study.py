"""UG intro electric drives — OSS steady-state torque/speed (no Simulink plant)."""

from __future__ import annotations

import json
from math import pi
from pathlib import Path
from typing import Any

from electrical_engineer.engines.induction_motor import given, solve_induction_motor


def _dc_drive(problem: dict[str, Any]) -> dict[str, float]:
    ra = given(problem, "ra_ohm", "armature_r")
    k = given(problem, "k_torque", "ke")
    v = given(problem, "v_dc", "voltage")
    t_load = given(problem, "t_load_nm", "load_torque")
    if k <= 0:
        raise ValueError("k_torque must be positive")
    ia = t_load / k
    omega = (v - ra * ia) / k
    return {
        "ia_a": ia,
        "omega_rad_s": omega,
        "rpm": omega * 60.0 / (2.0 * pi),
        "t_elect_nm": t_load,
    }


def _im_slip_torque(problem: dict[str, Any]) -> dict[str, float]:
    f_hz = given(problem, "f_hz")
    poles = int(given(problem, "poles"))
    t_rated = given(problem, "t_rated_nm")
    slip_rated = given(problem, "slip_rated")
    t_load = given(problem, "t_load_nm")
    if poles <= 0 or t_rated <= 0 or slip_rated <= 0:
        raise ValueError("poles, t_rated_nm and slip_rated must be positive")
    n_sync = 120.0 * f_hz / poles
    slip = t_load * slip_rated / t_rated
    rpm = n_sync * (1.0 - slip)
    return {
        "n_sync_rpm": n_sync,
        "slip": slip,
        "rpm": rpm,
        "t_load_nm": t_load,
    }


def run_drives_study(run_dir: Path, problem: dict[str, Any]) -> dict[str, Any]:
    run_dir.mkdir(parents=True, exist_ok=True)
    kind = str(problem.get("kind") or problem.get("machine") or "dc").lower()
    try:
        if kind in {"dc", "dc_motor", "separately_excited"}:
            result = _dc_drive(problem)
        elif kind in {"im", "induction", "im_slip"}:
            result = _im_slip_torque(problem)
        elif kind in {"im_ec", "im_exact", "induction_ec"}:
            raw = solve_induction_motor(problem)
            result = {
                "rpm": raw["rotor_speed_rpm"],
                "n_sync_rpm": raw["n_sync_rpm"],
                "ia_a": raw["stator_current_A"],
                "t_elect_nm": raw["developed_torque_Nm"],
                "slip": raw["slip"],
                "slip_at_max_torque": raw["slip_at_max_torque"],
                **raw,
            }
        else:
            return {"ok": False, "error": f"unsupported drive kind {kind}", "unchecked": True}
    except (ValueError, KeyError) as exc:
        return {"ok": False, "error": str(exc), "unchecked": True}
    path = run_dir / "drives_result.json"
    path.write_text(json.dumps(result, indent=2), encoding="utf-8")
    rpm = float(result.get("rpm") or result.get("rotor_speed_rpm", 0.0))
    svg = run_dir / "artifact.svg"
    svg.write_text(
        (
            "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='120'>"
            f"<text x='8' y='24' font-size='14'>{kind.upper()} drive</text>"
            f"<text x='8' y='56' font-size='13'>Speed {rpm:.2f} rpm</text>"
            "</svg>"
        ),
        encoding="utf-8",
    )
    val = result.get("developed_torque_Nm", rpm)
    return {
        "ok": True,
        "tool": "drives-study",
        "unchecked": False,
        "value": float(val),
        "result": result,
        "paths": [str(path), str(svg)],
    }
