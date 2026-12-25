"""Verifier seams. Missing tools fail clearly — never a fake pass."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.capabilities import CD_NO_PROVIDER
from electrical_engineer.nodes.registry import register
from electrical_engineer.runner.runs import UnsafePathError, project_path
from electrical_engineer.unchecked import UNCHECKED


def _missing(tool: str, spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    return {
        "ok": False,
        "tool": tool,
        "error": f"{tool} not available",
        "unchecked": True,
        "token": UNCHECKED,
        "cannot_do": CD_NO_PROVIDER,
        "inputs": inputs,
        "node": spec.get("id"),
    }


def _problem(spec: dict[str, Any]) -> dict[str, Any]:
    p = spec.get("problem")
    if isinstance(p, dict) and p:
        return p
    run_dir = spec.get("run_dir")
    if run_dir:
        path = Path(run_dir) / "problem.json"
        if path.is_file():
            import json

            return json.loads(path.read_text(encoding="utf-8"))
    return {}


def _problem_with_default_solver(spec: dict[str, Any]) -> dict[str, Any]:
    problem = dict(_problem(spec))
    if "solver" not in problem and "check_kind" not in problem:
        default = spec.get("default_solver")
        if default:
            problem["solver"] = default
    return problem


@register("load-netlist")
def load_netlist(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    problem = _problem(spec)
    cir = problem.get("cir") or inputs.get("draft", {}).get("cir") or "* empty\n"
    run_dir = spec.get("run_dir")
    if run_dir:
        Path(run_dir, "netlist.cir").write_text(str(cir), encoding="utf-8")
    return {"ok": True, "cir": cir}


@register("run-rlc-analytic")
def run_rlc_analytic(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.rlc_transient import solve_from_problem

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("rlc_analytic", spec, inputs)
    problem = _problem(spec)
    try:
        result = solve_from_problem(problem)
    except ValueError as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "tool": "rlc_analytic"}
    run_dir = Path(run_dir_s)
    _write_run_json(run_dir, "rlc_transient.json", result)
    return {
        "ok": True,
        "unchecked": False,
        "tool": "rlc_analytic",
        "value": result["Vc_peak_V"],
        "result": result,
        "capability": "lumped-circuit-sim",
    }


@register("run-primary-steady")
def run_primary_steady(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.agc_two_area import primary_response_from_load_step

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("primary_steady", spec, inputs)
    problem = _problem(spec)
    dpl = float(problem.get("dpl_mw") or problem.get("load_step_mw") or 50.0)
    beta1 = float(problem.get("beta1", 21.0))
    beta2 = float(problem.get("beta2", 21.0))
    f0 = float(problem.get("f0_hz", 50.0))
    s_base = float(problem.get("s_base_mva", 1000.0))
    steady = primary_response_from_load_step(dpl, beta1=beta1, beta2=beta2, f0_hz=f0, s_base_mva=s_base)
    run_dir = Path(run_dir_s)
    _write_run_json(run_dir, "primary_steady.json", steady)
    return {
        "ok": True,
        "unchecked": False,
        "value": steady["df_hz"],
        "engine": "agc_two_area",
        "steady": steady,
        "capability": "agc-two-area",
    }


@register("run-circuit-derive")
def run_circuit_derive(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.circuit_derive import derive

    problem = dict(_problem(spec))
    for v in inputs.values():
        if isinstance(v, dict) and v.get("cir"):
            problem.setdefault("cir", v["cir"])
    kind = str(problem.get("kind") or "").lower()
    if kind == "series_rlc":
        # UI example netlist is a static DC deck; peak must come from analytic step response.
        problem.pop("cir", None)
        problem["allow_template_fallback"] = True
    elif problem.get("kind") and not problem.get("cir") and not problem.get("netlist_path"):
        problem["allow_template_fallback"] = True
    try:
        out = derive(problem)
    except ValueError as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "capability": "algebraic-check"}
    run_dir_s = spec.get("run_dir")
    if run_dir_s:
        _write_run_json(Path(run_dir_s), "circuit_derive.json", out)
        net = Path(run_dir_s) / "netlist.cir"
        net.write_text(str(out.get("cir") or ""), encoding="utf-8")
        if kind == "series_rlc":
            from electrical_engineer.engines.rlc_transient import given, series_rlc_step

            rlc = series_rlc_step(
                given(problem, "r_ohm", "r", default=10),
                given(problem, "l_h", "l", default=0.01),
                given(problem, "c_f", "c", default=100e-6),
                given(problem, "v_step", "vin", default=10),
            )
            _write_run_json(Path(run_dir_s), "rlc_transient.json", rlc)
    return {
        "ok": True,
        "unchecked": False,
        "value": out.get("value"),
        "unit": out.get("unit"),
        "cir": out.get("cir"),
        "capability": "algebraic-check",
        "tool": "circuit_derive",
        "derived": out,
    }


@register("verify-circuit-spice")
def verify_circuit_spice(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.circuit_verify import verify_after_derive

    problem = dict(_problem(spec))
    given_answer: dict[str, Any] | None = None
    for v in inputs.values():
        if isinstance(v, dict) and isinstance(v.get("derived"), dict) and v["derived"].get("value") is not None:
            given_answer = v["derived"]
            # an expected value in the problem stays what the answer is compared with
            problem.update({k: x for k, x in given_answer.items() if k != "value"})
        if isinstance(v, dict) and v.get("value") is not None and "kind" not in problem:
            problem.update({k: v[k] for k in ("kind", "vin", "r1", "r2", "resistors") if k in v})
    run_dir_s = spec.get("run_dir")
    run_dir = Path(run_dir_s) if run_dir_s else None
    out = verify_after_derive(problem, run_dir=run_dir, rel_tol=float(problem.get("rel_tol", 1e-3)), derived=given_answer)
    if run_dir and out.get("spice"):
        _write_run_json(run_dir, "circuit_verify.json", out)
    if out.get("mismatch"):
        out["label_message"] = "derive vs simulation mismatch"
        out["spice_mismatch"] = True
    if out.get("ok") and not out.get("unchecked"):
        out["unchecked"] = False
    return {**out, "capability": "lumped-circuit-sim", "tool": "circuit_verify"}


@register("seed-control-lab")
def seed_control_lab(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.collab.control_derive import derive_control_metrics
    from electrical_engineer.collab.workflow import finish_control_lab

    problem = dict(_problem(spec))
    derived_value: float | None = None
    derived_t: float | None = None
    hand = derive_control_metrics(problem)
    if hand:
        derived_value = float(hand["y_ss"])
        derived_t = float(hand["t_settle_s"])
    golden = str(problem.get("golden") or "")
    ctrl_ok = any(
        isinstance(v, dict) and v.get("tool") == "python-control" and v.get("ok") for v in inputs.values()
    )
    for v in inputs.values():
        if not isinstance(v, dict):
            continue
        if isinstance(v.get("derived"), dict) and hand is None:
            d = v["derived"]
            if d.get("y_ss") is not None:
                try:
                    derived_value = float(d["y_ss"])
                except (TypeError, ValueError):
                    pass
            if d.get("t_settle_s") is not None:
                try:
                    derived_t = float(d["t_settle_s"])
                except (TypeError, ValueError):
                    pass
        if not golden and v.get("golden"):
            golden = str(v["golden"])
    if derived_t is not None:
        problem["t_settle_s"] = derived_t
    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return {"ok": False, "unchecked": True, "error": "missing run_dir"}
    run_dir = Path(run_dir_s)
    if golden:
        problem["golden"] = golden
    if not ctrl_ok:
        from electrical_engineer.engines.control_runner import control_available

        if not control_available():
            return {
                "ok": False,
                "unchecked": True,
                "error": "python-control missing",
                "tool": "control_lab",
                "capability": "lumped-control-sim",
            }
    out = finish_control_lab(
        run_dir,
        problem,
        golden=golden or None,
        derived_value=derived_value,
    )
    ok = "error" not in out and not out.get("mismatch")
    return {
        **out,
        "ok": ok,
        "unchecked": not ok,
        # Without a plant from the problem the lab shows a stock example, whose number answers nothing asked.
        "value": derived_value if derived_value is not None else (out.get("simulated") if golden else None),
        "capability": "lumped-control-sim",
        "tool": "control_lab",
    }


@register("seed-circuit-lab")
def seed_circuit_lab(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.collab.workflow import finish_circuit_lab

    problem = dict(_problem(spec))
    run_dir_s = spec.get("run_dir")
    run_dir = Path(run_dir_s) if run_dir_s else None
    if run_dir and not problem.get("cir"):
        net = run_dir / "netlist.cir"
        if net.is_file() and net.read_text(encoding="utf-8").strip():
            problem["cir"] = net.read_text(encoding="utf-8")
    derived: dict[str, Any] | None = None
    if run_dir:
        derive_file = run_dir / "circuit_derive.json"
        if derive_file.is_file():
            try:
                import json

                derived = json.loads(derive_file.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                derived = None
    for v in inputs.values():
        if isinstance(v, dict) and v.get("derived"):
            derived = v["derived"] if isinstance(v["derived"], dict) else v
            break
        if isinstance(v, dict) and v.get("tool") == "circuit_derive":
            derived = v
    if derived:
        problem = {
            **problem,
            **{
                k: derived[k]
                for k in ("value", "cir", "probe", "analysis", "unit", "t_s", "t_stop", "derive_metric")
                if k in derived
            },
        }
    if not run_dir_s:
        return {"ok": False, "unchecked": True, "error": "missing run_dir"}
    out = finish_circuit_lab(run_dir, problem, derived=derived)
    if out.get("mismatch"):
        out["disagreement_banner"] = out.get("disagreement_banner") or "derive vs lab simulation mismatch"
    sim_skipped = bool(out.get("sim_skipped"))
    needs_review = bool(out.get("needs_review"))
    mismatch = bool(out.get("mismatch"))
    ok = (
        "error" not in out
        and out.get("derived") is not None
        and not mismatch
        and not needs_review
        and not sim_skipped
    )
    return {
        **out,
        "ok": ok,
        "unchecked": not ok,
        "value": out.get("derived"),
        "capability": "lumped-circuit-sim",
        "tool": "circuit_lab",
    }


@register("run-spice")
def run_spice(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.spice_runner import run_spice_netlist, spice_available

    if spec.get("require_confirmed"):
        run_dir = spec.get("run_dir")
        flag = Path(run_dir, "confirmed.json") if run_dir else None
        if flag is None or not flag.is_file():
            return {
                "ok": False,
                "error": "unconfirmed",
                "unchecked": True,
                "token": UNCHECKED,
                "spice": False,
            }
    repair_max = int(spec.get("repair_max", 0))
    problem = _problem(spec)
    run_dir_s = spec.get("run_dir")
    run_dir = Path(run_dir_s) if run_dir_s else None
    cir = problem.get("cir") or inputs.get("draft", {}).get("cir")
    if not cir and run_dir:
        net = run_dir / "netlist.cir"
        if net.is_file():
            cir = net.read_text(encoding="utf-8")
    if not cir:
        load_out = inputs.get("load") if isinstance(inputs.get("load"), dict) else {}
        cir = load_out.get("cir") or "* empty\n"
    last: dict[str, Any] | None = None
    for _ in range(repair_max + 1):
        if not spice_available():
            kind = str(problem.get("kind") or problem.get("circuit") or "").lower()
            if kind in {"series_rlc", "rlc"} or {"r_ohm", "l_h", "c_f"} <= set(problem.keys()):
                from electrical_engineer.engines.rlc_transient import solve_from_problem

                try:
                    result = solve_from_problem(problem)
                except ValueError as exc:
                    last = {"ok": False, "error": str(exc), "unchecked": True, "tool": "rlc_analytic"}
                else:
                    if run_dir is None:
                        last = _missing("rlc_analytic", spec, inputs)
                    else:
                        _write_run_json(run_dir, "rlc_transient.json", result)
                        last = {
                            "ok": True,
                            "unchecked": False,
                            "tool": "rlc_analytic",
                            "value": result["Vc_peak_V"],
                            "result": result,
                            "capability": "lumped-circuit-sim",
                        }
                        break
            else:
                last = _missing("ngspice/PySpice", spec, inputs)
                last["hint"] = (
                    "ngspice/PySpice not installed; for RLC use run-rlc-analytic "
                    "or problem keys r_ohm, l_h, c_f, v_step"
                )
                last["analytic_recipe"] = "run-rlc-analytic"
            continue
        if run_dir is None:
            last = _missing("ngspice/PySpice", spec, inputs)
            break
        last = run_spice_netlist(str(cir), run_dir, problem)
        if last.get("ok"):
            break
    assert last is not None
    last["repairs"] = repair_max
    last["exhausted"] = last.get("ok") is False
    return last


@register("run-python-control")
def run_python_control(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.control_runner import control_available, run_control_plots

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("python-control", spec, inputs)
    problem = dict(_problem(spec))
    for v in inputs.values():
        if isinstance(v, dict) and v.get("num") is not None and v.get("den") is not None:
            problem["num"] = v["num"]
            problem["den"] = v["den"]
            break
    if not control_available():
        out = _missing("python-control", spec, inputs)
        return out
    return run_control_plots(Path(run_dir_s), problem)


@register("run-matlab-if-present")
def run_matlab_if_present(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.matlab_mcp import (
        MatlabMcpError,
        MatlabMissing,
        evaluate_code,
        result_text,
        run_file,
    )

    problem = _problem(spec)
    run_dir = spec.get("run_dir")
    project = str(run_dir or Path.cwd())
    code = problem.get("matlab") or problem.get("code") or inputs.get("code")
    script = problem.get("script_path") or inputs.get("script_path")
    try:
        if code:
            raw = evaluate_code(str(code), project)
        elif script:
            raw = run_file(str(project_path(str(script))))
        else:
            return _missing("matlab", spec, inputs)
    except UnsafePathError as exc:
        return {**_missing("matlab", spec, inputs), "error": str(exc)}
    except (MatlabMissing, MatlabMcpError):
        return _missing("matlab", spec, inputs)
    if raw.get("isError"):
        miss = _missing("matlab", spec, inputs)
        miss["output"] = result_text(raw)
        return miss
    text = result_text(raw)
    return {
        "ok": True,
        "tool": "matlab-mcp",
        "unchecked": False,
        "output": text,
        "node": spec.get("id"),
    }


@register("run-simulink-if-present")
def run_simulink_if_present(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.matlab_mcp import (
        MatlabMcpError,
        MatlabMissing,
        call_tool,
        result_text,
        simulink_extension,
    )

    def _plant_missing() -> dict[str, Any]:
        miss = _missing("simulink", spec, inputs)
        miss["cannot_do"] = "CD-SIMULINK-PLANT"
        return miss

    if not simulink_extension():
        return _plant_missing()
    problem = _problem(spec)
    model = problem.get("model_path") or inputs.get("model_path")
    if not model:
        return _plant_missing()
    run_dir = spec.get("run_dir")
    try:
        raw = call_tool(
            "model_read",
            {"model_path": str(project_path(str(model)))},
            run_dir=str(run_dir) if run_dir else None,
        )
    except UnsafePathError as exc:
        return {**_plant_missing(), "error": str(exc)}
    except (MatlabMissing, MatlabMcpError):
        return _plant_missing()
    if raw.get("isError"):
        miss = _plant_missing()
        miss["output"] = result_text(raw)
        return miss
    return {
        "ok": True,
        "tool": "simulink-mcp",
        "unchecked": False,
        "output": result_text(raw),
        "node": spec.get("id"),
        "cannot_do": None,
    }


def _write_run_json(run_dir: Path, name: str, data: dict[str, Any]) -> None:
    import json

    (run_dir / name).write_text(json.dumps(data, indent=2), encoding="utf-8")


@register("run-smib-swing")
def run_smib_swing(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.smib_swing import (
        SmibCase,
        eec301_reference,
        time_to_angle_during_fault,
    )

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("smib_swing", spec, inputs)
    problem = _problem(spec)
    try:
        case = SmibCase(**{k: float(problem[k]) for k in problem if k in SmibCase.__dataclass_fields__})
        ref = eec301_reference(case)
    except (ValueError, TypeError) as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "tool": "smib_swing"}
    tcr = time_to_angle_during_fault(case, ref["delta_cr_rad"], h_s=1e-4)
    payload = {**ref, "tcr_s": tcr, "engine": "smib_swing"}
    run_dir = Path(run_dir_s)
    _write_run_json(run_dir, "psa_smib.json", payload)
    return {
        "ok": True,
        "unchecked": False,
        "value": ref["delta_cr_deg"],
        "engine": "smib_swing",
        "psa": payload,
        "capability": "smib-swing",
    }


_AGC_CASE_KEYS = {"tie_sync_gain", "f0_hz", "base_mva"}
_AGC_KEYS = _AGC_CASE_KEYS | {"K", "area1", "area2", "dpl1_pu", "dpl2_pu", "dpl_mw", "expected", "tol"}


def _agc_inputs(problem: dict[str, Any]) -> tuple[Any, dict[str, float]]:
    """AGC case and load steps from the problem; the EEC-301 sheet fills in only when no area is given."""
    from dataclasses import replace

    from electrical_engineer.benchmark_v01.engine_cases import agc_case_from_givens
    from electrical_engineer.engines.agc_two_area import TwoAreaAgcCase

    unused = sorted(k for k, v in problem.items() if k not in _AGC_KEYS and not isinstance(v, (str, bool)))
    if unused:
        raise ValueError(f"AGC study does not use {', '.join(unused)}; give area1/area2 with tg, tt, m, d, r, b")
    if "area1" in problem or "area2" in problem:
        try:
            case = agc_case_from_givens(problem)
        except KeyError as exc:
            raise ValueError(f"two-area case is missing {exc.args[0]}") from exc
    else:
        given = {k: float(problem[k]) for k in _AGC_CASE_KEYS & set(problem)}
        case = replace(TwoAreaAgcCase.eec301_default().with_k(0.3), **given)
    if "K" in problem:
        case = case.with_k(float(problem["K"]))
    if case.area1.k <= 0 and case.area2.k <= 0:
        raise ValueError("AGC gain K must be positive")
    if "dpl_mw" in problem:
        steps = {"dpl1_pu": float(problem["dpl_mw"]) / case.base_mva}
    else:
        steps = {k: float(problem[k]) for k in ("dpl1_pu", "dpl2_pu") if k in problem}
        if steps:
            steps.setdefault("dpl1_pu", 0.0)
    return case, steps


@register("run-agc-two-area")
def run_agc_two_area(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.agc_two_area import simulate_two_area

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("agc_two_area", spec, inputs)
    problem = _problem(spec)
    try:
        case, steps = _agc_inputs(problem)
    except (ValueError, TypeError, ZeroDivisionError) as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "tool": "agc_two_area"}
    primary = simulate_two_area(case, run="primary", t_end_s=30.0, **steps)
    agc = simulate_two_area(case, run="agc", t_end_s=60.0, **steps)
    payload = {
        "engine": "agc_two_area",
        "primary_steady": primary["steady"],
        "agc_steady": agc["steady"],
        "diverged": agc.get("diverged"),
    }
    run_dir = Path(run_dir_s)
    _write_run_json(run_dir, "psa_agc.json", payload)
    if not agc["settled"]:
        why = "diverged" if agc["diverged"] else "did not settle in 60 s"
        return {
            "ok": False,
            "error": f"AGC response {why}; there is no steady state to report",
            "unchecked": True,
            "tool": "agc_two_area",
            "psa": payload,
        }
    return {
        "ok": True,
        "unchecked": False,
        "value": agc["steady"]["df1_hz"],
        "engine": "agc_two_area",
        "psa": payload,
        "capability": "agc-two-area",
    }


def _ed_case_from_problem(problem: dict[str, Any]) -> tuple[Any, float]:
    """Units and demand; the EEC-301 sheet fills in only when the problem gives no unit data."""
    from electrical_engineer.engines.ed_lambda import EdCase

    pd = problem.get("PD", problem.get("pd_mw"))
    units = problem.get("units")
    if units in (None, "eec301") and not {"b", "c", "pmin", "pmax"} & set(problem):
        return EdCase.eec301_default(), float(500.0 if pd is None else pd)
    if pd is None:
        raise ValueError("demand PD (MW) is required")
    if isinstance(units, list):
        rows = [[u.get("a", 0.0), u["b"], u["c"], u["pmin"], u["pmax"]] for u in units]
    else:
        b = problem["b"]
        rows = zip(problem.get("a", [0.0] * len(b)), b, problem["c"], problem["pmin"], problem["pmax"], strict=True)
    cols = [[float(x) for x in col] for col in zip(*rows, strict=True)]
    if not cols:
        raise ValueError("at least one unit required")
    return EdCase.from_coeff_lists(*cols), float(pd)


@register("run-ed-lambda")
def run_ed_lambda(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.ed_lambda import solve_lambda_ed

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("ed_lambda", spec, inputs)
    problem = _problem(spec)
    try:
        case, pd = _ed_case_from_problem(problem)
        result = solve_lambda_ed(case, pd)
    except KeyError as exc:
        return {"ok": False, "error": f"unit data is missing {exc.args[0]}", "unchecked": True, "tool": "ed_lambda"}
    except (ValueError, TypeError) as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "tool": "ed_lambda"}
    payload = {"engine": "ed_lambda", "PD": pd, **result}
    run_dir = Path(run_dir_s)
    _write_run_json(run_dir, "psa_ed.json", payload)
    return {
        "ok": True,
        "unchecked": False,
        "value": result["lam"],
        "engine": "ed_lambda",
        "psa": payload,
        "capability": "economic-dispatch-lambda",
    }


@register("run-ee-v2-solver")
def run_ee_v2_solver(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.ee_v2_runner import SOLVER_IDS, solve_ee_v2, solver_id

    run_dir_s = spec.get("run_dir")
    problem = _problem_with_default_solver(spec)
    sid = solver_id(problem)
    if not sid or sid not in SOLVER_IDS:
        return {
            "ok": True,
            "skipped": True,
            "unchecked": True,
            "tool": "ee_v2",
            "reason": "no solver in problem.json",
        }
    try:
        out = solve_ee_v2(problem)
    except (ValueError, TypeError, KeyError, ZeroDivisionError) as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "tool": "ee_v2"}
    if run_dir_s:
        payload = {**out, "result": out["result"]}
        _write_run_json(Path(run_dir_s), "ee_v2_result.json", _json_safe(payload))
    return {
        "ok": True,
        "unchecked": False,
        "tool": "ee_v2",
        "solver": out["solver"],
        "value": out["value"],
        "unit": out.get("unit"),
        "value_key": out.get("value_key"),
        "result": out["result"],
        "capability": "algebraic-check",
    }


def _json_safe(data: Any) -> Any:
    if isinstance(data, dict):
        return {k: _json_safe(v) for k, v in data.items()}
    if isinstance(data, list):
        return [_json_safe(v) for v in data]
    if isinstance(data, complex):
        return {"re": float(data.real), "im": float(data.imag)}
    if isinstance(data, (int, float, str, bool)) or data is None:
        return data
    return str(data)


@register("run-symmetrical-fault-base")
def run_symmetrical_fault_base(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.pu_base import aggregate_fault_impedance

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("symmetrical-fault-base", spec, inputs)
    problem = _problem(spec)
    try:
        agg = aggregate_fault_impedance(
            problem.get("elements", []),
            s_system_mva=float(problem.get("s_system_mva", 100)),
            v_system_kv=float(problem.get("v_system_kv", 13.8)),
        )
    except (ValueError, TypeError, KeyError) as exc:
        return {"ok": False, "error": str(exc), "unchecked": True, "tool": "pu_base"}
    run_dir = Path(run_dir_s)
    json_safe = {k: v for k, v in agg.items() if k not in ("z1_pu", "z2_pu", "z0_pu")}
    _write_run_json(run_dir, "sym_fault_impedance.json", json_safe)
    return {
        "ok": True,
        "unchecked": False,
        "tool": "pu_base",
        "value": float(agg["z1_pu_mag"]),
        "result": agg,
        "capability": "power-network-study",
    }


@register("run-load-flow")
def run_load_flow(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.power_runner import pandapower_available, run_power_study

    run_dir_s = spec.get("run_dir")
    if not run_dir_s:
        return _missing("pandapower", spec, inputs)
    problem = _problem(spec)
    if not pandapower_available():
        problem = {**problem, "sequence": True}
    return run_power_study(Path(run_dir_s), problem)


@register("check-numeric")
def check_numeric(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    problem = _problem_with_default_solver(spec)
    computed = _hand_value(problem)
    tol = float(problem.get("tol", 1e-6))
    expected = problem.get("expected")
    child_value: float | None = None
    for v in inputs.values():
        if not isinstance(v, dict) or v.get("value") is None:
            continue
        if v.get("skipped"):
            continue
        child_value = float(v["value"])
        if expected is not None and computed is not None:
            ok_exp = abs(computed - float(expected)) <= tol
            ok_child = abs(child_value - computed) <= tol
            if ok_exp and ok_child:
                return {
                    "ok": True,
                    "value": child_value,
                    "unchecked": False,
                    "capability": "algebraic-check",
                    "recomputed": computed,
                }
            return {
                "ok": False,
                "unchecked": True,
                "token": UNCHECKED,
                "actual": child_value,
                "expected": expected,
                "recomputed": computed,
            }
        if v.get("ok") is True or v.get("unchecked") is False:
            return {
                "ok": True,
                "value": child_value,
                "unchecked": False,
                "capability": "algebraic-check",
            }
    actual = child_value if child_value is not None else computed
    if expected is None:
        expected = computed
    if expected is None or actual is None:
        return {"ok": False, "unchecked": True, "token": UNCHECKED, "reason": "no expected value"}
    ok = abs(float(actual) - float(expected)) <= tol
    if ok:
        return {"ok": True, "value": actual, "unchecked": False, "capability": "algebraic-check"}
    return {
        "ok": False,
        "unchecked": True,
        "token": UNCHECKED,
        "actual": actual,
        "expected": expected,
    }


def _recompute_scalar(problem: dict[str, Any]) -> float | None:
    from electrical_engineer.engines.ee_v2_runner import recompute_scalar

    rec = recompute_scalar(problem)
    if rec is not None:
        return rec
    if str(problem.get("check_kind") or "") == "sym_fault_z1":
        from electrical_engineer.engines.pu_base import aggregate_fault_impedance

        agg = aggregate_fault_impedance(
            problem["elements"],
            s_system_mva=float(problem.get("s_system_mva", 100)),
            v_system_kv=float(problem.get("v_system_kv", 13.8)),
        )
        return float(agg["z1_pu_mag"])
    return None


def _hand_value(problem: dict[str, Any]) -> float | None:
    rec = _recompute_scalar(problem)
    if rec is not None:
        return rec
    kind = str(problem.get("kind") or "")
    if kind == "ohms_law" and "v" in problem and "r" in problem:
        r = float(problem["r"])
        if r == 0:
            return None
        return float(problem["v"]) / r
    return _divider_value(problem)


def _divider_value(problem: dict[str, Any]) -> float | None:
    keys = {"vin", "r1", "r2"}
    if not keys <= set(problem) and str(problem.get("kind") or "") != "voltage_divider":
        return None
    if not {"vin", "r1", "r2"} <= set(problem):
        return None
    r1, r2 = float(problem["r1"]), float(problem["r2"])
    if r1 + r2 == 0:
        return None
    return float(problem["vin"]) * r2 / (r1 + r2)
