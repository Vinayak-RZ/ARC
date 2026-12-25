"""Path arguments of MCP tools stay inside the project."""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest

from electrical_engineer.mcp import server
from electrical_engineer.runner.runs import UnsafePathError, project_path

DECK = "* canary\nV1 1 0 DC 10\nR1 1 2 1k\nR2 2 0 1k\n.end\n"
UNC = ["\\\\canary.invalid\\s\\x", "//canary.invalid/s/x", "\\\\?\\UNC\\canary.invalid\\s\\x", "\\\\.\\C:\\x"]


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    proj = tmp_path / "proj"
    (proj / ".electrical-engineer").mkdir(parents=True)
    (tmp_path / "proj-other").mkdir()
    (tmp_path / "x.cir").write_text(DECK)
    monkeypatch.chdir(proj)
    real = os.stat

    def stat(p, *a, **k):
        if not isinstance(p, int) and "canary.invalid" in os.fsdecode(p):
            pytest.fail(f"touched {p}")
        return real(p, *a, **k)

    monkeypatch.setattr(os, "stat", stat)
    return proj


def _call(name: str, **args) -> tuple[bool, dict]:
    out = server.handle("tools/call", {"name": name, "arguments": args})
    return bool(out.get("isError")), json.loads(out["content"][0]["text"])


@pytest.mark.parametrize("studio,create", [("control", "create_diagram"), ("digital", "create")])
def test_export_writes_only_in_the_project(project: Path, tmp_path: Path, studio: str, create: str) -> None:
    sid = _call(f"{studio}_studio_{create}")[1]["session_id"]
    outside = ["../out.json", str(tmp_path / "out.json"), str(tmp_path / "proj-other" / "out.json"), "NUL", *UNC]
    for path in outside:
        failed, body = _call(f"{studio}_studio_export", session_id=sid, path=path)
        assert failed and "inside the project folder" in body["error"], (path, body)
    assert {p.name for p in tmp_path.iterdir()} == {"proj", "proj-other", "x.cir"}
    assert not list((tmp_path / "proj-other").iterdir())
    for path in ("mine.json", str(project / "full.json")):
        assert not _call(f"{studio}_studio_export", session_id=sid, path=path)[0]
        assert (project / path).is_file()


@pytest.mark.parametrize("key", ["netlist_path", "cir_file"])
def test_netlist_path_reads_only_in_the_project(project: Path, tmp_path: Path, key: str) -> None:
    from electrical_engineer.engines.circuit_derive import DeriveError, derive

    for path in ("../x.cir", str(tmp_path / "x.cir"), *UNC):
        with pytest.raises(DeriveError, match="inside the project folder"):
            derive({key: path, "probe": "v(2)"})
    (project / "in.cir").write_text(DECK)
    assert derive({key: "in.cir", "probe": "v(2)"})["value"] == pytest.approx(5)


def test_image_path_is_checked_before_the_disk(project: Path, tmp_path: Path) -> None:
    (tmp_path / "schematic.divider.png").write_bytes(b"x")
    for path in ("../schematic.divider.png", str(tmp_path / "schematic.divider.png"), *UNC):
        body = _call("circuit_studio_image_to_netlist", image_path=path)[1]
        assert body["ok"] is False and "inside the project folder" in body["error"]
    (project / "schematic.divider.png").write_bytes(b"x")
    assert _call("circuit_studio_image_to_netlist", image_path="schematic.divider.png")[1]["ok"] is True


def test_project_path_bases(project: Path) -> None:
    (project / "sub").mkdir()
    assert project_path("../a.json", base=project / "sub") == project / "a.json"
    for bad in ("", ".", "a.json:s", "a\x00b", "sub/NUL"):
        with pytest.raises(UnsafePathError):
            project_path(bad)


def test_matlab_and_simulink_files_stay_in_the_project(project: Path, tmp_path: Path, monkeypatch) -> None:
    from electrical_engineer import matlab_mcp
    from electrical_engineer.nodes import sim

    sent: list[dict] = []
    monkeypatch.setattr(matlab_mcp, "simulink_extension", lambda: "x")
    monkeypatch.setattr(matlab_mcp, "call_tool", lambda _name, args, **_k: sent.append(args) or {"content": []})
    for node, key in ((sim.run_matlab_if_present, "script_path"), (sim.run_simulink_if_present, "model_path")):
        for path in ("../x.m", str(tmp_path / "x.m"), *UNC):
            out = node({"id": "m", "problem": {key: path}}, {})
            assert out["ok"] is False and "inside the project folder" in out["error"]
        assert not sent
        node({"id": "m", "problem": {key: "sub/x.m"}}, {})
        assert sent.pop() == {key: str(project / "sub" / "x.m")}


@pytest.mark.parametrize("studio,create", [("control", "create_diagram"), ("digital", "create")])
def test_an_export_is_only_a_visible_json_file(project: Path, studio: str, create: str) -> None:
    sid = _call(f"{studio}_studio_{create}")[1]["session_id"]
    (project / ".vscode").mkdir()
    for name in ("run.bat", "x", "x.json.bat", ".x.json", ".vscode/x.json", "CON.json", "sub/../.vscode/x.json"):
        failed, body = _call(f"{studio}_studio_export", session_id=sid, path=name)
        assert failed or "error" in body, name
    assert sorted(p.name for p in project.iterdir()) == [".electrical-engineer", ".vscode"]
    assert not list((project / ".vscode").iterdir())
    assert _call(f"{studio}_studio_export", session_id=sid, path="Mine.JSON")[1]["path"] == str(project / "Mine.JSON")


def test_exports_work_when_the_project_is_itself_in_a_dot_folder(tmp_path: Path, monkeypatch) -> None:
    proj = tmp_path / ".trees" / "p"
    (proj / ".electrical-engineer").mkdir(parents=True)
    monkeypatch.chdir(proj)
    sid = _call("digital_studio_create")[1]["session_id"]
    assert _call("digital_studio_export", session_id=sid)[1]["path"] == str(proj / f"{sid}.diagram.json")


@pytest.mark.parametrize("studio,create", [("control", "create_diagram"), ("digital", "create")])
def test_export_replaces_only_its_own_file(project: Path, studio: str, create: str) -> None:
    from electrical_engineer.cli import main

    sid = _call(f"{studio}_studio_{create}")[1]["session_id"]
    mine = {"notes.json": '{"schema": "mine"}', "list.json": "[1]", "text.json": "my notes"}
    for name, text in mine.items():
        (project / name).write_text(text)
        used = [_call(f"{studio}_studio_export", session_id=sid, path=name)[1]["path"] for _ in range(2)]
        stem, suffix = name.split(".")
        assert used == [str(project / f"{stem}-2.{suffix}")] * 2  # its own copy is replaced, not multiplied
        assert (project / name).read_text() == text
    (project / "dir.json").mkdir()
    assert _call(f"{studio}_studio_export", session_id=sid, path="dir.json")[1]["path"].endswith("dir-2.json")
    assert main([f"{studio}-studio", "export", "--session", sid, "--out", "notes.json"]) == 0
    assert (project / "notes.json").read_text() == mine["notes.json"]
