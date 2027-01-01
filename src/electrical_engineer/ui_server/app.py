"""Persistent UI HTTP server. Bind 127.0.0.1 only."""

from __future__ import annotations

import json
import logging
import mimetypes
import os
import re
import shutil
import tempfile
import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers, MutableHeaders

from electrical_engineer.runner.runs import UnsafePathError, clean_name, safe_join
from electrical_engineer.ui_server.run_again import register as register_run_again
from electrical_engineer.ui_server.run_again import rerun_info
from electrical_engineer.ui_server.run_figures import figure_files
from electrical_engineer.ui_server.solve_routes import register as register_solve

_LOG = logging.getLogger(__name__)

BIND_HOST = "127.0.0.1"
BIND_PORT = int(os.environ.get("EE_UI_PORT", os.environ.get("ARC_CAPTURE_PORT", "8765")))
_BODY_MAX = 20 * 1024 * 1024
_UPLOAD_MAX = 500 * 1024 * 1024  # a scanned book; streamed to disk
_UPLOAD_PATH = "/api/rag/upload"
_UPLOAD_SUFFIX = {".md", ".txt", ".pdf"}
_NO_FILE = "This file is no longer on this computer. Add it again."


_LOOPBACK = r"(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?"
_LOOPBACK_HOST = re.compile(_LOOPBACK, re.IGNORECASE)
_LOOPBACK_ORIGIN = re.compile(rf"https?://{_LOOPBACK}", re.IGNORECASE)


# Files from a run or project folder are shown as files: no script, no loading from elsewhere.
# Pictures in <img> and data read by the UI are not affected.
_FILE_POLICY = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:"


class BodyTooLarge(HTTPException):
    def __init__(self, limit: int) -> None:
        super().__init__(413, f"This is larger than {limit // 1024 // 1024} MB.")


class LocalOnly:
    """Answer this computer only, or only the site's own names when ``hosts`` is given (hosted).

    Host must be loopback, and so must Origin on a request that can change state. Clients that send
    no Origin (curl, httpx) pass. Plain ASGI, so SSE responses are not buffered.

    It also stops a request body at its size limit, before it is read, and gives every ``/api/``
    answer a policy that runs no script. A route that sets its own policy (course notes) keeps it.
    """

    def __init__(self, app, hosts: frozenset[str] | None = None) -> None:
        self.app = app
        self.hosts = hosts

    def _allowed_host(self, host: str) -> bool:
        if self.hosts is None:
            return bool(_LOOPBACK_HOST.fullmatch(host))
        return host.lower() in self.hosts

    def _allowed_origin(self, origin: str) -> bool:
        if self.hosts is None:
            return bool(_LOOPBACK_ORIGIN.fullmatch(origin))
        scheme, _, host = origin.lower().partition("://")
        return scheme in ("http", "https") and host in self.hosts

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] in ("http", "websocket"):
            headers = Headers(scope=scope)
            hosts, origins = headers.getlist("host"), headers.getlist("origin")
            error = None
            if len(hosts) != 1 or not self._allowed_host(hosts[0]):
                error = JSONResponse({"error": "host not allowed"}, status_code=400)
            elif scope.get("method") not in ("GET", "HEAD", "OPTIONS") and not all(
                self._allowed_origin(o) for o in origins
            ):
                error = JSONResponse({"error": "origin not allowed"}, status_code=403)
            limit = _UPLOAD_MAX if scope["path"] == _UPLOAD_PATH else _BODY_MAX
            size = headers.get("content-length", "")
            if error is None and size.isdecimal() and int(size) > limit:
                error = await _body_too_large(None, BodyTooLarge(limit))
            if error is not None:
                await error(scope, receive, send)
                return
            receive = _limited(receive, limit)
            if scope["path"].startswith("/api/"):
                send = _with_policy(send)
        await self.app(scope, receive, send)


async def _body_too_large(_request: Request | None, exc: BodyTooLarge) -> JSONResponse:
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


def _limited(receive, limit: int):
    seen = 0

    async def counted():
        nonlocal seen
        message = await receive()
        seen += len(message.get("body") or b"")
        if seen > limit:
            raise BodyTooLarge(limit)
        return message

    return counted


def _with_policy(send):
    async def wrapped(message) -> None:
        if message["type"] == "http.response.start":
            headers = MutableHeaders(scope=message)
            headers["X-Content-Type-Options"] = "nosniff"
            # The browser's PDF viewer does not open in a sandbox, and a PDF is not a page.
            if headers.get("content-type") != "application/pdf":
                headers.setdefault("Content-Security-Policy", _FILE_POLICY)
        await send(message)

    return wrapped


def ui_page_url(run_id: str | None = None) -> str:
    base = f"http://{BIND_HOST}:{BIND_PORT}/"
    if not run_id:
        return base
    return f"{base}?run={run_id}"


_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
    b"\x00\x01\x01\x00\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)
_SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='1' height='1'></svg>"


def _repo_root() -> Path:
    from electrical_engineer.paths import checkout_root, install_root

    return checkout_root() or install_root()


def _icon_path() -> Path | None:
    from electrical_engineer.paths import ui_dist_dir

    here = _repo_root()
    for cand in (
        ui_dist_dir() / "arc-icon.png",
        here / "ui" / "dist" / "arc-icon.png",
        here / "ui" / "public" / "arc-icon.png",
        here / "assets" / "brand" / "arc-icon.png",
    ):
        if cand.is_file():
            return cand
    return None


def _read_json(path: Path) -> dict:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _read_json_file(path: Path) -> dict | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


def _unchecked(evid: dict) -> bool:
    """Only a run that says it was checked is verified. A run with no record is not."""
    return evid.get("unchecked") is not False


def _opaque_title(title: str, folder_name: str) -> bool:
    text = (title or "").strip()
    if not text or text == folder_name:
        return True
    if text.startswith("cs-") and len(text) <= 16:
        return True
    return "-" in text and " " not in text and text.lower() == text


def _human_run_title(folder: Path, evid: dict) -> str:
    from electrical_engineer.circuit.title import run_headline, run_title, title_with_value

    problem = _read_json(folder / "problem.json")
    recipe_id = str(evid.get("recipe_id") or problem.get("recipe_id") or "")

    if problem:
        stable = run_title(recipe_id or "solve-circuit-problem", problem)
        if stable and not _opaque_title(stable, folder.name):
            return stable
    if (folder / "lab_meta.json").is_file() or str(problem.get("kind") or "") == "series_rlc":
        label = run_title(recipe_id or "simulate-circuit", problem)
        return label or "Series RLC step"
    saved = (evid.get("quantity"), evid.get("unit"))
    headline = run_headline(recipe_id, problem, evid.get("value"), _unchecked(evid), *saved)
    if headline:
        return headline
    title = str(evid.get("title") or "").strip()
    if title and not _opaque_title(title, folder.name):
        return title
    if problem:
        derived = run_title(recipe_id or "solve-circuit-problem", problem)
        if derived and not _opaque_title(derived, folder.name):
            return derived
    diagram = _read_json(folder / "control_diagram.json")
    if isinstance(diagram.get("title"), str) and diagram["title"].strip():
        return str(diagram["title"]).strip()
    if folder.name.startswith("cs-"):
        return "PID on DC motor"
    val = evid.get("value")
    if recipe_id:
        return title_with_value(recipe_id, problem, val, _unchecked(evid), *saved)
    return "Untitled run"


