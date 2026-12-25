"""LTspice as the second engine behind ``lumped-circuit-sim``, used when ngspice is not installed.

Arc starts the copy of LTspice already on the machine in batch mode and reads its ``.raw`` file.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import numpy as np

from electrical_engineer.engines.spice_raw import RawFileError, RawPlot, read_raw
from electrical_engineer.programs import find_program

TIMEOUT_S = 60
MAX_RAW_BYTES = 200_000_000


def _usual_places() -> list[Path]:
    if sys.platform == "darwin":
        app = Path("Applications/LTspice.app/Contents/MacOS/LTspice")
        return [Path("/") / app, Path.home() / app]
    if sys.platform != "win32":
        return []
    roots = [os.environ.get(k) for k in ("ProgramFiles", "ProgramW6432", "ProgramFiles(x86)")]
    local = os.environ.get("LOCALAPPDATA")
    if local:
        roots.append(str(Path(local) / "Programs"))
    exes = ("ADI/LTspice/LTspice.exe", "LTC/LTspiceXVII/XVIIx64.exe", "LTC/LTspiceIV/scad3.exe")
    return [Path(root) / exe for exe in exes for root in roots if root]


def ltspice_executable() -> str | None:
    for place in _usual_places():
        if place.is_file():
            return str(place)
    return find_program("LTspice") or find_program("XVIIx64")


def _read_log(path: Path) -> str:
    if not path.is_file():
        return ""
    data = path.read_bytes()[:20_000]
    return data.decode("utf-16-le" if data[1:2] == b"\0" else "latin-1", errors="replace").strip()


def run_ltspice_batch(cir: str) -> tuple[list[RawPlot], str | None, str]:
    """(plots, error, log). ``error`` is None when there is a result to read."""
    exe = ltspice_executable()
    if exe is None:
        return [], "LTspice not found", ""
    # LTspice can hold its files open for a moment after it exits.
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        deck = Path(tmp) / "run.cir"
        deck.write_text(cir, encoding="utf-8")
        try:
            subprocess.run([exe, "-b", str(deck)], capture_output=True, timeout=TIMEOUT_S, check=False, cwd=tmp)
        except subprocess.TimeoutExpired:
            return [], f"LTspice did not finish within {TIMEOUT_S} s", _read_log(deck.with_suffix(".log"))
        except OSError as exc:
            return [], f"LTspice could not be started: {exc}", ""
        log = _read_log(deck.with_suffix(".log"))
        raw = next((p for p in (deck.with_suffix(".raw"), Path(tmp) / "run.op.raw") if p.is_file()), None)
        if raw is None:
            return [], "LTspice gave no result", log
        if raw.stat().st_size > MAX_RAW_BYTES:
            return [], "The LTspice result is too large to read. Shorten the run or use a larger time step.", log
        try:
            plots = [p for p in read_raw(raw.read_bytes()) if len(p.data)]
        except RawFileError as exc:
            return [], f"The LTspice result could not be read: {exc}", log
        return (plots, None, log) if plots else ([], "LTspice gave an empty result", log)


def _deck(body: str) -> str:
    """The netlist without ngspice's ``.control`` block, which LTspice does not understand."""
    text = re.sub(r"(?ims)^\s*\.control\b.*?^\s*\.endc\b.*?$", "", body)
    text = re.sub(r"(?im)^\s*\.(end|measure tran _arc_out\b.*)\s*$", "", text)

    def finer(m: re.Match[str]) -> str:
        # LTspice takes long steps unless given a ceiling, which would blur a peak.
        step, stop = float(m[1]), float(m[2])
        return f".tran {step:g} {stop:g} 0 {step:g} uic" if step > 0 and stop / step <= 20_000 else m[0]

    text = re.sub(r"(?im)^\.tran ([\d.e+-]+) ([\d.e+-]+) uic\s*$", finer, text)
    if not re.search(r"(?im)^\s*\.(tran|ac|dc|op)\b", text):
        text += "\n.op"
    lines = [line for line in text.splitlines() if line.strip()]
    # Keep every point, in double precision.
    return "\n".join([*lines, ".options plotwinsize=0 numdgt=7", ".end"]) + "\n"


