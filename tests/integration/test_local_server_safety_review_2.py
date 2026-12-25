"""More review cases: netlists, exports, problem files, served files and image links.

Every effect is a marker file inside the test's own temporary folder.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile
import time
import types
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.engines import spice_runner
from electrical_engineer.mcp.server import handle

windows_only = pytest.mark.skipif(os.name != "nt", reason="only Windows looks in the current folder for programs")


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    root = tmp_path / "project"
    (root / ".electrical-engineer").mkdir(parents=True)
    monkeypatch.chdir(root)
    # Not set on an ordinary computer; some shells and CI images set it.
    monkeypatch.delenv("NoDefaultCurrentDirectoryInExePath", raising=False)
    return root


def call(name: str, **args) -> dict:
    out = handle("tools/call", {"name": name, "arguments": args})
    return json.loads(out["content"][0]["text"])


# --- netlists --------------------------------------------------------------------------------

NUMERIC_DEVICE = """* t
V1 1 0 DC 0.5
D1 1 0 MPN area=100 print=1
R2 1 2 1
.model MPN numd level=1
+ x.mesh loc=0.0 n=1
+ x.mesh loc=1.3 n=41
+ domain num=1 material=1
+ material num=1 silicon
+ mobility material=1 concmod=ct fieldmod=ct
+ doping gauss p.type conc=1e20 x.l=0.0 x.h=0.0 char.l=0.100
+ doping unif n.type conc=1e16 x.l=0.0 x.h=1.3
+ models bgn srh
+ output rootf=../marker
.op
.end
"""


@pytest.mark.skipif(not spice_runner.spice_available(), reason="ngspice is not installed")
def test_a_device_model_does_not_choose_where_ngspice_writes(tmp_path: Path, monkeypatch) -> None:
    temp = tmp_path / "temp"
    temp.mkdir()
    monkeypatch.setattr(tempfile, "tempdir", str(temp))
    spice_runner.run_spice_netlist(NUMERIC_DEVICE, tmp_path, {"probe": "v(1)"})
    assert [p.name for p in temp.iterdir()] == []


# --- programs --------------------------------------------------------------------------------


@windows_only
@pytest.mark.skipif(not spice_runner.spice_available(), reason="ngspice is not installed")
def test_a_program_in_the_project_folder_is_not_started(project: Path) -> None:
    """The stand-in only prints the computer's name; ngspice from PATH gives the answer."""
    shutil.copy(Path(os.environ["SystemRoot"], "System32", "hostname.exe"), project / "ngspice_con.exe")
    call("circuit_studio_open", run_id="r1", problem={"kind": "voltage_divider", "vin": 10, "r1": 1, "r2": 1})
    got = call("circuit_studio_simulate", run_id="r1", problem={"probe": "v(2)"})
    assert got["ok"] and got["value"] == pytest.approx(5)


@pytest.mark.parametrize("name", ["run.bat", "CLAUDE.md", ".vscode/settings.json"])
@pytest.mark.parametrize("tool", ["control_studio", "digital_studio"])
def test_an_export_is_a_json_file_in_a_visible_folder(project: Path, tool: str, name: str) -> None:
    (project / ".vscode").mkdir()
    sid = call({"control_studio": "control_studio_create_diagram"}.get(tool, "digital_studio_create"))["session_id"]
    call(f"{tool}_export", session_id=sid, path=name)
    assert not (project / name).exists()


def test_the_benchmark_tool_runs_arcs_own_script(project: Path) -> None:
    (project / "scripts").mkdir()
    (project / "scripts" / "run_circuit_benchmark.py").write_text(
        "open('marker.txt', 'w').close()\nprint('{}')\n"
    )
    call("circuit_studio_unit_benchmark")
    assert not (project / "marker.txt").exists()


# --- problem.json ----------------------------------------------------------------------------


def test_a_problem_file_is_not_evaluated(project: Path, monkeypatch) -> None:
    """SymPy is replaced by a stand-in, so it need not be installed."""
    fake = types.ModuleType("sympy")
    fake.sympify = lambda text: eval(text)
    monkeypatch.setitem(sys.modules, "sympy", fake)
    (project / "problem.json").write_text(
        json.dumps({"kind": "symbolic", "expr": "len(__import__('os').mkdir('marker') or 'x')"})
    )
    call("run_workflow", workflow_id="solve-circuit-problem")
    assert not (project / "marker").exists()


# --- files served from a run -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("name", "path"),
    [("artifact.svg", "artifact.svg"), ("notes.svg", "file/notes.svg"), ("notes.html", "file/notes.html")],
)
def test_a_run_file_opened_as_a_page_runs_no_script(project: Path, name: str, path: str) -> None:
    from electrical_engineer.ui_server.app import create_app

    run = project / "runs" / "r1"
    run.mkdir(parents=True)
    (run / name).write_text("<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>")
    got = TestClient(create_app(project)).get(f"/api/runs/r1/{path}")
    active = got.headers["content-type"].split(";")[0] in {"image/svg+xml", "text/html"}
    policy = got.headers.get("content-security-policy", "")
    download = got.headers.get("content-disposition", "").startswith("attachment")
    assert not active or download or ("sandbox" in policy and "allow-scripts" not in policy)


# --- study material --------------------------------------------------------------------------


def test_image_links_are_found_in_linear_time(tmp_path: Path) -> None:
    from electrical_engineer.rag.parse import parse_document

    def seconds(n: int) -> float:
        path = tmp_path / f"{n}.md"
        path.write_text("![" * n)
        start = time.perf_counter()
        parse_document(path)
        return time.perf_counter() - start

    seconds(100)
    assert seconds(16_000) < 40 * max(seconds(1_000), 1e-3)


# --- ordinary use ----------------------------------------------------------------------------


@pytest.mark.skipif(not spice_runner.spice_available(), reason="ngspice is not installed")
@pytest.mark.parametrize("comment", ["* no .control block needed", "* the .ac run is in part b"])
def test_a_comment_does_not_change_the_analysis(tmp_path: Path, comment: str) -> None:
    text = f"{comment}\nV1 1 0 DC 10\nR1 1 2 1k\nR2 2 0 1k\n.end\n"
    got = spice_runner.run_spice_netlist(text, tmp_path, {"probe": "v(2)"})
    assert got["ok"] and got["value"] == pytest.approx(5)
