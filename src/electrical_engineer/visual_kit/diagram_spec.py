"""Write arc.diagram.v1 for a run: the drawing and the curves the browser shows (studio-engine)."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from electrical_engineer.engines.solvers.spec import read_num
from electrical_engineer.visual_kit import drawings as draw
from electrical_engineer.visual_kit import figures as fig
from electrical_engineer.visual_kit.diagram_study import STUDY_BUILDERS, diagram
from electrical_engineer.visual_kit.diagram_validate import VERSION, validate_diagram

_LOG = logging.getLogger(__name__)


def _general(recipe_id: str, p: dict[str, Any]) -> dict[str, Any] | None:
    """Recipes that take more than one kind of problem. An unknown kind gets no drawing, not a guess."""
    kind = str(p.get("kind") or "")
    if kind == "voltage_divider" or {"vin", "r1", "r2"} <= set(p):
        return diagram("Voltage divider", draw.divider(p))
    if kind == "series_rlc":
        return diagram("Series RLC circuit", draw.series_rlc(p), *fig.curves_for(fig.rlc_step, p))
    if recipe_id == "solve-digital-control-problem":
        known = "num" in p or "continuous_num" in p
        return diagram("Discrete-time system", draw.discrete_system(p)) if known else None
    if recipe_id == "solve-control-problem" or "tf" in p:
        return diagram("Unity feedback", draw.unity_loop(p))
    if recipe_id in {"simulate-power-fault", "symmetrical-fault-study"}:
        return diagram("Fault study", draw.network_fault(p))
    if recipe_id == "study-protection-setting":
        return diagram("Overcurrent protection", draw.overcurrent(p))
    if recipe_id == "solve-drives-problem" and str(p.get("kind") or p.get("machine") or "dc").lower() in {"dc", "dc_motor", "separately_excited"}:
        return diagram("DC motor drive", draw.dc_motor(p))
    if recipe_id == "smib-swing-study":
        return diagram("One machine and a large grid", draw.machine_to_grid(p), *fig.curves_for(fig.power_angle, p))
    if recipe_id == "ed-lambda-study":
        return diagram("Economic dispatch", *fig.curves_for(fig.dispatch, p))
    if p.get("solver") == "ccm_buck":
        return diagram("Buck converter", draw.buck(p), *fig.curves_for(fig.buck, p))
    return None


def diagram_for_run(run_dir: Path | None, recipe_id: str, problem: dict[str, Any]) -> dict[str, Any] | None:
    """The drawing of a run. A circuit changed in the studio is drawn with the values it has now."""
    if run_dir is not None and (problem.get("kind") == "series_rlc" or recipe_id == "simulate-circuit"):
        from electrical_engineer.circuit.graph import series_rlc_params_from_graph
        from electrical_engineer.circuit.run_session import load_graph

        graph = load_graph(run_dir)
        if graph.get("nodes"):
            params = series_rlc_params_from_graph(graph)
            if params is None:
                return None  # no longer a series RLC circuit
            problem = {**problem, **params, "kind": "series_rlc"}
    problem = {k: read_num(k, v) if isinstance(v, dict) and "value" in v else v for k, v in problem.items()}
    study = STUDY_BUILDERS.get(recipe_id)
    return study(problem) if study else _general(recipe_id, problem)


def write_diagram_json(run_dir: Path, diagram: dict[str, Any] | None) -> None:
    path = run_dir / "diagram.json"
    if diagram is None:
        path.unlink(missing_ok=True)
        return
    errs = validate_diagram(diagram)
    if errs:
        _LOG.warning("diagram.json invalid, skipped: %s", errs)
        return
    path.write_text(json.dumps(diagram, indent=2), encoding="utf-8")


def saved_diagram(run_dir: Path, recipe_id: str, problem: dict[str, Any]) -> dict[str, Any]:
    """The run's drawing. One saved by an older Arc, whose circuits were drawn wrong, is made again."""
    path = run_dir / "diagram.json"
    try:
        saved = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    except (OSError, ValueError):
        saved = {}
    if not saved or not isinstance(saved, dict):
        return {}
    if saved.get("version") == VERSION and problem.get("kind") != "series_rlc" and recipe_id != "simulate-circuit":
        return saved
    try:
        fresh = diagram_for_run(run_dir, recipe_id, problem)
        if fresh:  # else keep the file: a circuit changed out of shape in the studio may be changed back
            write_diagram_json(run_dir, fresh)
    except Exception as exc:  # noqa: BLE001 - a run must open even when its drawing cannot be made
        _LOG.warning("could not draw %s again: %s", run_dir.name, exc)
        return {}
    return fresh or {}
