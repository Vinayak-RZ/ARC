"""The CLI command, the HTTP route and the MCP tool that import a circuit file."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from electrical_engineer.circuit import import_run
from electrical_engineer.circuit.spice_import import MAX_BYTES, import_circuit
from electrical_engineer.cli import main
from electrical_engineer.engines import spice_runner
from electrical_engineer.engines.spice_raw import RawPlot
from electrical_engineer.mcp.server import handle
from electrical_engineer.ui_server.app import create_app

SAMPLES = Path(__file__).resolve().parents[1] / "fixtures" / "spice_import"
BINARY = {"Content-Type": "application/octet-stream"}


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    (tmp_path / ".electrical-engineer").mkdir()
    monkeypatch.chdir(tmp_path)
    return tmp_path


@pytest.fixture
def no_simulator(monkeypatch) -> None:
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: None)
    monkeypatch.setattr(spice_runner, "ltspice_executable", lambda: None)


@pytest.fixture
def ltspice(monkeypatch) -> list[str]:
    """LTspice as the only program, answering with a made-up result. Records the netlists it is given."""
    given: list[str] = []
    t = np.linspace(0, 0.005, 5)
    plot = RawPlot(
        "Transient Analysis",
        ["time", "V(c)", "V(n001)", "I(R1)", "Ic(Q1)"],
        ["time", "voltage", "voltage", "device_current", "device_current"],
        np.column_stack([t, 5 + t * 100, t, t * 1e-3, t]),
    )
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: None)
    monkeypatch.setattr(spice_runner, "ltspice_executable", lambda: "LTspice")
    monkeypatch.setattr(import_run, "run_ltspice_batch", lambda cir: (given.append(cir), ([plot], None, ""))[1])
    return given


def _tool(args: dict) -> dict:
    return json.loads(handle("tools/call", {"name": "circuit_studio_import", "arguments": args})["content"][0]["text"])


def test_cli_imports_onto_a_run(project: Path, capsys) -> None:
    assert main(["circuit", "import", str(SAMPLES / "rc.asc")]) == 0
    said = capsys.readouterr().out
    assert "the drawing is the same circuit" in said and "tab=circuits&run=" in said
    (run,) = (project / "runs").iterdir()
    graph = json.loads((run / "graph.json").read_text())
    assert [n["refdes"] for n in graph["nodes"]][:3] == ["V1", "R1", "C1"]
    assert (run / "imported.cir").read_text().startswith("* Imported by Arc from rc.asc")


def test_cli_lists_what_it_could_not_use(project: Path, capsys, no_simulator) -> None:
    assert main(["circuit", "import", str(SAMPLES / "amplifier.cir"), "--run"]) == 1
    captured = capsys.readouterr()
    assert "line 9: Q1 is a bipolar transistor" in captured.out
    assert "neither ngspice nor LTspice" in captured.err


def test_cli_refuses_in_one_line(project: Path, capsys) -> None:
    (project / "big.cir").write_bytes(b"x" * (MAX_BYTES + 10))
    (project / "secret.txt").write_text("R1 a 0 1")
    for name, words in (("big.cir", "larger than"), ("secret.txt", "Arc imports"), ("gone.cir", "could not open")):
        assert main(["circuit", "import", name]) == 1
        err = capsys.readouterr().err
        assert words in err and err.count("\n") == 1
    assert main(["circuit"]) == 2
    assert not (project / "runs").exists()


def test_cli_runs_the_original(project: Path, capsys, ltspice: list[str]) -> None:
    assert main(["circuit", "import", str(SAMPLES / "amplifier.cir"), "--run"]) == 0
    said = capsys.readouterr().out
    assert "Run on ltspice" in said and "V(c)" in said and "5.5 V" in said
    assert "Q1 c b e QN" in ltspice[0] and ".tran 5e-06 0.005" in ltspice[0] and "plotwinsize=0" in ltspice[0]


def test_route_returns_a_drawing_and_saves_nothing(project: Path) -> None:
    client = TestClient(create_app())
    before = set((project / "runs").iterdir()) if (project / "runs").is_dir() else set()
    r = client.post("/api/circuit-sandbox/import?name=rc.asc", content=(SAMPLES / "rc.asc").read_bytes(), headers=BINARY)
    body = r.json()
    assert r.status_code == 200 and body["ok"] and body["complete"] and "run" not in body
    after = set((project / "runs").iterdir()) if (project / "runs").is_dir() else set()
    assert not [p for p in after - before if (p / "imported.cir").exists()]
    # What it returns is what the studio's own simulate route accepts.
    sim = client.post("/api/circuit-sandbox/simulate", json={"graph": body["graph"]})
    assert sim.status_code in {200, 503}, sim.json()


def test_route_refuses_bad_requests_plainly() -> None:
    client = TestClient(create_app())
    url = "/api/circuit-sandbox/import?name=a.cir"
    r = client.post(url, content=b"t\nR1 a 0 1", headers={"Content-Type": "text/plain"})
    assert r.status_code == 415, "a page on another site can send this type without asking"
    r = client.post(url, content=b"t\n" + b"*" * MAX_BYTES, headers=BINARY)
    assert r.status_code == 400 and "larger than 1 MB" in r.json()["error"]
    r = client.post("/api/circuit-sandbox/import?name=a.pdf", content=b"x", headers=BINARY)
    assert r.status_code == 400 and "Arc imports" in r.json()["error"]


def test_route_runs_the_original(ltspice: list[str]) -> None:
    client = TestClient(create_app())
    data = (SAMPLES / "amplifier.cir").read_bytes()
    run = client.post("/api/circuit-sandbox/import?name=amp.cir&run=true", content=data, headers=BINARY).json()["run"]
    assert run["ok"] and run["engine"] == "ltspice" and run["t_end_ms"] == pytest.approx(5.0)
    assert [t["label"] for t in run["traces"]] == ["V(c)", "V(n001)", "I(R1)"]
    assert [t["label"] for t in run["traces"] if t["defaultVisible"]] == ["V(c)"], "named nodes first"


def test_an_original_with_refused_parts_is_not_run(ltspice: list[str]) -> None:
    report = import_circuit(b"t\nV1 a 0 1\nA1 a 0 thing\nX1 a 0 opamp\n", "x.cir")
    out = import_run.run_original(report)
    assert not out["ok"] and out["unchecked"] and "A1" in out["error"] and ltspice == []


def test_mcp_tool_shares_the_run_with_the_student(project: Path, ltspice: list[str]) -> None:
    (project / "divider.net").write_bytes((SAMPLES / "divider.net").read_bytes())
    out = _tool({"path": "divider.net"})
    assert out["ok"] and out["complete"] and out["waits"] is False and "netlist" not in out
    graph = json.loads((project / "runs" / out["run_id"] / "graph.json").read_text())
    assert any(n["refdes"] == "R3" for n in graph["nodes"])
    out = _tool({"text": "t\nV1 a 0 1\nQ1 a a 0 QN\n.model QN NPN\n.tran 5m\n", "filename": "q.cir", "run_original": True})
    assert out["issues"][0]["name"] == "Q1" and out["original_run"]["engine"] == "ltspice"
    assert "traces" not in out["original_run"], "an agent gets figures and a file, not every point"


@pytest.mark.parametrize(
    ("args", "words"),
    [
        ({}, "give path or text"),
        ({"path": "nope.cir"}, "could not open"),
        ({"path": "/etc/passwd"}, "inside the project folder"),
        ({"text": "t\nR1 a 0 1\n", "run_id": "../../outside"}, "run id"),
    ],
)
def test_mcp_tool_errors_are_plain(project: Path, args: dict, words: str) -> None:
    out = _tool(args)
    assert out["ok"] is False and words in out["error"] and out["waits"] is False


def test_ngspice_is_asked_for_a_result_file(monkeypatch) -> None:
    calls: list[list[str]] = []

    def fake(cmd, **kwargs):
        calls.append(cmd)
        raw = Path(cmd[4])
        raw.write_bytes(
            b"Title: t\nPlotname: Operating Point\nFlags: real\nNo. Variables: 2\nNo. Points: 1\nVariables:\n"
            b"\t0\tout\tvoltage\n\t1\tv1#branch\tcurrent\nBinary:\n" + np.array([2.5, -0.001]).tobytes()
        )
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr(import_run.subprocess, "run", fake)
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: "ngspice")
    out = import_run.run_original(import_circuit(b"t\nV1 in 0 5\nR1 in out 1k\nR2 out 0 1k\n", "d.cir"))
    assert calls[0][:4] == ["ngspice", "-n", "-b", "-r"]
    assert out["rows"] == [{"name": "V(out)", "unit": "V", "value": 2.5}, {"name": "I(V1)", "unit": "A", "value": -0.001}]


@pytest.mark.skipif(spice_runner._ngspice_executable() is None, reason="ngspice missing")
def test_real_ngspice_runs_the_samples() -> None:
    for name in ("divider.net", "rlc.cir", "amplifier.cir", "rectifier.sp", "rc.asc"):
        out = import_run.run_original(import_circuit((SAMPLES / name).read_bytes(), name))
        assert out["ok"], (name, out)
    rows = import_run.run_original(import_circuit((SAMPLES / "divider.net").read_bytes(), "divider.net"))["rows"]
    top, low = 4700.0, 1 / (1 / 1e6 + 1 / 4700.0)
    assert next(r["value"] for r in rows if r["name"].lower() == "v(out)") == pytest.approx(12 * low / (top + low), rel=1e-6)


@pytest.mark.skipif(import_run.spice_runner.ltspice_executable() is None, reason="LTspice missing")
def test_real_ltspice_runs_the_samples(monkeypatch) -> None:
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: None)
    for name in ("divider.net", "rlc.cir", "amplifier.cir", "rectifier.sp", "rc.asc"):
        out = import_run.run_original(import_circuit((SAMPLES / name).read_bytes(), name))
        assert out["ok"] and out["engine"] == "ltspice", (name, out)
