"""Solve with your own numbers: the forms, a live answer, and saving it as a problem."""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from fastapi import Body, FastAPI
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from electrical_engineer.circuit.answer_label import KEY_NAMES, shown_unit
from electrical_engineer.engines.solvers import SPECS
from electrical_engineer.engines.solvers.basics import BASICS, shown_basic
from electrical_engineer.engines.solvers.forms import FORMS, all_forms, also, form, given
from electrical_engineer.engines.solvers.practice import PRACTICE, mark, question
from electrical_engineer.engines.solvers.working import formulas

BODY = Body(None)
MAX_LIST = 1024
CAPS = {"n_harmonics": 200, "n_vars": 6}


class BadInput(ValueError):
    """Something the student can fix, in words they can use."""


def _read(field: dict[str, Any], raw: Any) -> Any:
    label = field["label"]
    if field["kind"] == "str":
        if raw not in {c["id"] for c in field["choices"]}:
            raise BadInput(f"Choose one for {label}.")
        return raw
    if field["kind"] == "list":
        if not isinstance(raw, list) or not raw and field["required"]:
            raise BadInput(f"Fill in {label}.")
        if len(raw) > MAX_LIST:
            raise BadInput(f"{label}: at most {MAX_LIST} numbers.")
        return [_number(label, v) for v in raw]
    value = _number(label, raw)
    if value > CAPS.get(field["name"], math.inf):
        raise BadInput(f"{label}: at most {CAPS[field['name']]}.")
    return value


def _number(label: str, raw: Any) -> float:
    if isinstance(raw, bool) or not isinstance(raw, (int, float)) or not math.isfinite(raw):
        raise BadInput(f"{label} needs a number.")
    return raw


def read_problem(solver: Any, inputs: Any) -> dict[str, Any]:
    """Only inputs this solver has, all present, none made up."""
    if not isinstance(solver, str) or solver not in FORMS:
        raise BadInput("Pick a kind of problem first.")
    if not isinstance(inputs, dict):
        raise BadInput("Fill in the values first.")
    fields = form(solver)["fields"]
    problem: dict[str, Any] = {"solver": solver}
    for field in fields:
        name, when = field["name"], field["when"]
        if when and inputs.get(when["field"]) not in when["in"]:
            continue  # this choice does not use it
        raw = inputs.get(name)
        if raw is None or raw == "":
            if field["required"]:
                raise BadInput(f"Fill in {field['label']}.")
            continue
        problem[name] = _read(field, raw)
    if solver == "spwm_inverter" and problem.get("phases") == "1":
        problem["value_key"] = "V1_rms_V"  # one phase has no line voltage
    return problem


def _plain(solver: str, message: str) -> str:
    """The solver's own words, with input names turned into the labels on the form."""
    for field in sorted(form(solver)["fields"], key=lambda f: -len(f["name"])):
        if len(field["name"]) > 1:
            message = re.sub(rf"\\b{re.escape(field['name'])}\\b", field["label"], message, flags=re.IGNORECASE)
    return message[:1].upper() + message[1:]


def work_out(problem: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.ee_v2_runner import solve_ee_v2

    solver = problem["solver"]
    try:
        out = solve_ee_v2(problem)
    except ZeroDivisionError:
        raise BadInput("These values divide by zero. Check for a zero that should not be there.") from None
    except (ValueError, KeyError, TypeError, IndexError, OverflowError) as exc:
        raise BadInput(_plain(solver, str(exc.args[0] if exc.args else exc))) from None
    if not math.isfinite(out["value"]):
        raise BadInput("These values have no finite answer.")
    return {
        "quantity": KEY_NAMES.get(out["value_key"], "Answer"),
        "value": out["value"],
        "unit": shown_unit(out["unit"]),
        "also": also(out["result"], problem),
    }


def asked(solver: str, seed: int) -> tuple[dict[str, Any], dict[str, Any]]:
    """Practice question number ``seed``: its values and its answer."""
    if solver not in BASICS:
        problem = read_problem(solver, question(solver, seed))
        return problem, work_out(problem)
    basic, problem = BASICS[solver], question(solver, seed)
    return problem, {"quantity": basic.quantity, "value": basic.answer(**problem), "unit": basic.unit, "also": []}


def register(app: FastAPI, runs: Path, cwd: Path | None, execute: Callable[..., dict[str, Any]] | None = None) -> None:
    if execute is None:
        from electrical_engineer.runner.execute import execute

    @app.get("/api/solvers")
    def solvers() -> dict:
        # The fundamentals are only for practising, so they have no fields to fill in.
        basics = [{"id": k, "title": b.title, "subject": b.subject, "topic": b.topic, "fields": [], "practice": True, "basic": True} for k, b in BASICS.items()]
        return {"forms": [f | {"practice": f["id"] in PRACTICE} for f in all_forms()] + basics}

    @app.post("/api/solve")
    def solve(body: Any = BODY):
        """A live answer. Nothing is saved."""
        body = body if isinstance(body, dict) else {}
        try:
            return work_out(read_problem(body.get("solver"), body.get("inputs")))
        except BadInput as exc:
            return JSONResponse({"error": str(exc)}, status_code=422)

    @app.get("/api/practice/{solver}")
    def practice(solver: str, seed: int = 0):
        """Question number ``seed``. The answer is not in the reply."""
        if solver not in PRACTICE and solver not in BASICS:
            return JSONResponse({"error": "There is no practice for this yet."}, status_code=404)
        problem, out = asked(solver, seed)
        if solver in BASICS:
            about = BASICS[solver].about
            rows, tex = shown_basic(BASICS[solver], problem), [{"label": a, "tex": t} for a, t in BASICS[solver].formulas]
        else:
            about, rows, tex = "", given(solver, problem), formulas(solver, problem)
        return {"about": about, "given": rows, "quantity": out["quantity"], "unit": out["unit"], "formulas": tex}

    @app.post("/api/practice/{solver}")
    def check(solver: str, seed: int = 0, body: Any = BODY):
        """Mark an answer. The right one comes back once it is found, or when the student asks to see it."""
        if solver not in PRACTICE and solver not in BASICS:
            return JSONResponse({"error": "There is no practice for this yet."}, status_code=404)
        body = body if isinstance(body, dict) else {}
        _, out = asked(solver, seed)
        if body.get("show") is True:
            return {"right": False, "hint": "", "answer": out}
        try:
            right, hint = mark(_number("Your answer", body.get("answer")), out["value"], out["unit"], whole=solver == "routh_hurwitz")
        except BadInput as exc:
            return JSONResponse({"error": str(exc)}, status_code=422)
        return {"right": right, "hint": hint, "answer": out if right else None}

    @app.post("/api/solve/save")
    async def save(body: Any = BODY):
        """Run the full workflow, with its checks, and keep it under Problems."""
        body = body if isinstance(body, dict) else {}
        try:
            problem = read_problem(body.get("solver"), body.get("inputs"))
            work_out(problem)
        except BadInput as exc:
            return JSONResponse({"error": str(exc)}, status_code=422)
        out = await run_in_threadpool(execute, FORMS[problem["solver"]]["recipe"], cwd=cwd, run_root=runs.parent, problem=problem)
        return {"run_id": out["run_id"], "unchecked": bool(out["summary"].get("unchecked"))}


assert set(FORMS) <= set(SPECS)
