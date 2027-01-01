"""Run lumped netlists via ngspice (CLI). PySpice import counts as installed for gates."""

from __future__ import annotations

import math
import re
import subprocess
import tempfile
import threading
from pathlib import Path
from typing import Any

import numpy as np

from electrical_engineer.engines import spice_process
from electrical_engineer.engines.ltspice_runner import _probe as raw_probe
from electrical_engineer.engines.ltspice_runner import ltspice_executable, run_ltspice_netlist
from electrical_engineer.engines.spice_input import SpiceInputError, check_probe, clean_deck
from electrical_engineer.programs import find_program

TIMEOUT_S = 30  # one ngspice run; the hosted server shortens it


def _pyspice_installed() -> bool:
    try:
        import PySpice  # noqa: F401
    except ImportError:
        return False
    return True


def _ngspice_executable() -> str | None:
    """Prefer the console binary.

    Windows packages ship ``ngspice.exe`` (GUI) and ``ngspice_con.exe``.
    Batch mode on the GUI binary does not write ``print`` to stdout, so a
    finished run looks like it has no probe voltage.
    """
    return find_program("ngspice_con") or find_program("ngspice")


def spice_available() -> bool:
    return _ngspice_executable() is not None or ltspice_executable() is not None


def simulator_status() -> dict[str, Any]:
    ng = _ngspice_executable()
    py = _pyspice_installed()
    if ng:
        return {
            "available": True,
            "backend": "ngspice",
            "reason": None,
            "pyspice": py,
        }
    if ltspice_executable():
        return {"available": True, "backend": "ltspice", "reason": None, "pyspice": py}
    if py:
        return {"available": False, "backend": None, "reason": "ngspice binary not on PATH"}
    return {"available": False, "backend": None, "reason": "ngspice not on PATH"}


def _analysis_kind(cir: str, problem: dict[str, Any]) -> str:
    hint = str(problem.get("analysis") or "").lower()
    if hint in {"ac", "tran", "dc"}:
        return hint
    low = cir.lower()
    if ".ac" in low:
        return "ac"
    if ".tran" in low:
        return "tran"
    # A question about a time or a frequency is not a DC one, whether or not it says so.
    if problem.get("t_s") is not None or problem.get("t_stop") is not None:
        return "tran"
    return "ac" if problem.get("f_hz") else "dc"


_PEAK_METRICS = {"vc_peak", "peak", "max"}
_FINAL_METRICS = {"vc_final", "final"}
_AC_FUNCTION = re.compile(r"(mag|ph|phase|cph|db|re|real|im|imag|abs|vm|vp|vdb|vr|vi)\(", re.IGNORECASE)


def _ensure_control_block(
    cir: str,
    probe: str = "v(2)",
    *,
    analysis: str = "dc",
    f_hz: float | None = None,
    t_s: float | None = None,
    t_stop: float | None = None,
    derive_metric: str | None = None,
    step: float | None = None,
) -> str:
    """The netlist plus the commands that run it and print the probe, always under the name ``_arc_out``."""
    if ".control" in cir.lower():
        return cir
    text = cir.rstrip()
    if text.lower().endswith(".end"):
        text = text[:-4].rstrip()
    expr = probe
    before = "set numdgt=9\n"
    run = "run"
    show = "print _arc_out"
    if analysis == "ac":
        if f_hz:
            text = _without_card(text, "ac") + f"\n.ac lin 1 {float(f_hz)!r} {float(f_hz)!r}"
        if not _AC_FUNCTION.match(probe.strip()):
            expr = f"mag({probe})"
        before += "set units=degrees\n"
    elif analysis == "tran":
        plan = _tran_plan(text, t_s=t_s, t_stop=t_stop, derive_metric=derive_metric)
        dt = step or plan["step"]
        uic = " uic" if plan["uic"] else ""
        # The error tolerance tightens with the step, so halving the step tests both.
        reltol = min(1e-4, max(1e-6, 1e-4 * (dt / plan["step"]) ** 2))
        text = _without_card(text, "tran")
        text += f"\n.options reltol={reltol:g}\n.tran {dt:g} {plan['stop']!r} 0 {dt:g}{uic}"
        if str(derive_metric or "").lower() in _PEAK_METRICS | _FINAL_METRICS:
            show += "\nprint all"
    else:
        run = "op"
    return f"{text}\n.control\n{before}{run}\nlet _arc_out = {expr}\n{show}\n.endc\n.end\n"


