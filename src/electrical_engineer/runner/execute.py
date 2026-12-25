"""Run a named YAML recipe into an isolated run dir."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import electrical_engineer.nodes  # noqa: F401  register activities
from electrical_engineer.capabilities import DEFAULT_BIND, rebind_recipe
from electrical_engineer.catalog import load_recipe
from electrical_engineer.circuit.answer_label import answer_label
from electrical_engineer.circuit.title import run_title
from electrical_engineer.nodes.inputs import missing_inputs
from electrical_engineer.nodes.registry import REGISTRY
from electrical_engineer.runner.fsm import Recipe, run_fsm
from electrical_engineer.runner.runs import create_run_dir, new_run_id, node_dir, project_root
from electrical_engineer.runner.seed_visuals import seed_run_visuals
from electrical_engineer.runner.trace import TraceWriter
from electrical_engineer.unchecked import UNCHECKED

_UNCHECKED_REASONS = (
    "no-provider",
    "missing-inputs",
    "sim-exhausted",
    "unmatched",
    "empty-retrieve",
    "gate-closed",
    "labeled",
)
_REVERSE_BIND = {v: k for k, v in DEFAULT_BIND.items()}


def execute(
    recipe_id: str,
    *,
    cwd: Path | None = None,
    run_root: Path | None = None,
    problem: dict[str, Any] | None = None,
    allow_all: bool = False,
    recipe: Recipe | None = None,
) -> dict[str, Any]:
    del allow_all  # gates still apply inside nodes; EE_ALLOW_ALL is env-only
    root = project_root(cwd)
    loaded = recipe if recipe is not None else load_recipe(recipe_id, cwd)
    recipe = rebind_recipe(loaded)
    run_id = new_run_id()
    run_dir = create_run_dir(run_root or root, run_id)
    if problem:
        (run_dir / "problem.json").write_text(json.dumps(problem), encoding="utf-8")
    elif (Path.cwd() / "problem.json").is_file():
        problem = json.loads((Path.cwd() / "problem.json").read_text(encoding="utf-8"))
        (run_dir / "problem.json").write_text(json.dumps(problem), encoding="utf-8")

    tracer = TraceWriter(run_dir, run_id)
    run_span = tracer.run_start(recipe_id=recipe.id)

    def wrap(name, fn):
        def inner(spec: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
            activity = str(spec.get("activity") or "")
            node_id = str(spec.get("id") or "")
            t0 = time.perf_counter()
            parent = tracer.node_start(
                node_id=node_id,
                activity=activity,
                recipe_id=recipe.id,
                parent_span_id=run_span,
            )
            payload = {
                **spec,
                "run_dir": str(run_dir),
                "recipe_id": recipe.id,
                "problem": problem or {},
            }
            missing = missing_inputs(name, problem or {}, inputs)
            try:
                if missing and problem:
                    out = _not_solved(missing)
                else:
                    out = fn(payload, inputs)
                    if missing and out.get("ok"):  # no problem at all: a demo on example values
                        out = {**out, **_not_solved(missing)}
            except Exception:
                tracer.node_end(
                    node_id=node_id,
                    activity=activity,
                    recipe_id=recipe.id,
                    parent_span_id=parent,
                    duration_ms=(time.perf_counter() - t0) * 1000.0,
                    ok=False,
                    unchecked=True,
                )
                raise
            nd = node_dir(run_dir, spec["id"])
            (nd / "out.json").write_text(json.dumps(out, default=str), encoding="utf-8")
            tracer.node_end(
                node_id=node_id,
                activity=activity,
                recipe_id=recipe.id,
                parent_span_id=parent,
                duration_ms=(time.perf_counter() - t0) * 1000.0,
                ok=_node_ok(out),
                unchecked=bool(out.get("unchecked")) if isinstance(out, dict) else False,
            )
            return out

        return inner

    completed = run_fsm(recipe, {name: wrap(name, fn) for name, fn in REGISTRY.items()})
    summary_node = completed.get("summary") or next(reversed(completed.values()))
    caps, provs, verifier = _ids(recipe, completed)
    web_block = _web_verification(summary_node, completed)
    payload = {
        "recipe_id": recipe.id,
        "run_id": run_id,
        "title": run_title(recipe.id, problem),
        "unchecked": bool(summary_node.get("unchecked")),
        "token": summary_node.get("token"),
        "value": summary_node.get("value"),
        "paths": summary_node.get("paths") or [],
        "citations": summary_node.get("citations") or [],
        "web_verification": web_block.get("web_verification"),
        "answer_markdown": summary_node.get("answer_markdown"),
        "similar_problems": web_block.get("similar_problems"),
        "recomputed": web_block.get("recomputed"),
        "nodes": {
            k: {"unchecked": v.get("unchecked"), "ok": v.get("ok")} for k, v in completed.items()
        },
        "verifier": verifier,
        "values": {},
        "artifact_paths": list(summary_node.get("paths") or []),
    }
    if payload["unchecked"] and payload.get("token") is None:
        payload["token"] = UNCHECKED
    if web_block.get("evidence_paths"):
        payload["artifact_paths"] = [*payload["artifact_paths"], *web_block["evidence_paths"]]
    if payload["unchecked"]:
        names = [n for v in completed.values() for n in v.get("missing_inputs") or []]
        if names:
            payload["missing_inputs"] = names = list(dict.fromkeys(names))
            payload["message"] = (
                f"Not solved: the problem does not give {', '.join(names)}. "
                "Arc does not read numbers out of the text; give them as named inputs."
            )
    if not payload["unchecked"]:
        for v in completed.values():
            if isinstance(v, dict) and v.get("value") is not None:
                payload["value"] = v.get("value")
    payload["values"] = {
        "value": UNCHECKED if payload["unchecked"] else payload.get("value"),
    }
    label = None if payload["unchecked"] else answer_label(completed, payload["value"])
    if label:
        payload["quantity"], payload["unit"] = label
    reason = _unchecked_reason(recipe.id, completed, payload)
    observation = {
        "run_id": run_id,
        "capabilities": caps,
        "providers": provs,
        "nodes": payload["nodes"],
        "unchecked_reason": reason,
        "retrieve": _retrieve_seed(completed),
    }
    blob = json.dumps(payload, indent=2)
    (run_dir / "evidentiary.json").write_text(blob, encoding="utf-8")
    (run_dir / "summary.json").write_text(blob, encoding="utf-8")
    (run_dir / "observation.json").write_text(json.dumps(observation, indent=2), encoding="utf-8")
    tracer.run_end(
        recipe_id=recipe.id,
        unchecked=bool(payload["unchecked"]),
        unchecked_reason=reason,
        parent_span_id=run_span,
    )
    if not (problem and payload.get("missing_inputs")):  # its figures would show example values
        seed_run_visuals(run_dir, recipe.id, problem)
    return {"run_id": run_id, "run_dir": str(run_dir), "summary": payload, "observation": observation}


def _not_solved(missing: list[str]) -> dict[str, Any]:
    return {
        "ok": False,
        "unchecked": True,
        "token": UNCHECKED,
        "error": "missing inputs: " + ", ".join(missing),
        "missing_inputs": missing,
    }


def _node_ok(out: Any) -> bool | None:
    """Tri-state ``ok``. Nodes that never report ``ok`` are not failures."""
    if not isinstance(out, dict):
        return None
    value = out.get("ok")
    return bool(value) if value is not None else None


def _ids(recipe, completed: dict[str, Any]) -> tuple[list[str], list[str], str]:
    caps: list[str] = []
    provs: list[str] = []
    for spec in recipe.nodes.values():
        provs.append(spec.activity)
        cap = spec.extras.get("capability") or _REVERSE_BIND.get(spec.activity)
        if cap:
            caps.append(str(cap))
    for v in completed.values():
        if isinstance(v, dict) and v.get("capability"):
            caps.append(str(v["capability"]))
    caps = sorted(set(caps))
    provs = sorted(set(provs))
    if not caps or not provs:
        verifier = "none"
    else:
        verifier = f"{caps[0]} via {provs[0]}"
    return caps, provs, verifier


def _web_verification(summary_node: dict[str, Any], completed: dict[str, Any]) -> dict[str, Any]:
    web = summary_node.get("web_verification") if isinstance(summary_node, dict) else None
    similar = None
    paths: list[str] = []
    for v in completed.values():
        if not isinstance(v, dict) or v.get("tool") != "web-verify":
            continue
        web = {
            "status": v.get("web_verify_status"),
            "provider": v.get("provider"),
            "needs_review": v.get("needs_review"),
            "offline_unverified": v.get("offline_unverified"),
            "verified_values": v.get("verified_values"),
            "disagreement_banner": v.get("disagreement_banner"),
        }
        similar = v.get("similar_problems")
        paths.extend(v.get("paths") or [])
    recomputed = None
    for v in completed.values():
        if isinstance(v, dict) and v.get("tool") == "web-verify":
            recomputed = v.get("recomputed")
    return {"web_verification": web, "similar_problems": similar, "evidence_paths": paths, "recomputed": recomputed}


def _retrieve_seed(completed: dict[str, Any]) -> dict[str, Any]:
    for v in completed.values():
        if isinstance(v, dict) and ("passages" in v or "empty" in v):
            return {
                "empty": bool(v.get("empty")),
                "filters": v.get("filters") or {},
                "citations": v.get("citations") or [],
            }
    return {"empty": True, "filters": {}, "citations": []}


def _unchecked_reason(recipe_id: str, completed: dict[str, Any], payload: dict[str, Any]) -> str | None:
    if not payload.get("unchecked"):
        return None
    for v in completed.values():
        if isinstance(v, dict) and v.get("cannot_do") == "CD-NO-PROVIDER":
            return "no-provider"
    if payload.get("missing_inputs"):
        return "missing-inputs"
    for v in completed.values():
        if isinstance(v, dict) and v.get("exhausted"):
            return "sim-exhausted"
    if "unmatched" in recipe_id:
        return "unmatched"
    for v in completed.values():
        if isinstance(v, dict) and v.get("empty") is True:
            return "empty-retrieve"
    for v in completed.values():
        if isinstance(v, dict) and (
            v.get("error") in {"unconfirmed", "gate"} or v.get("confirmed") is False
        ):
            return "gate-closed"
    for v in completed.values():
        if isinstance(v, dict) and v.get("tool") == "web-verify" and v.get("needs_review"):
            return "context-mismatch"
    # Nothing blocked the run: the kernel produced prose it cannot verify and said so.
    return "labeled"
