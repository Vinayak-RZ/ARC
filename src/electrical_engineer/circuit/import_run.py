"""Run an imported netlist on ngspice or LTspice, and put an import on a run for the CLI and MCP."""

from __future__ import annotations

import json
import math
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import numpy as np

from electrical_engineer.circuit.spice_import import (
    EXTENSIONS,
    MAX_BYTES,
    CircuitImportError,
    import_circuit,
)
from electrical_engineer.engines import spice_runner
from electrical_engineer.engines.ltspice_runner import run_ltspice_batch
from electrical_engineer.engines.spice_raw import RawFileError, RawPlot, read_raw

TIMEOUT_S = 60
MAX_SHOWN = 40  # traces or rows sent back for one run


def read_file(path: Path) -> bytes:
    """The bytes of a circuit file, without reading anything of another kind or an endless one."""
    if path.suffix.lower() not in EXTENSIONS:
        raise CircuitImportError(f"Arc imports {', '.join(EXTENSIONS)} files. This one is called {path.name[:60]}.")
    try:
        with path.open("rb") as f:
            return f.read(MAX_BYTES + 1)
    except OSError as exc:
        raise CircuitImportError(f"Arc could not open {path.name}: {exc.strerror or 'it cannot be read'}.") from exc


def _run_ngspice(cir: str, exe: str | None) -> tuple[list[RawPlot], str | None, str]:
    if exe is None:
        return [], "ngspice not found", ""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        deck, raw = Path(tmp) / "run.cir", Path(tmp) / "run.raw"
        deck.write_text(cir, encoding="utf-8")
        try:
            proc = subprocess.run(
                [exe, "-n", "-b", "-r", str(raw), str(deck)],
                capture_output=True, text=True, errors="replace", timeout=TIMEOUT_S, check=False, cwd=tmp,
            )  # fmt: skip
        except subprocess.TimeoutExpired:
            return [], f"ngspice did not finish within {TIMEOUT_S} s", ""
        except OSError as exc:
            return [], f"ngspice could not be started: {exc}", ""
        log = f"{proc.stdout}\n{proc.stderr}".strip()
        if not raw.is_file():
            return [], "ngspice gave no result", log
        try:
            plots = [p for p in read_raw(raw.read_bytes()) if len(p.data)]
        except RawFileError as exc:
            return [], f"The ngspice result could not be read: {exc}", log
        return (plots, None, log) if plots else ([], "ngspice gave an empty result", log)


def _label(name: str, kind: str) -> tuple[str, str] | None:
    """(what to call it, unit), for node voltages and part currents in either program's spelling."""
    m = re.fullmatch(r"([vi])\((.+)\)", name, re.IGNORECASE)
    if m:
        return (f"V({m[2]})", "V") if m[1].lower() == "v" else (f"I({m[2]})", "A")
    m = re.fullmatch(r"([^#@]+)#branch", name)
    if m:
        return f"I({m[1].upper()})", "A"
    return (f"V({name})", "V") if kind == "voltage" and not re.search(r"[#@]", name) else None


def _results(plot: RawPlot, analysis: str) -> dict[str, Any]:
    """Waveforms for a time run; one figure per signal for every other kind."""
    first = 0 if analysis == "op" else 1
    traces: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []
    for i, (name, kind) in enumerate(zip(plot.names, plot.kinds, strict=True)):
        labelled = _label(name, kind) if i >= first else None
        if labelled is None or len(rows) >= MAX_SHOWN:
            continue
        label, unit = labelled
        column = np.abs(plot.data[:, i]) if analysis == "ac" else np.real(plot.data[:, i])
        at = int(np.argmax(column)) if analysis in {"tran", "ac"} else len(column) - 1
        value = float(column[at])
        if not math.isfinite(value):
            continue
        row = {"name": label, "unit": unit, "value": value}
        if first:
            row["at"] = float(np.real(plot.data[at, 0]))
        rows.append(row)
        if analysis == "tran":
            points = list(zip(plot.data[:, 0].tolist(), column.tolist(), strict=True))
            traces.append(
                {
                    "id": re.sub(r"\W", "_", label.lower()),
                    "label": label,
                    "kind": "voltage" if unit == "V" else "current",
                    "unit": unit,
                    "defaultVisible": False,
                    "points": [[t * 1000.0, v] for t, v in spice_runner._downsample_series(points)],
                }
            )
    # Start with the nodes the student named; programs call the others n001 and so on.
    volts = [t for t in traces if t["kind"] == "voltage"]
    named = [t for t in volts if not re.fullmatch(r"v\(n?\d+\)", t["label"].lower())]
    for t in (named or volts)[:4]:
        t["defaultVisible"] = True
    return {"traces": traces, "rows": rows}


