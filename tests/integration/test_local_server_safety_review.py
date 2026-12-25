"""Review cases for the local server: which ids, names, paths and netlists it accepts.

ngspice is replaced by a recorder, and no host is contacted.
"""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.circuit.graph import divider_graph
from electrical_engineer.engines import spice_runner
from electrical_engineer.mcp import server
from electrical_engineer.ui_server.app import create_app

EXTRA = "\n.control\nshell echo canary\n.endc"


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    proj = tmp_path / "proj"
    (proj / ".electrical-engineer").mkdir(parents=True)
    monkeypatch.chdir(proj)
    monkeypatch.delenv("EE_CORPUS_DIR", raising=False)
    return proj


@pytest.fixture
def client(project: Path) -> TestClient:
    return TestClient(create_app(project), raise_server_exceptions=False)


@pytest.fixture
def decks(monkeypatch) -> list[str]:
    seen: list[str] = []

    def record(cmd, **_kw):
        seen.append(Path(cmd[-1]).read_text(encoding="utf-8"))
        return subprocess.CompletedProcess(cmd, 0, "v(1) = 5.0\nv(2) = 5.0\n_arc_out = 5.0\n", "")

    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: "ngspice")
    monkeypatch.setattr(spice_runner.subprocess, "run", record)
    return seen


@pytest.fixture
def unc(monkeypatch) -> list[str]:
    seen: list[str] = []
    real = os.stat

    def stat(p, *a, **k):
        s = os.fsdecode(p) if not isinstance(p, int) else ""
        if s.replace("/", "\\").startswith("\\\\"):
            seen.append(s)
            raise FileNotFoundError(s)
        return real(p, *a, **k)

    monkeypatch.setattr(os, "stat", stat)
    return seen


def _call(name: str, **args) -> dict:
    out = server.handle("tools/call", {"name": name, "arguments": args})
    return json.loads(out["content"][0]["text"])


def _graph(**r1) -> dict:
    g = divider_graph()
    g["nodes"][1].update(r1)
    return g


@pytest.mark.parametrize(
    "body",
    [
        {"graph": _graph(), "probe": "v(1)\nshell echo canary"},
        {"graph": _graph(), "probe": "v(1); shell echo canary"},
        {"graph": _graph(value="1k" + EXTRA)},
        {"graph": _graph(value="1k\n.include //canary.invalid/s/x.lib")},
        {"graph": _graph(refdes="R1 1 2 1k" + EXTRA + "\nR9")},
    ],
    ids=["probe-newline", "probe-semicolon", "value", "include", "refdes"],
)
def test_sandbox_input_cannot_add_spice_lines(client: TestClient, decks: list[str], body: dict) -> None:
    client.post("/api/circuit-sandbox/simulate", json=body)
    assert not [d for d in decks if "canary" in d]


def test_stored_graph_cannot_add_spice_lines(client: TestClient, project: Path, decks: list[str]) -> None:
    """An existing run folder, opened and re-verified."""
    run = project / "runs" / "shared"
    run.mkdir(parents=True)
    (run / "graph.json").write_text(json.dumps(_graph(value="1k" + EXTRA)))
    (run / "problem.json").write_text(json.dumps({"kind": "voltage_divider", "vin": 10, "r1": 1000, "r2": 1000}))
    (run / "circuit_derive.json").write_text(json.dumps({"value": 5}))
    client.post("/api/runs/shared/lab/verify")
    assert not [d for d in decks if "canary" in d]


def test_mcp_part_cannot_add_spice_lines(project: Path, decks: list[str]) -> None:
    _call("circuit_studio_open", run_id="m", problem={"kind": "voltage_divider"})
    _call("circuit_studio_add_part", run_id="m", id="r9", type="resistor", value="1k" + EXTRA)
    _call("circuit_studio_simulate", run_id="m")
    assert not [d for d in decks if "canary" in d]


@pytest.mark.skipif(os.name != "nt", reason="UNC paths are a Windows matter")
@pytest.mark.parametrize("url", ["\\\\canary.invalid\\s\\a.png", "//canary.invalid/s/a.png"])
def test_markdown_image_does_not_contact_a_host(client: TestClient, unc: list[str], url: str) -> None:
    client.post("/api/rag/upload", params={"rights": "1", "filename": "n.md"}, content=f"![x]({url})".encode())
    assert unc == []


def _upload(client: TestClient, name: str, book: str, text: str) -> None:
    q = {"rights": "1", "filename": name, "book_id": book}
    assert client.post("/api/rag/upload", params=q, content=text.encode()).status_code == 200


def test_same_file_name_in_two_books_keeps_both(client: TestClient) -> None:
    _upload(client, "notes.md", "A", "alpha thevenin")
    _upload(client, "notes.md", "B", "beta norton")
    out = client.post("/api/rag/query", json={"query": "thevenin", "book_id": "A"}).json()
    assert [p["text"] for p in out["passages"]] == ["alpha thevenin"]


def test_stored_inventory_path_cannot_read_outside(client: TestClient, project: Path, tmp_path: Path) -> None:
    (tmp_path / "secret.txt").write_text("canary resistor")
    rag = project / ".electrical-engineer" / "rag"
    rag.mkdir()
    (rag / "inventory.json").write_text(json.dumps([{"book_id": "Z", "path": str(tmp_path / "secret.txt")}]))
    assert "canary" not in client.post("/api/rag/query", json={"query": "resistor"}).text


def test_hosts_uninstall_deletes_only_inside_the_target(tmp_path: Path) -> None:
    from electrical_engineer import vertical_pack

    (tmp_path / "keep.txt").write_text("x")
    state = vertical_pack.state_path(tmp_path / "hw")
    state.parent.mkdir(parents=True)
    state.write_text(json.dumps({"installed_paths": ["../keep.txt"]}))
    vertical_pack.uninstall_pack(tmp_path / "hw")
    assert (tmp_path / "keep.txt").is_file()


def test_mcp_paths_stay_in_the_project(project: Path, tmp_path: Path) -> None:
    sid = _call("control_studio_create_diagram", golden="pid_dc_motor")["session_id"]
    _call("control_studio_export", session_id=sid, path=str(tmp_path / "out.json"))
    assert not (tmp_path / "out.json").exists()
    (tmp_path / "x.cir").write_text("* canary\nV1 1 0 DC 5\nR1 1 2 1k\nR2 2 0 1k\n.end\n")
    out = _call("circuit_studio_derive_verify", problem={"netlist_path": str(tmp_path / "x.cir"), "probe": "v(2)"})
    assert "canary" not in json.dumps(out)
