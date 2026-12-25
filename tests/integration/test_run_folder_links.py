"""Files of a run stay in its folder, also when the folder holds links."""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.circuit.graph import divider_graph
from electrical_engineer.mcp.server import handle
from electrical_engineer.runner.runs import UnsafePathError, safe_join
from electrical_engineer.ui_server.app import create_app


def _link(link: Path, target: Path) -> None:
    if target.is_dir() and os.name == "nt":
        import _winapi

        _winapi.CreateJunction(str(target), str(link))
        return
    try:
        link.symlink_to(target, target_is_directory=target.is_dir())
    except OSError:
        pytest.skip("file links need extra rights on this computer")


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    root = tmp_path / "project"
    (root / ".electrical-engineer").mkdir(parents=True)
    (root / "runs" / "r1").mkdir(parents=True)
    (tmp_path / "outside").mkdir()
    (tmp_path / "outside" / "mine.json").write_text("mine")
    monkeypatch.chdir(root)
    return root


def _write_everywhere(project: Path) -> list[bool]:
    """Ask for writes in run r1 through the server and the tools. True for each one that was refused."""
    client = TestClient(create_app(project))
    graph = divider_graph()
    refused = [
        client.put("/api/runs/r1/graph", json={"graph": graph}).status_code == 400,
        client.post("/api/runs/r1/confirm", json={"graph": graph}).status_code == 400,
    ]
    for name, args in (
        ("circuit_studio_set_graph", {"graph": graph}),
        ("arc_web_evidence_submit", {"web_sources": {}}),
    ):
        out = handle("tools/call", {"name": name, "arguments": {"run_id": "r1", **args}})
        refused.append("leads out" in out["content"][0]["text"])
    return refused


@pytest.mark.parametrize("name", ["graph.json", "summary.json", "confirmed.json", "lab_meta.json"])
def test_a_linked_file_is_not_written(project: Path, tmp_path: Path, name: str) -> None:
    _link(project / "runs" / "r1" / name, tmp_path / "outside" / "mine.json")
    assert all(_write_everywhere(project))
    assert (tmp_path / "outside" / "mine.json").read_text() == "mine"


@pytest.mark.parametrize("name", ["evidence", "nodes"])
def test_a_linked_folder_is_not_written(project: Path, tmp_path: Path, name: str) -> None:
    _link(project / "runs" / "r1" / name, tmp_path / "outside")
    assert all(_write_everywhere(project))
    assert [p.name for p in (tmp_path / "outside").iterdir()] == ["mine.json"]


def test_links_deeper_in_the_run_and_dangling_ones_count(project: Path, tmp_path: Path) -> None:
    deep = project / "runs" / "r1" / "evidence" / "a"
    deep.mkdir(parents=True)
    _link(deep / "b", tmp_path / "outside")
    with pytest.raises(UnsafePathError, match="leads out"):
        safe_join(project / "runs", "r1", "new-folder")
    gone = tmp_path / "gone"
    gone.mkdir()
    (project / "runs" / "r2").mkdir()
    _link(project / "runs" / "r2" / "x", gone)
    gone.rmdir()
    with pytest.raises(UnsafePathError, match="leads out"):
        safe_join(project / "runs", "r2")


def test_ordinary_runs_and_links_inside_the_run_work(project: Path) -> None:
    run = project / "runs" / "r1"
    (run / "evidence").mkdir()
    _link(run / "same", run / "evidence")
    assert safe_join(project / "runs", "r1") == run
    assert safe_join(project / "runs", "new") == project / "runs" / "new"
    assert not any(_write_everywhere(project))
    assert json.loads((run / "graph.json").read_text(encoding="utf-8"))["nodes"]