def run_original(report: dict[str, Any]) -> dict[str, Any]:
    """Run the file's own (cleaned) netlist on whichever program is installed, ngspice first."""
    if not report["runnable"]:
        why = [n["message"] for n in report["notes"] + report["issues"] if "cannot be run" in n["message"]]
        return {"ok": False, "unchecked": True, "error": " ".join(why[:2]) or "This circuit cannot be run as it is."}
    status = spice_runner.simulator_status()
    if not status["available"]:
        error = "Arc found neither ngspice nor LTspice on this computer. Install one of them, then run it again."
        return {"ok": False, "unchecked": True, "skipped": True, "error": error}
    analysis = report["analysis"]
    if status["backend"] == "ltspice":
        cir = report["netlist"].replace("\n.end\n", "\n.options plotwinsize=0 numdgt=7\n.end\n")
        plots, error, log = run_ltspice_batch(cir)
    else:
        plots, error, log = _run_ngspice(report["netlist"], spice_runner._ngspice_executable())
    if error:
        return {"ok": False, "unchecked": True, "engine": status["backend"], "error": error, "detail": log[-800:]}
    axis = {"tran": "time", "ac": "frequency"}.get(analysis)
    plot = next((p for p in plots if p.kinds[0] == axis), plots[-1])
    out = {"ok": True, "unchecked": False, "engine": status["backend"], "analysis": analysis, **_results(plot, analysis)}
    if analysis == "tran":
        out["t_end_ms"] = float(plot.data[-1, 0]) * 1000.0
    return out


def import_to_run(
    data: bytes, filename: str, *, root: Path, author: str, run_id: str | None = None, run: bool = False
) -> dict[str, Any]:
    """Import a file onto a run folder, so the student and the agent open the same circuit."""
    from electrical_engineer.circuit.run_session import apply_graph
    from electrical_engineer.collab import lab_meta
    from electrical_engineer.runner.runs import create_run_dir, new_run_id, safe_join

    if run_id is not None and not re.fullmatch(r"[A-Za-z0-9][\w.-]*", run_id):
        raise CircuitImportError("A run id holds only letters, digits, dots, dashes and underscores.")
    report = import_circuit(data, filename)
    rid = run_id or new_run_id()
    run_dir = safe_join(root / "runs", rid)
    if not run_dir.is_dir():
        create_run_dir(root, rid)
    out: dict[str, Any] = {k: v for k, v in report.items() if k not in {"graph", "netlist"}}
    paths = [run_dir / "imported.cir", run_dir / "import.json"]
    paths[0].write_text(report["netlist"], encoding="utf-8")
    if report["graph"]:
        lab_meta.ensure_lab_meta(run_dir, kind="circuit")
        apply_graph(run_dir, report["graph"], author=author, op="import", detail={"file": report["name"]})
        out["ui_url"] = lab_meta.ui_lab_url(rid, lab_meta.load_lab_meta(run_dir))
        paths.append(run_dir / "graph.json")
    paths[1].write_text(json.dumps(out, indent=2), encoding="utf-8")
    if run:
        result = run_original(report)
        paths.append(run_dir / "imported_result.json")
        paths[-1].write_text(json.dumps(result, indent=2), encoding="utf-8")
        # The waveforms are in the file; an agent needs the figures, not hundreds of points.
        out["original_run"] = {k: v for k, v in result.items() if k != "traces"}
    return {"run_id": rid, **out, "paths": [str(p) for p in paths]}