_SUBJECTS = {
    "circuits": "Circuits",
    "control": "Control",
    "electronics": "Electronics",
    "em": "Electromagnetics",
    "machines": "Machines",
    "maths": "Maths",
    "measurements": "Measurements",
    "power": "Power",
    "power_electronics": "Power electronics",
    "signals": "Signals",
}


def _subject_tag(recipe_id: str, folder_name: str, packs: dict[str, str] | None = None) -> str:
    """The subject folder the workflow lives in, not a guess from its name."""
    from electrical_engineer.catalog import recipe_packs

    pack = (recipe_packs() if packs is None else packs).get(recipe_id) if recipe_id else None
    if pack in _SUBJECTS:
        return _SUBJECTS[pack]
    if folder_name.startswith("cs-"):
        return "Control"
    return "Circuits" if recipe_id == "photo-to-netlist" else "General"


def _dedupe_run_items(items: list[dict]) -> list[dict]:
    """Keep the newest run per display title (Recent / Continue / Problems)."""
    best: dict[str, dict] = {}
    for item in items:
        key = str(item.get("display_title") or item.get("title") or item.get("id") or "").strip().lower()
        if not key:
            continue
        prev = best.get(key)
        if prev is None or float(item.get("modified_at") or 0) > float(prev.get("modified_at") or 0):
            best[key] = item
    return sorted(best.values(), key=lambda x: -float(x.get("modified_at") or 0))


def _relative_time_label(folder: Path, evid: dict) -> str:
    import time

    raw = evid.get("updated_at_ms")
    try:
        ts = float(raw) / 1000.0 if raw is not None else folder.stat().st_mtime
    except (OSError, TypeError, ValueError):
        return ""
    delta = max(0, int(time.time() - ts))
    if delta < 60:
        return "just now"
    if delta < 3600:
        return f"{delta // 60}m ago"
    if delta < 86400:
        return f"{delta // 3600}h ago"
    return f"{delta // 86400}d ago"


def _run_list_hidden(folder: Path) -> bool:
    name = folder.name
    if name.startswith(("_", "unmatched")):
        return True
    evid = _read_json(folder / "evidentiary.json") or _read_json(folder / "summary.json")
    if not evid and not any((folder / f).is_file() for f in ("problem.json", "graph.json", "control_diagram.json", "lab_meta.json")):
        return True  # it stopped before it had anything to show
    title = str(evid.get("title") or "").strip()
    recipe = str(evid.get("recipe_id") or "")
    if name.startswith("cs-") and (not title or title == name):
        return True
    low = (title or name).lower()
    if low.startswith("unmatched") or "scratch" in low or "scratch" in name.lower():
        return True
    return recipe == "unmatched-cosolver"


def _is_sample_run(folder: Path) -> bool:
    return (folder / "sample.json").is_file()


def _mark_sample_run(folder: Path) -> None:
    try:
        (folder / "sample.json").write_text('{"sample":true}\n', encoding="utf-8")
    except OSError as exc:
        _LOG.warning("could not mark sample run %s: %s", folder, exc)


def _run_list_item(folder: Path, packs: dict[str, str] | None = None) -> dict:
    evid = _read_json(folder / "evidentiary.json") or _read_json(folder / "summary.json")
    name = folder.name
    try:
        modified_at = folder.stat().st_mtime
    except OSError:
        modified_at = 0.0
    recipe_id = str(evid.get("recipe_id") or "")
    display_title = _human_run_title(folder, evid)
    return {
        "id": name,
        "title": display_title,
        "display_title": display_title,
        "subject": _subject_tag(recipe_id, name, packs),
        "relative_time": _relative_time_label(folder, evid),
        "unchecked": _unchecked(evid),
        "recipe_id": recipe_id,
        "modified_at": modified_at,
        "is_studio_session": name.startswith("cs-"),
        "sample": _is_sample_run(folder),
        "has_diagram": (folder / "diagram.json").is_file(),
    }


def _visible_run_dirs(runs_dir: Path) -> list[Path]:
    if not runs_dir.is_dir():
        return []
    return [p for p in sorted(runs_dir.iterdir()) if p.is_dir() and not _run_list_hidden(p)]


def _seed_disabled() -> bool:
    return os.environ.get("EE_NO_SEED", "") in {"1", "true", "TRUE"}


def seed_sample_runs(cwd: Path, runs_dir: Path) -> int:
    """Execute curated UI examples into runs_dir; mark each with sample.json. Returns count seeded."""
    from electrical_engineer.runner.execute import execute

    runs_dir.mkdir(parents=True, exist_ok=True)
    seeded = 0
    engine_examples = [ex for ex in _UI_EXAMPLES if not str(ex.get("recipe_id", "")).startswith("solve-")]
    for ex in engine_examples[:4]:
        try:
            out = execute(str(ex["recipe_id"]), cwd=cwd, run_root=runs_dir.parent, problem=dict(ex["problem"]))
            rid = out.get("run_id")
            if not rid:
                continue
            folder = runs_dir / str(rid)
            if folder.is_dir():
                _mark_sample_run(folder)
                seeded += 1
        except Exception as exc:  # noqa: BLE001
            _LOG.warning("sample seed skipped for %s: %s", ex.get("id"), exc)
    return seeded


def clear_sample_runs(runs_dir: Path) -> int:
    """Delete runs that carry sample.json. Returns count removed."""
    removed = 0
    if not runs_dir.is_dir():
        return 0
    for folder in list(runs_dir.iterdir()):
        if folder.is_dir() and _is_sample_run(folder):
            shutil.rmtree(folder, ignore_errors=True)
            removed += 1
    return removed


def _golden_thumb(rel: str) -> str:
    return f"/api/visual-kit/golden/{rel}"


_RLC_CIR = """* series rlc step
V1 1 0 DC 10
R1 1 2 10
L1 2 3 10m
C1 3 0 100u
.tran 50u 20m
.end
"""