def _without_card(text: str, card: str) -> str:
    return re.sub(rf"(?im)^[ \t]*\.{card}\b.*(\n[ \t]*\+.*)*\n?", "", text).rstrip()


def _spice_number(token: str) -> float | None:
    """``10m`` or ``100uF`` as a float; None when the token is not a plain number."""
    m = re.match(r"([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|mil|[tgkmunpf])?[a-z]*$", token.strip().lower())
    if not m:
        return None
    scale = {"t": 1e12, "g": 1e9, "meg": 1e6, "k": 1e3, "m": 1e-3, "mil": 25.4e-6}
    scale |= {"u": 1e-6, "n": 1e-9, "p": 1e-12, "f": 1e-15}
    return float(m[1]) * scale.get(m[2] or "", 1.0)


def _elements(cir: str) -> list[list[str]]:
    """The part lines of the main circuit, split into words, lower case."""
    out: list[list[str]] = []
    in_subckt = False
    for raw in cir.lower().splitlines():
        line = raw.strip()
        if line.startswith((".subckt", ".ends")):
            in_subckt = line.startswith(".subckt")
        elif line.startswith("+") and out and not in_subckt:
            out[-1] += line[1:].split()
        elif line and line[0].isalpha() and not in_subckt:
            out.append(line.split())
    return out


def _part_nodes(words: list[str]) -> list[str]:
    count = {"e": 4, "g": 4, "m": 4, "q": 3, "j": 3, "k": 0}.get(words[0][0], 2)
    nodes = words[1:-1] if words[0][0] == "x" else words[1 : 1 + count]
    return ["0" if n == "gnd" else n for n in nodes]


def _tran_plan(
    cir: str, *, t_s: float | None, t_stop: float | None, derive_metric: str | None
) -> dict[str, Any]:
    """How long to run, the longest time step to allow, and whether the circuit starts from rest.

    A netlist whose sources are all plain DC would sit in its steady state for the whole run. Asking
    for a transient of it means the sources switch on at t = 0, so those runs start from rest.
    """
    own: list[float] = []
    m = re.search(r"(?im)^[ \t]*\.tran\b(.*)$", cir)
    if m:
        own = [v for v in map(_spice_number, m[1].split()) if v is not None]
    metric = str(derive_metric or "").lower()
    if t_stop is not None:
        stop = float(t_stop)
    elif t_s is not None and metric not in _PEAK_METRICS | _FINAL_METRICS:
        stop = float(t_s)
    elif len(own) >= 2:
        stop = own[1]
    elif t_s is not None:
        stop = max(float(t_s) * 2.5, 0.015 if metric in _FINAL_METRICS else 1e-3)
    else:
        raise ValueError("A transient needs a time: give t_s or t_stop, or add a .tran line to the netlist.")
    stop = max(stop, float(t_s or 0.0))
    if stop <= 0:
        raise ValueError("The transient time must be greater than zero.")
    parts = _elements(cir)
    limits = [stop / 1000.0]
    if len(own) >= 2 and own[0] > 0:
        limits.append(own[0])
    sizes: dict[str, list[float]] = {"l": [], "c": []}
    for words in parts:
        if words[0][0] in sizes and len(words) > 3:
            value = _spice_number(words[3])
            if value and value > 0:
                sizes[words[0][0]].append(value)
    if sizes["l"] and sizes["c"]:
        # The fastest ringing this circuit could have, twenty steps to the radian.
        limits.append((min(sizes["l"]) * min(sizes["c"])) ** 0.5 / 20.0)
    for m in re.finditer(r"(?i)\bsin\s*\(?\s*\S+\s+\S+\s+([\w.+-]+)", cir):
        freq = _spice_number(m[1])
        if freq:
            limits.append(1.0 / (40.0 * freq))
    changing = re.compile(r"\b(pulse|pwl|sin|exp|sffm|am|trnoise|trrandom|time)\b")
    varies = any(w[0][0] in "vib" and changing.search(" ".join(w[3:])) for w in parts)
    has_uic = re.search(r"(?im)^[ \t]*\.tran\b.*\buic\b", cir) is not None
    return {
        "stop": stop,
        "step": max(min(limits), stop / 20_000.0),
        "uic": has_uic or not varies,
        "from_rest": not varies and not has_uic,
    }