def _probe(plot: RawPlot, probe: str) -> np.ndarray | None:
    """``v(2)``, ``v(1,2)``, ``i(R1)`` or ``mag(...)`` of one of those."""
    name = probe.replace(" ", "").lower()
    if name.startswith("mag(") and name.endswith(")"):
        inner = _probe(plot, name[4:-1])
        return None if inner is None else np.abs(inner)
    if name == "v(0)":
        return np.zeros(len(plot.data))
    pair = re.fullmatch(r"v\(([^,()]+),([^,()]+)\)", name)
    if pair:
        a, b = _probe(plot, f"v({pair[1]})"), _probe(plot, f"v({pair[2]})")
        return None if a is None or b is None else a - b
    return plot.column(name)


def _vector_name(name: str) -> str:
    """LTspice's ``I(L1)`` under ngspice's name for the same branch current, ``l1#branch``."""
    m = re.fullmatch(r"i\(([lv][^()]*)\)", name.lower())
    return f"{m[1]}#branch" if m else name.lower()


def run_ltspice_netlist(
    body: str, run_dir: Path, problem: dict[str, Any], *, probe: str, analysis: str
) -> dict[str, Any]:
    """Same inputs and same result shape as ``spice_runner.run_spice_netlist``."""
    from electrical_engineer.engines import spice_runner as spice

    def failed(error: str, **more: Any) -> dict[str, Any]:
        return {"ok": False, "error": error, "unchecked": True, "tool": "ltspice", **more}

    plots, error, log = run_ltspice_batch(_deck(body))
    if error:
        return failed(error, detail=log[-500:])
    plot = plots[0]
    values = _probe(plot, probe)
    if values is None:
        return failed("no probe voltage parsed", detail=f"LTspice has no {probe}", paths=[])
    metric = str(problem.get("derive_metric") or "").lower()
    wants_peak = analysis == "tran" and metric in {"vc_peak", "peak", "max", "vc_final", "final"}

    def series(column: np.ndarray) -> list[tuple[float, float]]:
        rows: dict[float, float] = {}
        for t, v in zip(plot.data[:, 0].tolist(), column.tolist(), strict=True):
            rows.setdefault(t, v)
        return list(rows.items())

    out: dict[str, Any] = {"ok": True, "tool": "ltspice", "unchecked": False, "probe": probe}
    if wants_peak:
        rows = series(values)
        at = max(range(len(rows)), key=lambda i: rows[i][1])
        out["value"] = rows[at][1]
        out["t_peak_s"] = spice._refine_peak_time(rows, at)
        v_step = problem.get("v_step") or problem.get("vin")
        settling = spice._settling_2pct_last_entry(rows, float(v_step)) if v_step is not None else None
        out["trace"] = {
            "vc_trace_ms": [[t * 1000.0, v] for t, v in rows],
            "t_Vc_peak_s": out["t_peak_s"],
            "Vc_peak_V": out["value"],
        }
        if settling is not None:
            out["settling_2pct_entry_s"] = out["trace"]["settling_2pct_entry_s"] = settling
        out["vectors"] = {
            _vector_name(name): [[t * 1000.0, v] for t, v in spice._downsample_series(series(plot.data[:, i]))]
            for i, name in enumerate(plot.names)
            if i
        }
    elif analysis == "tran" and problem.get("t_s") is not None:
        out["value"] = spice._interp_series_at_t(series(values), float(problem["t_s"]))
    elif analysis == "ac":
        out["value"] = float(np.abs(values[-1]))
    else:
        out["value"] = float(np.real(values[-1]))
    svg = spice._write_wave_svg(run_dir, out["value"])
    out["paths"] = [svg] if svg else []
    return out