_UI_EXAMPLES = (
    {
        "id": "divider",
        "title": "Voltage divider",
        "caption": "Find Vout for 10 V into 1 kΩ / 1 kΩ",
        "subject": "Circuits",
        "thumbnail": _golden_thumb("circuits/schematic.divider.png"),
        "recipe_id": "solve-circuit-problem",
        "problem": {"kind": "voltage_divider", "vin": 10, "r1": 1000, "r2": 1000},
    },
    {
        "id": "rlc-step",
        "title": "Series RLC step",
        "caption": "Underdamped capacitor voltage after a 10 V step",
        "subject": "Circuits",
        "thumbnail": _golden_thumb("circuits/schematic.rlc_series.png"),
        "recipe_id": "series-rlc-transient",
        "problem": {
            "kind": "series_rlc",
            "vin": 10,
            "v_step": 10,
            "r_ohm": 10,
            "l_h": 0.01,
            "c_f": 100e-6,
            "probe_node": 3,
            "analysis": "tran",
            "t_s": 0.003628,
            "probe": "v(3)",
            "tol": 0.15,
            "prompt": "Series RLC step",
            "cir": _RLC_CIR,
        },
    },
    {
        "id": "rlc-bad-derive",
        "title": "Arc catches a wrong answer",
        "caption": "Agent uses forward Euler — lab ngspice disagrees",
        "subject": "Circuits",
        "thumbnail": _golden_thumb("circuits/schematic.rlc_series.png"),
        "recipe_id": "series-rlc-transient",
        "problem": {
            "kind": "series_rlc",
            "vin": 10,
            "v_step": 10,
            "r_ohm": 10,
            "l_h": 0.01,
            "c_f": 100e-6,
            "probe_node": 3,
            "analysis": "tran",
            "t_s": 0.003628,
            "probe": "v(3)",
            "tol": 0.02,
            "derive_bug": "forward_euler",
            "allow_template_fallback": True,
            "prompt": "Arc catches a wrong answer",
            "cir": _RLC_CIR,
        },
    },
    {
        "id": "control-step",
        "title": "First-order step",
        "caption": "Step response for 1/(s+1)",
        "subject": "Control",
        "thumbnail": _golden_thumb("control/control.step.png"),
        "recipe_id": "solve-control-problem",
        "problem": {"tf": "1/(s+1)", "prompt": "First-order step"},
    },
    {
        "id": "digital-stable",
        "title": "Digital loop",
        "caption": "Discrete pole inside the unit circle",
        "subject": "Control",
        "thumbnail": _golden_thumb("control/control.nyquist.png"),
        "recipe_id": "solve-digital-control-problem",
        "problem": {"num": [0.1], "den": [1.0, -0.5], "ts": 0.01, "prompt": "Digital loop"},
    },
    {
        "id": "smib-swing",
        "title": "Generator swing after a fault",
        "caption": "Equal-area swing after a cleared fault",
        "subject": "Power",
        "thumbnail": _golden_thumb("swing/power.swing_equal_area.png"),
        "recipe_id": "smib-swing-study",
        "problem": {
            "h_mj_mva": 5.0,
            "f0_hz": 50.0,
            "pm_pu": 0.9,
            "pmax_pre_pu": 2.0,
            "pmax_fault_pu": 0.5,
            "pmax_post_pu": 1.5,
            "prompt": "Generator swing after a fault",
        },
    },
    {
        "id": "lg-fault",
        "title": "Line-to-ground fault",
        "caption": "Single line-to-ground fault from the sequence network",
        "subject": "Power",
        "thumbnail": _golden_thumb("oneline/power.oneline_bus.png"),
        "recipe_id": "simulate-power-fault",
        "problem": {
            "fault_type": "LG",
            "z1_pu": 0.1,
            "z2_pu": 0.1,
            "z0_pu": 0.3,
            "prompt": "Line-to-ground fault",
        },
    },
    {
        "id": "ed-dispatch",
        "title": "Economic dispatch",
        "caption": "Lambda iteration for a 500 MW load",
        "subject": "Power",
        "thumbnail": _golden_thumb("ed/power.dispatch_curve.png"),
        "recipe_id": "ed-lambda-study",
        "problem": {
            "PD": 500,
            "a": [500, 400, 200],
            "b": [5.3, 5.5, 5.8],
            "c": [0.004, 0.006, 0.009],
            "pmin": [50, 30, 20],
            "pmax": [300, 150, 120],
            "prompt": "Economic dispatch",
        },
    },
    {
        "id": "buck-ccm",
        "title": "Buck converter",
        "caption": "CCM duty for 12 V down to 5 V",
        "subject": "Power electronics",
        "thumbnail": _golden_thumb("circuits/waveform.phasor.png"),
        "recipe_id": "study-power-electronics-v2",
        "problem": {
            "solver": "ccm_buck",
            "vin": 12,
            "vout": 5,
            "l": 47e-6,
            "c": 100e-6,
            "fs": 100e3,
            "ripple_pct": 30,
            "i_out": 1.0,
            "prompt": "Buck converter",
        },
    },
    {
        "id": "dc-drive",
        "title": "DC drive speed",
        "caption": "Steady speed for an armature drive with load torque",
        "subject": "Machines",
        "thumbnail": _golden_thumb("control/control.step.png"),
        "recipe_id": "solve-drives-problem",
        "problem": {
            "kind": "dc",
            "v_dc": 120,
            "ra_ohm": 1,
            "k_torque": 0.5,
            "t_load_nm": 5,
            "prompt": "DC drive speed",
        },
    },
    {
        "id": "boost-ccm",
        "title": "Boost converter",
        "caption": "CCM boost, 12 V in, duty 0.5",
        "subject": "Power electronics",
        "thumbnail": _golden_thumb("circuits/schematic.rlc_series.png"),
        "recipe_id": "boost-converter-study",
        "problem": {
            "vin": 12,
            "d": 0.5,
            "l": 0.0001,
            "c": 0.00001,
            "fs": 100000,
            "r": 10,
            "expected": 24,
            "tol": 1e-3,
            "prompt": "Boost converter CCM",
        },
    },
    {
        "id": "rectifier-3ph",
        "title": "Three-phase rectifier",
        "caption": "DC output for 415 V line, α = 45°",
        "subject": "Power electronics",
        "thumbnail": _golden_thumb("circuits/waveform.phasor.png"),
        "recipe_id": "rectifier-3ph-study",
        "problem": {
            "v_ll_rms": 415,
            "alpha_deg": 45,
            "topology": "full",
            "io_a": 0,
            "ls_h": 0,
            "f_hz": 50,
            "prompt": "Three-phase rectifier",
        },
    },
    {
        "id": "idmt-relay",
        "title": "Relay operating time",
        "caption": "Operating time for a standard inverse curve",
        "subject": "Power",
        "thumbnail": _golden_thumb("oneline/power.oneline_bus.png"),
        "recipe_id": "idmt-relay-study",
        "problem": {
            "i_fault_a": 1000,
            "ct_primary_a": 100,
            "ct_secondary_a": 1,
            "plug_setting": 1.0,
            "tms": 1,
            "curve": "standard",
            "prompt": "Relay operating time",
        },
    },
    {
        "id": "lead-design",
        "title": "Lead compensator",
        "caption": "Lead network for a 45° phase margin target",
        "subject": "Control",
        "thumbnail": _golden_thumb("control/control.step.png"),
        "recipe_id": "lead-compensator-design-study",
        "problem": {
            "num": [1],
            "den": [1, 1, 0],
            "kv_target": 10,
            "pm_target_deg": 45,
            "epsilon_deg": 8,
            "prompt": "Lead compensator design",
        },
    },
    {
        "id": "fourier-square",
        "title": "Fourier series",
        "caption": "Fundamental amplitude of a square wave",
        "subject": "Signals",
        "thumbnail": _golden_thumb("circuits/waveform.phasor.png"),
        "recipe_id": "fourier-series-study",
        "problem": {
            "waveform": "square",
            "amplitude": 1,
            "f0_hz": 50,
            "n_harmonics": 9,
            "prompt": "Fourier square wave",
        },
    },
    {
        "id": "opamp-inverting",
        "title": "Inverting op-amp",
        "caption": "Gain for 1 kΩ / 10 kΩ feedback",
        "subject": "Electronics",
        "thumbnail": _golden_thumb("circuits/schematic.divider.png"),
        "recipe_id": "opamp-amplifier-study",
        "problem": {
            "config": "inverting",
            "vin": [1],
            "rf": 10000,
            "r1": 1000,
            "prompt": "Inverting op-amp gain",
        },
    },
    {
        "id": "wheatstone",
        "title": "Wheatstone bridge",
        "caption": "Unknown leg for balance with known arms",
        "subject": "Measurements",
        "thumbnail": _golden_thumb("circuits/schematic.divider.png"),
        "recipe_id": "bridge-balance-study",
        "problem": {
            "bridge": "wheatstone",
            "r1": 100,
            "r2": 200,
            "r3": 50,
            "prompt": "Wheatstone bridge balance",
        },
    },
    {
        "id": "line-params",
        "title": "Line parameters",
        "caption": "Inductance per metre for an equilateral spacing",
        "subject": "Electromagnetics",
        "thumbnail": _golden_thumb("circuits/waveform.phasor.png"),
        "recipe_id": "line-parameters-study",
        "problem": {
            "config": "three_phase_equilateral",
            "r_m": 0.01,
            "d_m": 2,
            "f_hz": 50,
            "prompt": "Transmission line inductance",
        },
    },
)