def _probe_node(problem: dict[str, Any], cir: str) -> str:
    """The probe the problem names, or the only node it could mean. Never a guess between several."""
    node = problem.get("probe_node") or problem.get("v_node")
    if node:
        return f"v({node})"
    parts = _elements(cir)
    nodes = list(dict.fromkeys(n for w in parts for n in _part_nodes(w) if n != "0"))
    named = [n for n in nodes if n in {"out", "vout", "vo", "output"}]
    # A node with a source straight to ground is given, not asked for.
    held = {n for w in parts if w[0][0] == "v" and "0" in _part_nodes(w) for n in _part_nodes(w)}
    free = [n for n in nodes if n not in held]
    for choice in (named, free, nodes):
        if len(choice) == 1:
            return f"v({choice[0]})"
    if not nodes:
        raise ValueError("Say which node to read, for example probe v(2).")
    raise ValueError(f"Say which node to read, for example probe v({(free or nodes)[-1]}). Nodes: {', '.join(nodes)}.")


def _netlist_problem(cir: str, analysis: str) -> str | None:
    """Why this netlist cannot give an answer, before running it."""
    parts = _elements(cir)
    if not parts:
        return "The netlist has no parts in it."
    if not any("0" in _part_nodes(w) for w in parts):
        return "The netlist has no ground. Connect one node to 0."
    if analysis == "ac" and not any(w[0][0] in "vi" and "ac" in w[3:] for w in parts):
        return "No source has an AC size, so every AC voltage would be 0. Write the source as, for example, V1 1 0 AC 10."
    return None


def _parse_tran_all_vectors(stdout: str) -> dict[str, list[tuple[float, float]]]:
    """Parse every non-time column from ngspice ``print all`` tables.

    Keys are lowercased header names (``v(1)``, ``l1#branch``, …). Duplicate
    timestamps keep the first sample.
    """
    vectors: dict[str, list[tuple[float, float]]] = {}
    seen: dict[str, set[float]] = {}
    t_col: int | None = None
    columns = 0
    value_cols: dict[str, int] = {}
    for line in stdout.splitlines():
        parts = line.split()
        if not parts:
            continue
        lowered = [p.lower() for p in parts]
        if "time" in lowered and lowered[0] in {"index", "time"}:
            # Header row: Index time V(1) …
            columns = len(parts)
            t_col = lowered.index("time")
            value_cols = {
                name: i
                for i, name in enumerate(lowered)
                if i != t_col and name not in {"index", "time"} and not name.startswith("---")
            }
            for name in value_cols:
                vectors.setdefault(name, [])
                seen.setdefault(name, set())
            continue
        # A row that does not fit its header cannot be matched to names, so it is not read.
        if t_col is None or not value_cols or len(parts) != columns:
            continue
        if line.strip().startswith(("Note:", "---")):
            continue
        if lowered[0] != "index" and not parts[0].lstrip("-").isdigit() and t_col > 0:
            continue
        try:
            t = float(parts[t_col])
        except (ValueError, IndexError):
            continue
        for name, col in value_cols.items():
            if col >= len(parts):
                continue
            if t in seen[name]:
                continue
            try:
                v = float(parts[col])
            except ValueError:
                continue
            seen[name].add(t)
            vectors[name].append((t, v))
    return vectors


