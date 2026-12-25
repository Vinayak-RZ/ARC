"""Seed graph.json, control_diagram.json and diagram.json (drawing and curves) for the localhost UI."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

_LOG = logging.getLogger(__name__)

from electrical_engineer.circuit.graph import default_graph_for, write_graph
from electrical_engineer.control.diagram import control_diagram_for_recipe, write_control_diagram
from electrical_engineer.visual_kit.diagram_spec import diagram_for_run, write_diagram_json


def seed_run_visuals(run_dir: Path, recipe_id: str, problem: dict[str, Any] | None) -> None:
    problem = problem or {}
    if not (run_dir / "graph.json").is_file():
        graph = default_graph_for(problem)
        if graph is None and recipe_id == "simulate-circuit":
            graph = default_graph_for({"kind": "series_rlc", **problem})
        if graph is not None:
            write_graph(run_dir, graph)
    diagram = control_diagram_for_recipe(recipe_id, problem)
    cd_path = run_dir / "control_diagram.json"
    if diagram is not None:
        write_control_diagram(run_dir, diagram)
    elif cd_path.is_file():
        cd_path.unlink()
    try:
        write_diagram_json(run_dir, diagram_for_run(run_dir, recipe_id, problem))
    except Exception as exc:  # noqa: BLE001
        _LOG.warning("diagram.json seed skipped for %s: %s", recipe_id, exc)