_NODE_ROLE = {
    "retrieve": "Look up a reference",
    "solve": "Draft the solution",
    "web": "Check the write-up",
    "check": "Numeric check",
    "trap": "Trap check",
    "label": "Verdict",
    "summary": "Save the run",
    "swing": "Generator swing engine",
    "ctrl": "Step and Bode",
    "exam": "Exam solver",
    "dig": "Discrete-time check",
    "drive": "Drive steady state",
    "flow": "Load flow and fault",
    "ed": "Lambda dispatch",
    "prot": "Protection study",
    "spice": "Circuit simulation",
    "load": "Load the netlist",
    "derive": "Derive the circuit",
    "base": "Per-unit base",
}


def _work_steps(run_dir: Path) -> list[dict]:
    from electrical_engineer.ui_server.work_steps import work_steps

    return work_steps(run_dir)


_SUBJECT_RECIPE: dict[str, str] = {
    "circuits": "solve-circuit-problem",
    "signals": "solve-signals-problem",
    "electronics": "solve-electronics-problem",
    "machines": "solve-machines-problem",
    "power": "solve-power-problem",
    "control": "solve-control-problem",
    "power_electronics": "solve-power-electronics-problem",
    "measurements": "solve-measurements-problem",
    "em": "solve-em-problem",
    "maths": "solve-maths-for-ee",
}


def _recipe_from_prompt(prompt: str, subject: str) -> tuple[str, dict]:
    """Pick the recipe. Never supply numbers here: they would answer another problem."""
    text = (prompt or "").strip().lower()
    subj = (subject or "circuits").strip().lower()
    if "bode" in text or "transfer" in text:
        return "solve-control-problem", {"prompt": prompt}
    if "swing" in text:
        return "smib-swing-study", {"prompt": prompt}
    if "divider" in text or "vout" in text:
        return "solve-circuit-problem", {"kind": "voltage_divider", "prompt": prompt}
    if "motor" in text or "drive" in text:
        return "solve-drives-problem", {"kind": "dc", "prompt": prompt}
    return _SUBJECT_RECIPE.get(subj, "solve-circuit-problem"), {"prompt": prompt}


def _safe_book_id(raw: str | None) -> str:
    text = "".join(ch if ch.isalnum() or ch in "._-" else "-" for ch in str(raw or "").strip())
    return clean_name(text[:80].strip("-.") or "unknown")


def _rag_tags(
    book_id: str | None,
    chapter_id: str | None,
    folder_tag: str | None,
    domain_tag: str | None,
    licence_tag: str | None,
) -> dict:
    return {
        "book_id": _safe_book_id(book_id) if book_id else None,
        "chapter_id": chapter_id or None,
        "folder_tag": folder_tag or None,
        "domain_tag": domain_tag or None,
        "licence_tag": licence_tag or None,
    }


