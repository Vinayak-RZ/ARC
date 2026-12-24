"""Run a confirmed PDF selection and record it in the PDF's sidecar."""

from __future__ import annotations

import base64
import binascii
import hashlib
import math
import secrets
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from electrical_engineer.workspaces import store
from electrical_engineer.workspaces.store import ARC_DIR, WorkspaceError
from electrical_engineer.workspaces.targets import BY_ID, Target, read_values

TEXT_MAX = 8000
IMAGE_MAX = 5 * 1024 * 1024
_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
STEP_REL_TOL = 0.01  # a hand answer rounded to three figures still agrees


def _selection(raw: Any) -> dict[str, Any]:
    """Page, text and the optional region (fractions of the page, origin top left)."""
    if not isinstance(raw, dict):
        raise WorkspaceError("Select a passage or a region first.")
    page = raw.get("page")
    if not isinstance(page, int) or isinstance(page, bool) or page < 1:
        raise WorkspaceError("The selection has no page number.")
    text = str(raw.get("text") or "").strip()
    if len(text) > TEXT_MAX:
        raise WorkspaceError(f"Select a shorter passage (up to {TEXT_MAX} characters).")
    region = raw.get("region")
    if region is not None:
        ok = isinstance(region, list) and len(region) == 4
        if not ok or not all(isinstance(v, (int, float)) and 0 <= v <= 1 for v in region):
            raise WorkspaceError("The selected region is not valid.")
    if not text and region is None:
        raise WorkspaceError("Select a passage or a region first.")
    return {"page": page, "text": text, "region": region}


def _image(raw: Any) -> bytes | None:
    if not raw:
        return None
    try:
        data = base64.b64decode(str(raw).removeprefix("data:image/png;base64,"), validate=True)
    except (binascii.Error, ValueError):
        data = b""
    if not data.startswith(_PNG_MAGIC) or len(data) > IMAGE_MAX:
        raise WorkspaceError("The selected region could not be saved as an image.")
    return data


def _run_recipe(target: Target, values: dict[str, float], text: str, cwd: Path, arc: Path) -> dict[str, Any]:
    from electrical_engineer.runner.execute import execute

    problem = {**target.base, **values, "prompt": text or target.title}
    # Recipes load from Arc, not from the student's folder: a downloaded folder must not bring its own.
    out = execute(target.ref, cwd=cwd, run_root=arc, problem=problem)
    summary = out["summary"]
    return {"run_dir": Path(out["run_dir"]), "value": summary.get("value"), "unchecked": bool(summary.get("unchecked"))}


def _run_studio(target: Target, values: dict[str, float], arc: Path) -> dict[str, Any]:
    from electrical_engineer.runner.runs import create_run_dir, new_run_id
    from electrical_engineer.studio_kernel import simulators

    out = simulators.run(target.ref, {**target.base, **values, "skip_svg": True})
    if out.get("ok") is False:
        raise WorkspaceError(str(out.get("error") or "The studio could not use these values."))
    # A simulator that does not say it was checked is not reported as checked.
    unchecked = bool(out.get("unchecked", True))
    return {"run_dir": create_run_dir(arc, new_run_id()), "value": out.get(target.result_key), "unchecked": unchecked}


def _result_md(target: Target, pdf: str, entry: dict[str, Any]) -> str:
    sel, res = entry["selection"], entry["result"]
    status = "Unchecked" if res["unchecked"] else "Verified"
    lines = [f"# {target.title}", "", f"From {pdf}, page {sel['page']}.", ""]
    if sel["text"]:
        lines += [*(f"> {ln}" for ln in sel["text"].splitlines()), ""]
    lines += ["## Values you confirmed", ""]
    for f in target.fields:
        lines.append(f"- {f.label}: {entry['values'][f.key]:g} {f.public()['unit']}".rstrip())
    value = "no value" if res["value"] is None else f"{res['value']:.6g} {target.unit}".rstrip()
    lines += ["", "## Result", "", f"{target.result_label}: {value} ({status})", ""]
    step = entry.get("step")
    if step:
        lines += [f"Your answer: {step['answer']:g}. {step['message']}", ""]
    return "\n".join(lines)


def _check_step(raw: Any, value: float | None, unchecked: bool) -> dict[str, Any] | None:
    text = str(raw if raw is not None else "").strip()
    if not text:
        return None
    try:
        answer = float(text.replace(",", ""))
    except ValueError:
        answer = math.nan
    if not math.isfinite(answer):
        raise WorkspaceError("Your answer must be a plain number in the unit shown.")
    if value is None or unchecked:
        return {"answer": answer, "agrees": None, "message": "Arc could not verify a value to compare it with."}
    agrees = math.isclose(answer, value, rel_tol=STEP_REL_TOL, abs_tol=1e-9)
    return {"answer": answer, "agrees": agrees, "message": "It agrees." if agrees else "It does not agree."}


def send(root: Path, body: dict[str, Any], *, cwd: Path) -> dict[str, Any]:
    """Run ``body`` = {path, target, values, selection, image?, answer?, rights} and save the entry."""
    if body.get("rights") is not True:
        raise WorkspaceError("Confirm you have rights to use this file.")
    pdf = store.resolve_file(root, str(body.get("path") or ""), {".pdf"})
    target = BY_ID.get(str(body.get("target") or ""))
    if target is None:
        raise WorkspaceError("Choose what to run.")
    selection = _selection(body.get("selection"))
    image = _image(body.get("image"))
    raw_values = body.get("values")
    try:
        values = read_values(target, raw_values if isinstance(raw_values, dict) else {})
    except ValueError as exc:
        raise WorkspaceError(str(exc)) from None
    # Fail on a bad answer or an unreadable sidecar before running, not after.
    _check_step(body.get("answer"), None, True)
    store.read_sidecar(pdf)

    arc = root / ARC_DIR
    if not arc.resolve().is_relative_to(root.resolve()):
        raise WorkspaceError(f"The {ARC_DIR} folder here links to another place.")
    try:
        if target.kind == "studio":
            ran = _run_studio(target, values, arc)
        else:
            ran = _run_recipe(target, values, selection["text"], cwd, arc)
    except (ZeroDivisionError, KeyError, TypeError, ValueError) as exc:
        if isinstance(exc, WorkspaceError):
            raise
        raise WorkspaceError(f"{target.title} could not run with these values ({exc}).") from exc

    value = ran["value"]
    value = float(value) if isinstance(value, (int, float)) and math.isfinite(value) else None
    run_dir: Path = ran["run_dir"]
    if image:
        (run_dir / "selection.png").write_bytes(image)
        selection["image"] = (run_dir / "selection.png").relative_to(root).as_posix()
    entry = {
        "id": secrets.token_hex(6),
        "created_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "rights_confirmed": True,
        "pdf_sha256": hashlib.sha256(pdf.read_bytes()).hexdigest(),
        "selection": selection,
        "target": {"id": target.id, "title": target.title, "kind": target.kind, "ref": target.ref},
        "values": values,
        "result": {
            "label": target.result_label,
            "value": value,
            "unit": target.unit,
            "unchecked": ran["unchecked"] or value is None,
        },
        "run": run_dir.relative_to(root).as_posix(),
    }
    if target.kind == "studio":
        entry["target"]["params"] = {**target.base, **values}  # what "Open in studio" starts from
    step = _check_step(body.get("answer"), value, entry["result"]["unchecked"])
    if step:
        entry["step"] = step
    (run_dir / "result.md").write_text(_result_md(target, pdf.name, entry), encoding="utf-8")
    store.append_entry(pdf, entry)
    return entry
