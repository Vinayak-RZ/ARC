"""Photo-to-netlist stages. Confirm does not simulate."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from electrical_engineer.nodes.registry import register
from electrical_engineer.unchecked import UNCHECKED


def _problem(spec: dict[str, Any]) -> dict[str, Any]:
    p = spec.get("problem")
    if isinstance(p, dict) and p:
        return p
    run_dir = spec.get("run_dir")
    if run_dir:
        path = Path(run_dir) / "problem.json"
        if path.is_file():
            return json.loads(path.read_text(encoding="utf-8"))
    return {}


@register("detect-components")
def detect_components(_spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    return {"components": [], "confidence": 0.0, "low_confidence": True, **inputs}


@register("connect-wires")
def connect_wires(_spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    return {"wires": [], **inputs}


@register("ocr-labels")
def ocr_labels(_spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    return {"labels": [], "low_confidence": True, **inputs}


@register("draft-netlist")
def draft_netlist(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.circuit_multimodal import (
        propose_netlist_from_component,
        propose_netlist_from_image,
    )

    problem = _problem(spec)
    prop: dict[str, Any]
    if problem.get("component_id"):
        prop = propose_netlist_from_component(str(problem["component_id"]))
    elif problem.get("image_path"):
        prop = propose_netlist_from_image(Path(str(problem["image_path"])))
    elif problem.get("fixture") == "photo-stub-01":
        from electrical_engineer.vision.fixtures import load_fixture

        fix = load_fixture()
        prop = {"ok": True, "cir": fix["cir"], "low_confidence": fix.get("low_confidence"), "confidence": 0.5}
    else:
        prop = {"ok": False, "error": "no schematic input", "low_confidence": True}
    cir = str(prop.get("cir") or "* draft\n")
    graph = prop.get("graph") or {"nodes": [], "edges": []}
    run_dir = spec.get("run_dir")
    if run_dir:
        Path(run_dir, "draft.cir").write_text(cir, encoding="utf-8")
        Path(run_dir, "graph.json").write_text(json.dumps(graph), encoding="utf-8")
    return {"cir": cir, "graph": graph, "proposal": prop, **inputs}


@register("confirm-topology")
def confirm_topology(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    run_dir = spec.get("run_dir")
    confirmed = False
    if run_dir and Path(run_dir, "confirmed.json").is_file():
        confirmed = True
    return {"confirmed": confirmed, "simulate": False, **inputs}


@register("retrieve-passage")
def retrieve_passage(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    try:
        from electrical_engineer.rag.retrieve import retrieve
    except ImportError:
        return {"passages": [], "empty": True}
    problem = _problem(spec)
    filters = problem.get("filters") or spec.get("filters") or {}
    query = str(problem.get("query") or problem.get("task") or "")
    out = retrieve(filters, query=query)
    citations = [
        {
            "book_id": p.get("book_id"),
            "chapter_id": p.get("chapter_id"),
            "page": p.get("page"),
        }
        for p in out.get("passages") or []
    ]
    return {**out, "citations": citations}


@register("solve-explain")
def solve_explain(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    for v in inputs.values():
        if isinstance(v, dict) and v.get("ok") is True and v.get("unchecked") is False:
            val = v.get("value")
            tool = v.get("tool") or "verifier"
            return {
                "text": f"{tool} checked value {val}.",
                "value": val,
                "unchecked": False,
                "token": None,
                "citations": list(v.get("citations") or []),
                "paths": list(v.get("paths") or []),
            }
    problem = _problem(spec)
    passages = []
    citations = []
    for v in inputs.values():
        if isinstance(v, dict):
            passages.extend(v.get("passages") or [])
            citations.extend(v.get("citations") or [])
    value = _solve_value(problem)
    bits = [p.get("text", "")[:400] for p in passages[:3]]
    cited = " ".join(bits)
    if value is not None:
        # FR9: argument-band fallback must never mint unchecked: false.
        return {
            "text": f"value={value}\n{cited}",
            "value": value,
            "unchecked": True,
            "token": UNCHECKED,
            "law": problem.get("kind") or "numeric",
            "citations": citations,
        }
    from electrical_engineer.local_llm.client import complete

    prompt = f"Explain using only these passages:\n{cited}\n\nQuestion: {problem.get('query') or problem}"
    llm = complete(prompt)
    llm_text = None if llm.get("skipped") else llm.get("text")
    return {
        "text": llm_text or UNCHECKED,
        "unchecked": True,
        "token": UNCHECKED,
        "citations": citations,
    }


def _solve_value(problem: dict[str, Any]) -> float | None:
    kind = str(problem.get("kind") or "")
    if kind == "ohms_law" and "v" in problem and "r" in problem:
        r = float(problem["r"])
        if r == 0:
            return None
        return float(problem["v"]) / r
    if {"vin", "r1", "r2"} <= set(problem):
        r1, r2 = float(problem["r1"]), float(problem["r2"])
        if r1 + r2 == 0:
            return None
        return float(problem["vin"]) * r2 / (r1 + r2)
    if kind == "symbolic":
        from electrical_engineer.signals_studio.expr import ExprError, compile_expr

        # Arithmetic only, read by Arc's own parser.
        try:
            value = compile_expr(str(problem.get("expr") or "").replace("**", "^"), variable="")(0.0)
        except ExprError:
            return None
        return value if math.isfinite(value) else None
    return None


@register("ask-human")
def ask_human(_spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    return {"asked": True, "waiting": True}


@register("run-recipe")
def run_recipe(_spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    return {"child": inputs.get("recipe_id") or _spec.get("child"), "paths": []}