def create_app(root: Path | None = None, *, hosts: frozenset[str] | None = None) -> FastAPI:
    """The app for one folder. ``hosts`` is given only by the hosted server (ui_server/hosted.py)."""
    from electrical_engineer.runner.runs import project_root

    root = root or project_root()  # where execute() writes, also when started from a subfolder
    from electrical_engineer.visual_kit.mpl_threads import install_matplotlib_lock

    # Seeding renders figures on a background thread while requests render plots.
    install_matplotlib_lock()
    app = FastAPI()
    app.add_middleware(LocalOnly, hosts=hosts)
    app.add_exception_handler(BodyTooLarge, _body_too_large)

    @app.exception_handler(UnsafePathError)
    async def _unsafe_path(_request: Request, exc: UnsafePathError) -> JSONResponse:
        return JSONResponse({"error": str(exc)}, status_code=400)

    runs = (root or Path.cwd()) / "runs"
    cwd = root or Path.cwd()
    seed_state = {"active": False}
    from electrical_engineer.ui_server.json_body import JsonBodyRoute

    app.router.route_class = JsonBodyRoute

    def _start_seed_if_needed() -> None:
        if _seed_disabled() or seed_state["active"]:
            return
        if _visible_run_dirs(runs):
            return
        seed_state["active"] = True

        def _worker() -> None:
            try:
                seed_sample_runs(cwd, runs)
            finally:
                seed_state["active"] = False

        threading.Thread(target=_worker, name="arc-ui-seed", daemon=True).start()

    _start_seed_if_needed()

    def _load_solvers() -> None:
        """Arc answers at once, and the slow libraries load behind it, so the first solve need not wait for them."""

        from importlib.util import find_spec

        def _worker() -> None:
            import scipy.integrate
            import scipy.signal  # noqa: F401

            if find_spec("control"):
                import control  # noqa: F401
                import matplotlib.pyplot  # noqa: F401

        threading.Thread(target=_worker, name="arc-ui-warm", daemon=True).start()

    app.router.add_event_handler("startup", _load_solvers)

    @app.get("/arc-icon.png", response_model=None)
    def brand_icon() -> FileResponse | Response:
        path = _icon_path()
        if path is not None:
            return FileResponse(path, media_type="image/png")
        return Response(_PNG, media_type="image/png")

    @app.get("/api/health")
    def health() -> dict:
        return {"bind": BIND_HOST, "ok": True, "hosted": hosts is not None}

    @app.get("/api/engines")
    def engines_status() -> dict:
        from importlib.util import find_spec

        from electrical_engineer import __version__
        from electrical_engineer.engines.spice_runner import simulator_status

        # Circuits run through ngspice or LTspice; having PySpice alone simulates nothing.
        spice = simulator_status()

        def probe(label: str, module: str | None = None, *, detail: str = "") -> dict:
            if module is None:
                return {"name": label, "available": False, "detail": detail or "via Arc, not installed"}
            # Looked up, not loaded: loading pandapower takes seconds, and Home asks for this list.
            if find_spec(module) is not None:
                return {"name": label, "available": True, "detail": ""}
            return {"name": label, "available": False, "detail": detail or "Not installed"}

        rows = [
            {"name": "Numeric (algebraic checks)", "available": True, "detail": ""},
            {
                "name": "SPICE (LTspice)" if spice["backend"] == "ltspice" else "SPICE (ngspice)",
                "available": spice["available"],
                "detail": spice["reason"] or "",
            },
            probe("python-control", "control"),
            probe("pandapower", "pandapower"),
            {**probe("MATLAB engine", detail="via Arc, not installed"), "optional": True},
            {**probe("Simulink engine", detail="via Arc, not installed"), "optional": True},
        ]
        return {"engines": rows, "version": __version__}

    @app.get("/api/runs")
    def list_runs() -> dict:
        from electrical_engineer.catalog import recipe_packs

        items = []
        if runs.is_dir():
            packs = recipe_packs()
            items = [
                _run_list_item(p, packs)
                for p in sorted(runs.iterdir())
                if p.is_dir() and not _run_list_hidden(p)
            ]
        items.sort(key=lambda row: -float(row.get("modified_at") or 0))
        return {"runs": items, "seeding": bool(seed_state["active"])}

    @app.delete("/api/runs/samples")
    def delete_samples() -> dict:
        n = clear_sample_runs(runs)
        return {"removed": n}

    @app.post("/api/runs/samples")
    def reseed_samples() -> dict:
        if seed_state["active"]:
            return JSONResponse({"error": "seeding already running"}, status_code=409)
        seed_state["active"] = True
        try:
            n = seed_sample_runs(cwd, runs)
        finally:
            seed_state["active"] = False
        return {"seeded": n}

    @app.get("/api/examples")
    def list_examples() -> dict:
        from electrical_engineer.catalog import pack_for_recipe

        rows: list[dict] = []
        for ex in _UI_EXAMPLES:
            if str(ex.get("recipe_id", "")).startswith("solve-"):
                continue
            row = {k: ex[k] for k in ex if k != "problem"}
            pack = pack_for_recipe(str(ex["recipe_id"]), cwd)
            if pack:
                row["pack"] = pack
            rows.append(row)
        return {"examples": rows}

    @app.get("/api/reference")
    def reference_search(q: str = "", limit: int = 20) -> dict:
        from electrical_engineer.reference.catalog import list_domains, search_records

        domains = list_domains()
        hits = search_records(q, limit=max(1, min(limit, 50))) if q.strip() else []
        return {
            "domains": [{"id": k, "count": v} for k, v in sorted(domains.items())],
            "results": hits,
            "query": q,
        }

    @app.get("/api/reference/{record_id}")
    def reference_get(record_id: str) -> dict:
        from electrical_engineer.reference.catalog import get_record

        rec = get_record(record_id)
        if rec is None:
            return JSONResponse({"error": "missing"}, status_code=404)
        return {"record": rec}

    @app.get("/api/capabilities")
    def capabilities() -> dict:
        from electrical_engineer.catalog import list_workflow_ids, pack_recipe_counts

        return {"packs": pack_recipe_counts(cwd), "recipe_total": len(list_workflow_ids(cwd))}

    @app.post("/api/problems")
    async def create_problem(request: Request) -> dict:
        from electrical_engineer.runner.execute import execute

        try:
            body = await request.json()
        except json.JSONDecodeError:
            return JSONResponse({"error": "invalid json"}, status_code=400)
        prompt = str(body.get("prompt") or "").strip()
        if not prompt:
            return JSONResponse({"error": "prompt required"}, status_code=400)
        subject = str(body.get("subject") or "circuits")
        recipe_id, problem = _recipe_from_prompt(prompt, subject)
        try:
            # Off the event loop: a slow solve must not freeze every other page.
            out = await run_in_threadpool(execute, str(recipe_id), cwd=cwd, run_root=runs.parent, problem=problem)
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"error": "run failed", "detail": str(exc)}, status_code=500)
        return {
            "run_id": out.get("run_id"),
            "recipe_id": recipe_id,
            "unchecked": bool((out.get("summary") or {}).get("unchecked")),
            "message": (out.get("summary") or {}).get("message"),
        }

    @app.post("/api/examples/{example_id}/run")
    def run_example(example_id: str) -> dict:
        from electrical_engineer.runner.execute import execute

        match = next((ex for ex in _UI_EXAMPLES if ex["id"] == example_id), None)
        if match is None:
            return JSONResponse({"error": "unknown example"}, status_code=404)
        try:
            out = execute(str(match["recipe_id"]), cwd=cwd, run_root=runs.parent, problem=dict(match["problem"]))
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"error": "run failed", "detail": str(exc)}, status_code=500)
        return {"run_id": out.get("run_id"), "unchecked": bool((out.get("summary") or {}).get("unchecked"))}

    register_run_again(app, cwd, runs)
    register_solve(app, runs, cwd)

    @app.get("/api/runs/{run_id}")
    def run_detail(run_id: str) -> dict:
        from electrical_engineer.catalog import list_workflow_ids
        from electrical_engineer.visual_kit.diagram_spec import saved_diagram

        d = safe_join(runs, run_id)
        summary = d / "evidentiary.json"
        if not summary.is_file():
            summary = d / "summary.json"
        if not summary.is_file():
            return JSONResponse({"error": "missing", "state": "failed"}, status_code=404)
        evid_text = summary.read_text(encoding="utf-8")
        evid_obj = _read_json(summary)
        argument = (d / "argument.md").read_text(encoding="utf-8") if (d / "argument.md").is_file() else ""
        plan = (d / "plan.md").read_text(encoding="utf-8") if (d / "plan.md").is_file() else ""
        observation = (d / "observation.json").read_text(encoding="utf-8") if (d / "observation.json").is_file() else "{}"
        obs_obj = _read_json(d / "observation.json")
        observation_excerpt = {
            "unchecked_reason": obs_obj.get("unchecked_reason"),
            "capabilities": obs_obj.get("capabilities") or [],
            "providers": obs_obj.get("providers") or [],
            "retrieve_empty": bool((obs_obj.get("retrieve") or {}).get("empty")),
            "unchecked": _unchecked(evid_obj),
            "token": evid_obj.get("token"),
        }
        trace_excerpt: list[dict] = []
        activity_feed: list[dict] = []
        trace_path = d / "trace.jsonl"
        if trace_path.is_file():
            lines = [ln for ln in trace_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
            for ln in lines[-40:]:
                try:
                    ev = json.loads(ln)
                except json.JSONDecodeError:
                    continue
                if isinstance(ev, dict):
                    attrs = ev.get("attrs") or {}
                    node_id = attrs.get("node_id")
                    trace_excerpt.append(
                        {
                            "name": ev.get("name"),
                            "duration_ms": ev.get("duration_ms"),
                            "node_id": node_id,
                            "activity": attrs.get("activity") or _NODE_ROLE.get(str(node_id or ""), ""),
                            "ok": attrs.get("ok"),
                            "unchecked": attrs.get("unchecked"),
                        }
                    )
                    if ev.get("name") == "node.end":
                        activity_feed.append(
                            {
                                "node": node_id,
                                "role": _NODE_ROLE.get(str(node_id or ""), str(node_id or "step")),
                                "ok": attrs.get("ok"),
                                "unchecked": bool(attrs.get("unchecked")),
                                "duration_ms": ev.get("duration_ms"),
                            }
                        )
        waiting = (d / "draft.cir").is_file() and not (d / "confirmed.json").is_file()
        state = "waiting-human" if waiting else "done"
        graph = _read_json(d / "graph.json")
        control_diagram = _read_json(d / "control_diagram.json")
        problem = _read_json(d / "problem.json")
        diagram = saved_diagram(d, str(evid_obj.get("recipe_id") or ""), problem)
        try:
            modified_at = d.stat().st_mtime
        except OSError:
            modified_at = 0.0
        web_sources = _read_json(d / "evidence" / "web_sources.json")
        similar_probs = _read_json(d / "evidence" / "similar_problems.json")
        answer_cited = (
            (d / "evidence" / "answer_cited.md").read_text(encoding="utf-8")
            if (d / "evidence" / "answer_cited.md").is_file()
            else ""
        )
        wv = evid_obj.get("web_verification") or {}
        source_chips = []
        for c in web_sources.get("citations") or evid_obj.get("citations") or []:
            if not isinstance(c, dict):
                continue
            source_chips.append(
                {
                    "id": c.get("citation_id"),
                    "domain": c.get("domain"),
                    "title": c.get("title") or c.get("url"),
                    "url": c.get("url"),
                }
            )
        disagreement = wv.get("disagreement_banner") or evid_obj.get("disagreement_banner")
        lab_meta_obj = _read_json(d / "lab_meta.json")
        lab_verify = _read_json(d / "lab_verify.json")
        if lab_verify and lab_meta_obj:
            from electrical_engineer.collab.lab_verify import attach_verify_freshness

            lab_verify = attach_verify_freshness(lab_verify, lab_meta_obj, run_dir=d) or lab_verify
        if lab_verify.get("disagreement_banner") and not disagreement:
            disagreement = lab_verify.get("disagreement_banner")
        if lab_verify and not lab_verify.get("simulate"):
            sim_nest = _read_json_file(d / "lab_simulate.json")
            if sim_nest:
                lab_verify = {**lab_verify, "simulate": sim_nest}
        lab = None
        if lab_meta_obj:
            lab = {
                **lab_meta_obj,
                "ui_url": lab_meta_obj.get("ui_url"),
            }
        return {
            "id": run_id,
            "title": _human_run_title(d, evid_obj),
            "problem": problem,
            "rerun": rerun_info(d, set(list_workflow_ids(cwd))),
            "modified_at": modified_at,
            "summary": evid_text,
            "evidentiary": evid_text,
            "argument": argument or answer_cited,
            "answer_markdown": evid_obj.get("answer_markdown") or answer_cited or None,
            "web_verification": wv or None,
            "web_sources": web_sources or None,
            "similar_problems": similar_probs or None,
            "source_chips": source_chips,
            "disagreement_banner": disagreement,
            "lab": lab,
            "lab_verify": lab_verify or None,
            "plan": plan,
            "observation": observation,
            "observation_excerpt": observation_excerpt,
            "trace_excerpt": trace_excerpt,
            "graph": graph,
            "control_diagram": control_diagram,
            "diagram": diagram,
            "figure_files": figure_files(d, problem),
            "work_steps": _work_steps(d),
            "circuit_derive": _read_json_file(d / "circuit_derive.json"),
            "rlc_transient": _read_json_file(d / "rlc_transient.json"),
            "lab_simulate": _read_json_file(d / "lab_simulate.json"),
            "activity_feed": activity_feed,
            "state": state,
        }

    @app.get("/api/runs/{run_id}/artifact.svg")
    def artifact_svg(run_id: str) -> Response:
        d = safe_join(runs, run_id)
        named = d / "artifact.svg"
        if named.is_file():
            return Response(named.read_text(encoding="utf-8"), media_type="image/svg+xml")
        for path in sorted(d.glob("*.svg")):
            return Response(path.read_text(encoding="utf-8"), media_type="image/svg+xml")
        return Response(_SVG, media_type="image/svg+xml")

    @app.get("/api/runs/{run_id}/artifact.png")
    def artifact_png(run_id: str) -> Response:
        path = safe_join(runs, run_id) / "artifact.png"
        body = path.read_bytes() if path.is_file() else _PNG
        return Response(body, media_type="image/png")

    @app.get("/api/runs/{run_id}/file/{name}")
    def run_file(run_id: str, name: str) -> Response:
        path = safe_join(runs, run_id, name)
        if not path.is_file():
            return JSONResponse({"error": "missing"}, status_code=404)
        if name.endswith(".json"):
            return Response(path.read_text(encoding="utf-8"), media_type="application/json")
        if name.endswith(".png"):
            return Response(path.read_bytes(), media_type="image/png")
        if name.endswith(".svg"):
            return Response(path.read_text(encoding="utf-8"), media_type="image/svg+xml")
        return FileResponse(path)

    @app.put("/api/runs/{run_id}/graph", response_model=None)
    async def put_graph(run_id: str, request: Request):
        from electrical_engineer.circuit.graph import GraphError
        from electrical_engineer.circuit.run_session import apply_graph
        from electrical_engineer.collab import lab_meta as lab_meta_mod

        d = safe_join(runs, run_id)
        d.mkdir(parents=True, exist_ok=True)
        lab_meta_mod.ensure_lab_meta(d, kind="circuit")
        try:
            body = await request.json()
            if not isinstance(body, dict):  # must not replace the saved circuit with an empty one
                raise GraphError("the circuit must be a JSON object")
            out = apply_graph(d, body, author="human", op="ui_save")
        except GraphError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return {"id": run_id, **out}

    @app.get("/api/runs/{run_id}/lab")
    def run_lab_meta(run_id: str) -> dict:
        from electrical_engineer.circuit.graph import graph_electrical_signature
        from electrical_engineer.circuit.run_session import load_graph
        from electrical_engineer.collab.lab_meta import load_lab_meta

        d = safe_join(runs, run_id)
        if not d.is_dir():
            return JSONResponse({"error": "missing"}, status_code=404)
        meta = load_lab_meta(d)
        graph = load_graph(d)
        payload = {"run_id": run_id, "lab_meta": meta, "graph": graph}
        sim_path = d / "lab_simulate.json"
        if sim_path.is_file():
            sim = _read_json(sim_path)
            payload["lab_simulate"] = sim
            if isinstance(sim, dict) and sim.get("graph_signature") and graph:
                sim["stale"] = sim["graph_signature"] != graph_electrical_signature(graph)
        verify_path = d / "lab_verify.json"
        if verify_path.is_file():
            lab_verify = _read_json(verify_path)
            from electrical_engineer.collab.lab_verify import attach_verify_freshness

            payload["lab_verify"] = attach_verify_freshness(lab_verify, meta, run_dir=d) or lab_verify
        return payload

    @app.post("/api/runs/{run_id}/lab/re-derive")
    def post_lab_re_derive(run_id: str) -> dict:
        from electrical_engineer.collab.lab_verify import agent_rederive_circuit_lab

        d = safe_join(runs, run_id)
        if not d.is_dir():
            return JSONResponse({"error": "missing"}, status_code=404)
        try:
            verify = agent_rederive_circuit_lab(d)
        except ValueError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return {"ok": True, "lab_verify": verify}

    @app.post("/api/runs/{run_id}/lab/accept-simulated")
    def post_lab_accept_simulated(run_id: str) -> dict:
        from electrical_engineer.collab.lab_verify import accept_simulated_lab

        d = safe_join(runs, run_id)
        if not d.is_dir():
            return JSONResponse({"error": "missing"}, status_code=404)
        try:
            verify = accept_simulated_lab(d)
        except ValueError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return {"ok": True, "lab_verify": verify}

    @app.post("/api/runs/{run_id}/lab/verify")
    def post_lab_verify(run_id: str) -> dict:
        from electrical_engineer.collab.lab_meta import load_lab_meta
        from electrical_engineer.collab.lab_verify import reverify_circuit_lab

        d = safe_join(runs, run_id)
        if not d.is_dir():
            return JSONResponse({"error": "missing"}, status_code=404)
        try:
            verify = reverify_circuit_lab(d)
        except ValueError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return {"ok": True, "lab_verify": verify, "revision": load_lab_meta(d).get("revision")}

    @app.post("/api/runs/{run_id}/lab/restore")
    async def restore_lab(run_id: str) -> dict:
        from electrical_engineer.collab.lab_meta import load_lab_meta
        from electrical_engineer.collab.lab_verify import restore_agent_circuit_lab

        d = safe_join(runs, run_id)
        if not d.is_dir():
            return JSONResponse({"error": "missing"}, status_code=404)
        try:
            verify = restore_agent_circuit_lab(d)
        except ValueError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        meta = load_lab_meta(d)
        return {"ok": True, "lab_verify": verify, "revision": meta.get("revision")}

    @app.get("/api/runs/{run_id}/events")
    async def run_events(run_id: str):
        from electrical_engineer.collab.run_events import sse_stream

        safe_join(runs, run_id)  # refuse a bad id before the stream has started
        return StreamingResponse(
            sse_stream(run_id),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache, no-transform",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    @app.post("/api/runs/{run_id}/confirm")
    async def confirm(run_id: str, request: Request) -> dict:
        from electrical_engineer.circuit.graph import GraphError, write_graph

        d = safe_join(runs, run_id)
        d.mkdir(parents=True, exist_ok=True)
        raw = await request.body()
        payload: dict = {}
        if raw:
            try:
                loaded = json.loads(raw)
            except json.JSONDecodeError:
                loaded = {}
            if isinstance(loaded, dict):
                payload = loaded
        graph = payload.get("graph") if "graph" in payload else None
        if graph is None and (payload.get("schema") or payload.get("nodes")):
            graph = payload
        if graph is not None:
            try:
                write_graph(d, graph if isinstance(graph, dict) else {})
            except GraphError:
                pass
        (d / "confirmed.json").write_text(
            '{"confirmed": true, "simulate": false}', encoding="utf-8"
        )
        return {"id": run_id, "confirmed": True, "simulate": False}

    @app.get("/api/rag/inventory")
    def rag_inventory() -> dict:
        from electrical_engineer.rag.inventory import listed_inventory

        return {"items": listed_inventory(cwd)}

    @app.get("/api/rag/file")
    def rag_file(source: str) -> Response:
        from electrical_engineer.rag.inventory import listed_file

        path = listed_file(source, cwd)
        if path is None or path.suffix.lower() not in _UPLOAD_SUFFIX:
            return JSONResponse({"error": _NO_FILE}, status_code=404)
        pdf = path.suffix.lower() == ".pdf"
        return FileResponse(
            path,
            media_type="application/pdf" if pdf else "text/plain; charset=utf-8",
            headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"},
        )

    @app.post(_UPLOAD_PATH)
    async def rag_upload(request: Request) -> dict:
        from electrical_engineer.rag.inventory import add_doc, corpus_dir

        q = request.query_params
        rights = str(q.get("rights") or request.headers.get("x-ee-rights") or "")
        if rights.strip().lower() not in {"1", "true", "yes", "on"}:
            return JSONResponse({"error": "Confirm you have rights to this file."}, status_code=400)
        name = clean_name(str(q.get("filename") or request.headers.get("x-filename") or "upload.md"))
        suffix = Path(name).suffix.lower()
        if suffix not in _UPLOAD_SUFFIX:
            return JSONResponse({"error": "Use a .pdf, .md, or .txt file."}, status_code=400)
        bid = _safe_book_id(q.get("book_id") or Path(name).stem)
        dest = safe_join(corpus_dir(cwd), bid, name)
        # Only a complete upload reaches the corpus; the temporary file removes itself.
        with tempfile.TemporaryFile() as tmp:
            async for chunk in request.stream():
                tmp.write(chunk)
            if not tmp.tell():
                return JSONResponse({"error": "File is empty."}, status_code=400)
            tmp.seek(0)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open("wb") as out:
                shutil.copyfileobj(tmp, out)
        rec = add_doc(
            str(dest),
            tags=_rag_tags(
                bid,
                q.get("chapter_id"),
                q.get("folder_tag"),
                q.get("domain_tag"),
                q.get("licence_tag"),
            ),
            cwd=cwd,
        )
        return {"ok": True, "item": rec}

    @app.post("/api/rag/tag")
    async def rag_tag(request: Request) -> dict:
        from electrical_engineer.rag.inventory import tag_doc

        payload = await request.json()
        if not isinstance(payload, dict):
            return JSONResponse({"error": "tag body must be an object"}, status_code=400)
        path = str(payload.get("path") or payload.get("source") or "")
        if not path:
            return JSONResponse({"error": "path is required"}, status_code=400)
        hit = tag_doc(
            path,
            _rag_tags(
                payload.get("book_id"),
                payload.get("chapter_id"),
                payload.get("folder_tag"),
                payload.get("domain_tag"),
                payload.get("licence_tag"),
            ),
            cwd=cwd,
        )
        if hit is None:
            return JSONResponse({"error": "no matching document"}, status_code=404)
        return {"ok": True, "item": hit}

    @app.post("/api/rag/query")
    async def rag_query(request: Request) -> dict:
        from electrical_engineer.rag.retrieve import retrieve

        payload = await request.json()
        if not isinstance(payload, dict):
            return JSONResponse({"error": "query body must be an object"}, status_code=400)
        query = str(payload.get("query") or "").strip()
        if not query:
            return JSONResponse({"error": "query is required"}, status_code=400)
        hops = payload.get("hops", 1)
        try:
            hops_n = int(hops)
        except (TypeError, ValueError, OverflowError):
            hops_n = 1
        filters = {}
        for key in ("book_id", "chapter_id", "folder_tag", "domain_tag"):
            val = payload.get(key)
            if val:
                filters[key] = val
        return retrieve(filters, query=query, cwd=cwd, hops=hops_n)

    @app.get("/api/frontier/scorecard")
    def frontier_scorecard() -> dict:
        path = _repo_root() / "docs/planning/SCORECARD.md"
        text = path.read_text(encoding="utf-8") if path.is_file() else ""
        return {"markdown": text, "path": str(path.relative_to(_repo_root()))}

    @app.get("/api/visual-kit")
    def visual_kit() -> dict:
        from electrical_engineer.visual_kit.registry import load_manifest

        return {
            "manifest_version": load_manifest().get("manifest_version"),
            "components": load_manifest().get("components") or [],
            "goldens_base": "/api/visual-kit/golden/",
        }

    from electrical_engineer.studio_kernel import registry as studio_registry
    from electrical_engineer.ui_server.learn_routes import register_learn_routes
    from electrical_engineer.ui_server.workspace_routes import register_workspace_routes

    # Every studio's routes come from its StudioSpec (studio_kernel/registry.py); none are named here.
    for _spec, register in studio_registry.route_registrars():
        register(app, root=cwd)

    def _own_runs() -> bool:
        # A sample gets its mark only when it has finished, so while samples are being made none count.
        return not seed_state["active"] and any(not _is_sample_run(p) for p in _visible_run_dirs(runs))

    register_learn_routes(app, root=cwd, has_runs=_own_runs)
    register_workspace_routes(app, root=cwd)  # no-op unless the desktop shell started the server

    @app.get("/api/studios")
    def studios_list() -> dict:
        """Registered studios (id, title, state, UI tab, tools) and the syllabus simulator kinds."""
        from electrical_engineer.studio_kernel.mcp_tools import KINDS

        return {"studios": studio_registry.summaries(), "syllabus_kinds": list(KINDS)}

    @app.get("/api/visual-kit/golden/{rel_path:path}", response_model=None)
    def visual_golden(rel_path: str):
        target = safe_join(_repo_root() / "artifacts" / "visual-goldens", *rel_path.split("/"))
        if not target.is_file():
            return JSONResponse({"error": "missing"}, status_code=404)
        media = "image/gif" if target.suffix == ".gif" else "image/png"
        return FileResponse(target, media_type=media)

    from electrical_engineer.paths import ui_dist_dir

    ui_dist = ui_dist_dir()
    index = ui_dist / "index.html"
    if index.is_file():
        # Windows takes file types from its registry, which can call a script plain text. The browser
        # then refuses the PDF worker (.mjs), and no PDF opens.
        for suffix in (".js", ".mjs"):
            mimetypes.add_type("text/javascript", suffix)
        app.mount("/assets", StaticFiles(directory=ui_dist / "assets"), name="assets")
        studio_previews = ui_dist / "studio-previews"
        if studio_previews.is_dir():
            app.mount(
                "/studio-previews",
                StaticFiles(directory=studio_previews),
                name="studio-previews",
            )

        @app.get("/")
        def spa() -> FileResponse:
            return FileResponse(index)

        motor = ui_dist / "motor.html"
        if motor.is_file():
            # The QR poster challenge.
            @app.get("/motor")
            @app.get("/motor.html")
            def motor_page() -> FileResponse:
                return FileResponse(motor)

        @app.get("/gallery")
        def gallery_spa() -> FileResponse:
            return FileResponse(index)

    return app


def bind_host() -> str:
    return BIND_HOST


def should_open_browser() -> bool:
    return os.environ.get("EE_NO_BROWSER", "") not in {"1", "true", "TRUE"}