def _parse_tran_series(stdout: str, probe: str) -> list[tuple[float, float]]:
    """Parse ngspice `print` tran tables as (time_s, probe_value) rows.

    `print all v(n)` prints every node vector, so the table header looks like
    ``Index time V(1) V(2) V(3)``. Column positions come from the header; the
    probe is not assumed to be the last column, nor time the second to last.
    """
    needle = probe.replace(" ", "").lower()
    all_vecs = _parse_tran_all_vectors(stdout)
    if needle in all_vecs:
        return all_vecs[needle]
    return []


def _downsample_series(
    series: list[tuple[float, float]],
    *,
    max_points: int = 800,
) -> list[tuple[float, float]]:
    """Fewer points for drawing: the lowest and the highest sample of each slice of time.

    Skipping samples instead would draw a fast ringing as a slow one and cut off its peaks.
    """
    if len(series) <= max_points:
        return series
    times, values = np.array(series, dtype=float).T
    return [series[i] for i in min_max_rows(times, values, max_points)]


def min_max_rows(x: np.ndarray, y: np.ndarray, max_points: int) -> list[int]:
    """Rows to keep: both ends, and where ``y`` is lowest and highest in each equal slice of ``x``."""
    slices = max(1, (max_points - 2) // 2)
    edges = np.searchsorted(x, np.linspace(x[0], x[-1], slices + 1)[1:-1])
    starts = np.unique(np.concatenate([[0], edges[edges < len(x)]]))
    ends = np.append(starts[1:], len(x))
    keep = {0, len(x) - 1}
    for a, b in zip(starts.tolist(), ends.tolist(), strict=True):
        part = y[a:b]
        keep |= {a + int(np.argmin(part)), a + int(np.argmax(part))}
    return sorted(keep)


def _refine_peak_time(series: list[tuple[float, float]], idx: int) -> float:
    """Peak time from a parabola through the sampled max and its neighbours.

    ngspice samples on its own time grid, so the raw argmax time is quantised to
    the step size; a three-point vertex fit recovers the time between samples.
    """
    t1, v1 = series[idx]
    if idx <= 0 or idx >= len(series) - 1:
        return t1
    t0, v0 = series[idx - 1]
    t2, v2 = series[idx + 1]
    denom = (t0 - t1) * (t0 - t2) * (t1 - t2)
    if denom == 0:
        return t1
    a = (t2 * (v1 - v0) + t1 * (v0 - v2) + t0 * (v2 - v1)) / denom
    b = (t2 * t2 * (v0 - v1) + t1 * t1 * (v2 - v0) + t0 * t0 * (v1 - v2)) / denom
    if a >= 0:
        return t1
    tv = -b / (2 * a)
    return tv if t0 <= tv <= t2 else t1


def _interp_crossing(
    t0: float, v0: float, t1: float, v1: float, *, target: float, rising: bool
) -> float:
    if abs(v1 - v0) <= 1e-18:
        return t1
    frac = (target - v0) / (v1 - v0)
    frac = max(0.0, min(1.0, frac))
    return t0 + frac * (t1 - t0)


def _settling_2pct_last_entry(
    rows: list[tuple[float, float]], target: float, *, frac: float = 0.02
) -> float | None:
    """Last time Vc enters the ±frac band of target (linear interpolation at boundary)."""
    if not rows or target == 0:
        return None
    tol = abs(target) * frac
    lo, hi = target - tol, target + tol
    entry: float | None = None
    dwell_s = max((rows[-1][0] - rows[0][0]) * 0.02, 1e-6)
    in_band_at: float | None = None
    for i, (t, v) in enumerate(rows):
        if lo <= v <= hi:
            if in_band_at is None:
                if i == 0:
                    in_band_at = t
                else:
                    t0, v0 = rows[i - 1]
                    if v0 < lo:
                        in_band_at = _interp_crossing(t0, v0, t, v, target=lo, rising=True)
                    elif v0 > hi:
                        in_band_at = _interp_crossing(t0, v0, t, v, target=hi, rising=False)
                    else:
                        in_band_at = t
            elif entry is None and t - in_band_at >= dwell_s:
                entry = in_band_at
        else:
            # Leaving the band voids any earlier entry: settling is the LAST entry.
            in_band_at = None
            entry = None
    return entry


def _interp_series_at_t(rows: list[tuple[float, float]], t_query: float) -> float | None:
    if not rows:
        return None
    if t_query <= rows[0][0]:
        return rows[0][1]
    for i in range(1, len(rows)):
        t0, v0 = rows[i - 1]
        t1, v1 = rows[i]
        if t_query <= t1:
            if abs(t1 - t0) <= 0.0:
                return v1
            frac = (t_query - t0) / (t1 - t0)
            return v0 + frac * (v1 - v0)
    t0, v0 = rows[-2] if len(rows) >= 2 else rows[-1]
    t1, v1 = rows[-1]
    if abs(t1 - t0) <= 0.0:
        return v1
    frac = (t_query - t0) / (t1 - t0)
    return v0 + frac * (v1 - v0)


def _parse_print_voltage(stdout: str, probe: str) -> float | None:
    """The value ngspice printed for this probe (``probe = value``), or None. No other number will do."""
    names = {"_arc_out", probe.replace(" ", "").lower()}
    names.add(f"mag({probe.replace(' ', '').lower()})")
    for line in stdout.splitlines():
        name, eq, rhs = line.partition("=")
        if not eq or name.replace(" ", "").lower() not in names:
            continue
        words = rhs.split()
        try:
            value = float(words[0]) if len(words) == 1 else None
        except ValueError:
            continue
        if value is not None and math.isfinite(value):
            return value
    return None


def _settled_value(series: list[tuple[float, float]]) -> float | None:
    """The last sample, if the curve has stopped moving: its last tenth stays within 0.1% of its range."""
    if len(series) < 2:
        return None
    t0, t1 = series[0][0], series[-1][0]
    values = [v for _, v in series]
    tail = [v for t, v in series if t >= t1 - 0.1 * (t1 - t0)]
    span = max(max(values), 0.0) - min(min(values), 0.0)
    return values[-1] if max(tail) - min(tail) <= 1e-3 * span else None


def _peak_index(series: list[tuple[float, float]]) -> int:
    """The highest sample, or the lowest one for a curve that never rises above zero."""
    values = [v for _, v in series]
    top, bottom = max(values), min(values)
    return values.index(top if top > 1e-6 * abs(bottom) or bottom >= 0 else bottom)


def _probe_unit(probe: str) -> str:
    p = probe.replace(" ", "").lower()
    if p.startswith(("ph", "cph", "vp(")):
        return "deg"
    if p.startswith(("db(", "vdb(")):
        return "dB"
    return "A" if "i(" in p or "#branch" in p or "[i]" in p else "V"


def _write_wave_svg(run_dir: Path, value: float | None, unit: str = "V") -> str | None:
    if value is None:
        return None
    path = run_dir / "artifact.svg"
    text = (
        f"<svg xmlns='http://www.w3.org/2000/svg' width='320' height='120'>"
        f"<rect width='100%' height='100%' fill='#f7f7f7'/>"
        f"<text x='16' y='40' font-family='Inter,sans-serif' font-size='14'>SPICE probe</text>"
        f"<text x='16' y='72' font-family='Inter,sans-serif' font-size='22' fill='#0052ff'>"
        f"{value:.6g} {unit}</text></svg>"
    )
    path.write_text(text, encoding="utf-8")
    return str(path)


def _run_ngspice(deck: str) -> tuple[str, str | None]:
    """(output, error)."""
    exe = _ngspice_executable()
    if exe is None:
        return "", "ngspice not found"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        tmp_path = Path(tmp) / "run.cir"
        tmp_path.write_text(deck, encoding="utf-8")
        try:
            proc = subprocess.run(
                [exe, "-n", "-b", str(tmp_path)],
                capture_output=True,
                text=True,
                errors="replace",
                timeout=TIMEOUT_S,
                check=False,
                cwd=tmp,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            return "", str(exc)
    return (proc.stdout or "") + "\n" + (proc.stderr or ""), None


def _ngspice_error(output: str, analysis: str) -> str | None:
    """What ngspice says went wrong. It can print a number after any of these, and that number is not an answer."""
    low = output.lower()
    if "simulation(s) aborted" in low or "simulation interrupted due to error" in low:
        lines = [ln.strip() for ln in output.splitlines() if ln.strip()]
        at = next((i for i, ln in enumerate(lines) if ln.lower().startswith("error on line")), None)
        fatal = next((ln[12:].strip() for ln in lines if ln.lower().startswith("fatal error:")), None)
        said = " ".join(lines[at + 1 : at + 3]) if at is not None else fatal or "the simulation stopped early"
        return f"ngspice could not run this circuit: {said}"
    if analysis == "dc" and "transient op started" in low:
        m = re.search(r"singular matrix:\s*check node (\S+)", low)
        where = f"Node {m[1]}" if m else "Part of the circuit"
        return f"{where} has no single DC voltage. Check that it has a DC path to ground."
    return None


# Two runs, the second with half the time step, must agree this closely (as a share of the curve's height).
_STEP_AGREEMENT = 2e-4
_STEP_HALVINGS = 4


def _measure_tran(
    output: str, metric: str, t_s: float | None, stop: float
) -> tuple[float, list[tuple[float, float]]] | str:
    return _measure_series(_parse_tran_all_vectors(output).get("_arc_out") or [], metric, t_s, stop)


def _one_tran(
    cir: str, plan: dict[str, Any], probe: str, overtaken: threading.Event | None
) -> dict[str, list[tuple[float, float]]] | str:
    """Every vector of a single run with a fine step, the probe as ``_arc_out``, or what went wrong.

    Read from ngspice's binary file: printing tables of numbers takes longer than solving.
    """
    dt = plan["step"] / 2.0
    text = cir.rstrip()
    if text.lower().endswith(".end"):
        text = text[:-4].rstrip()
    text = _without_card(text, "tran")
    text += f"\n.options reltol=2.5e-5\n.tran {dt:g} {plan['stop']!r} 0 {dt:g}{' uic' if plan['uic'] else ''}\n.end\n"
    exe = _ngspice_executable()
    assert exe is not None
    got = spice_process.run_decks(exe, [text], seconds=TIMEOUT_S, overtaken=overtaken)
    if got.stopped:
        reason = {
            "overtaken": "A newer change to this circuit took over.",
            "time": f"The simulation was stopped after {TIMEOUT_S} s. Ask for a shorter time.",
            "size": "The simulation made more points than Arc keeps. Ask for a shorter time.",
        }
        return reason[got.stopped]
    error = got.error or _ngspice_error(got.log, "tran")
    if error:
        return error
    plot = next((p for p in got.plots[0] if p.kinds[0] == "time"), None)
    column = None if plot is None else raw_probe(plot, probe)
    if plot is None or column is None:
        return f"ngspice has no result for {probe}. Check the name of the node."
    _, first = np.unique(plot.data[:, 0], return_index=True)
    times = plot.data[first, 0].tolist()
    names = {n: re.sub(r"^i\((.+)\)$", r"\1#branch", n.lower()) for n in plot.names[1:]}
    vectors = {
        names[n]: list(zip(times, plot.data[first, i].tolist(), strict=True)) for i, n in enumerate(plot.names) if i
    }
    return {**vectors, "_arc_out": list(zip(times, column[first].tolist(), strict=True))}


def _measure_series(
    series: list[tuple[float, float]], metric: str, t_s: float | None, stop: float
) -> tuple[float, list[tuple[float, float]]] | str:
    if not series:
        return "missing"
    if series[-1][0] < stop * (1 - 1e-6):
        return f"The simulation stopped at {series[-1][0]:g} s, before the {stop:g} s it was asked for."
    if not all(math.isfinite(v) for _, v in series):
        return "The simulation gave a value that is not a number."
    if metric in _PEAK_METRICS:
        return series[_peak_index(series)][1], series
    if metric in _FINAL_METRICS:
        final = _settled_value(series)
        if final is None:
            return f"The probe is still changing at {stop:g} s, so it has no final value yet. Use a longer t_stop."
        return final, series
    value = _interp_series_at_t(series, stop if t_s is None else t_s)
    return (value, series) if value is not None else "missing"


def run_spice_netlist(
    cir: str,
    run_dir: Path,
    problem: dict[str, Any],
) -> dict[str, Any]:
    """Run a netlist and return the value of one probe.

    The value is always the requested probe's own. Anything else (no such node, a run that stopped
    early, a time step that changes the answer) comes back as ``ok: False`` with the reason.

    A transient is run again with half the time step until two answers agree. ``one_run`` in the
    problem skips that for a page that follows every change; the result then says it is unchecked.
    """

    def failed(error: str, **more: Any) -> dict[str, Any]:
        return {"ok": False, "error": error, "unchecked": True, "tool": "ngspice", **more}

    def number(key: str) -> float | None:
        if problem.get(key) is None:
            return None
        value = float(problem[key])
        if not math.isfinite(value) or value < 0:
            raise ValueError(f"{key} must be a positive number.")
        return value

    try:
        cir = clean_deck(cir)
    except SpiceInputError as exc:
        return failed(str(exc))
    analysis = _analysis_kind(cir, problem)
    cir_body = cir.strip()
    if not cir_body.startswith("*"):
        cir_body = "* arc netlist\n" + cir_body
    reason = _netlist_problem(cir_body, analysis)
    if reason:
        return failed(reason)
    try:
        probe = str(problem.get("probe") or _probe_node(problem, cir))
        check_probe(probe)
    except (SpiceInputError, ValueError) as exc:
        return failed(str(exc))
    # Saved without Arc's own commands, so that reading it back never repeats an earlier probe.
    (run_dir / "netlist.cir").write_text(cir_body + "\n", encoding="utf-8")
    metric = str(problem.get("derive_metric") or "").lower()
    try:
        t_s = number("t_s")
        ask: dict[str, Any] = {
            "analysis": analysis,
            "f_hz": number("f_hz"),
            "t_s": t_s,
            "t_stop": number("t_stop"),
            "derive_metric": metric or None,
        }
        if analysis == "ac" and not ask["f_hz"] and not re.search(r"(?im)^[ \t]*\.ac\b", cir_body):
            raise ValueError("An AC analysis needs a frequency: give f_hz.")
        plan = (
            _tran_plan(cir_body, t_s=t_s, t_stop=ask["t_stop"], derive_metric=metric)
            if analysis == "tran"
            else None
        )
        body = _ensure_control_block(cir_body, probe=probe, **ask)
    except ValueError as exc:
        return failed(str(exc))
    if not spice_available():
        st = simulator_status()
        return failed(st.get("reason") or "ngspice/PySpice not available", simulator_skip=True)
    (run_dir / "spice_run.cir").write_text(body, encoding="utf-8")

    if _ngspice_executable() is None:
        return run_ltspice_netlist(body, run_dir, problem, probe=probe, analysis=analysis)

    def missing(output: str) -> dict[str, Any]:
        if ".control" in cir_body.lower():
            return failed("The netlist has its own .control block. Remove it, and Arc will run the analysis itself.")
        if analysis == "ac" and not ask["f_hz"] and "_arc_out" in output:
            return failed("The AC sweep has more than one frequency. Say which one to read with f_hz.")
        return failed(f"ngspice has no result for {probe}. Check the name of the node.", detail=output[-500:])

    unit = _probe_unit(probe)
    vectors: dict[str, list[tuple[float, float]]] = {}
    one_run = plan is not None and bool(problem.get("one_run")) and ".control" not in cir_body.lower()
    if one_run:
        assert plan is not None
        got = _one_tran(cir_body, plan, probe, problem.get("overtaken"))
        if isinstance(got, str):
            return failed(got)
        vectors = got
        output = ""
    else:
        output, error = _run_ngspice(body)
        error = error or _ngspice_error(output, analysis)
        if error:
            return failed(error, detail=output[-500:])
    out: dict[str, Any] = {"ok": True, "tool": "ngspice", "unchecked": False, "value": None, "probe": probe, "unit": unit}
    if plan is None:
        out["value"] = _parse_print_voltage(output, "_arc_out")
        if out["value"] is None:
            return missing(output)
    elif one_run:
        measured = _measure_series(vectors["_arc_out"], metric, t_s, plan["stop"])
        if isinstance(measured, str):
            return failed(measured)
        out["value"], series = measured
        out["time_step_s"] = plan["step"] / 2.0
        out["unchecked"] = True
        out["unchecked_reason"] = "One run, so that the page can follow each change. No second run tested the time step."
    else:
        found = _measure_tran(output, metric, t_s, plan["stop"])
        step = plan["step"]
        for _ in range(_STEP_HALVINGS):
            if isinstance(found, str):
                return missing(output) if found == "missing" else failed(found)
            step /= 2.0
            finer_deck = _ensure_control_block(cir_body, probe=probe, step=step, **ask)
            output, error = _run_ngspice(finer_deck)
            error = error or _ngspice_error(output, analysis)
            if error:
                return failed(error, detail=output[-500:])
            finer = _measure_tran(output, metric, t_s, plan["stop"])
            if isinstance(finer, str):
                return failed(finer)
            height = max(abs(v) for _, v in finer[1])
            agreed = all(
                abs(a - b) <= _STEP_AGREEMENT * height
                for a, b in ((found[0], finer[0]), (found[1][-1][1], finer[1][-1][1]))
            )
            found = finer
            if agreed:
                (run_dir / "spice_run.cir").write_text(finer_deck, encoding="utf-8")
                break
        else:
            return failed("The answer keeps changing as the time step gets smaller. Try a shorter time.")
        assert not isinstance(found, str)
        out["value"], series = found
        vectors = _parse_tran_all_vectors(output)
        out["time_step_s"] = step
    if plan is not None:
        if metric not in _PEAK_METRICS | _FINAL_METRICS:
            out["at_s"] = plan["stop"] if t_s is None else t_s
        if plan["from_rest"]:
            out["start"] = "The sources switch on at t = 0, from rest unless the netlist gives initial values."
    svg = _write_wave_svg(run_dir, out["value"], unit)
    out["paths"] = [svg] if svg else []
    if plan is None or metric not in _PEAK_METRICS | _FINAL_METRICS:
        return out
    t_peak_s = _refine_peak_time(series, _peak_index(series))
    out["t_peak_s"] = float(t_peak_s)
    final = _settled_value(series)
    # A 2% band around a final value of about zero means nothing.
    has_band = final is not None and abs(final) > 1e-3 * max(abs(v) for _, v in series)
    settling_s = _settling_2pct_last_entry(series, final) if has_band else None
    trace: dict[str, Any] = {
        "vc_trace_ms": [[t * 1000.0, v] for t, v in series],
        "t_Vc_peak_s": t_peak_s,
        "Vc_peak_V": out["value"],
        "final_V": final,
    }
    if settling_s is not None:
        out["settling_2pct_entry_s"] = trace["settling_2pct_entry_s"] = float(settling_s)
    out["trace"] = trace
    out["vectors"] = {
        name: [[t * 1000.0, v] for t, v in _downsample_series(rows)]
        for name, rows in vectors.items()
        if name != "_arc_out"
    }
    return out
