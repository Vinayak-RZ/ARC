"""An assistant's runs are saved in the student's project, never in Arc's own folder."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from electrical_engineer import vertical_pack
from electrical_engineer.paths import install_root

ARC = install_root()


def _start(args: list[str], cwd: Path, home: Path) -> tuple[dict, str, str]:
    """Run the server as an assistant would; returns (initialize result, run id, stderr)."""
    call = {"name": "run_workflow", "arguments": {"workflow_id": "solve-circuit-problem"}}
    lines = [
        {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": call},
    ]
    env = {**os.environ, "HOME": str(home), "USERPROFILE": str(home), "PYTHONPATH": str(ARC / "src")}
    done = subprocess.run(
        [sys.executable, "-m", "electrical_engineer", *args],
        input="".join(json.dumps(line) + "\n" for line in lines),
        cwd=cwd, env=env, capture_output=True, text=True, timeout=120, check=True,
    )
    first, second = (json.loads(line)["result"] for line in done.stdout.splitlines())
    return first, json.loads(second["content"][0]["text"])["run_id"], done.stderr


@pytest.fixture
def home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    folder = tmp_path / "home"
    folder.mkdir()
    monkeypatch.setenv("HOME", str(folder))
    monkeypatch.setenv("USERPROFILE", str(folder))
    return folder


def _installed(into: Path) -> list[str]:
    vertical_pack.install_pack(into, host="claude")
    return json.loads((into / ".mcp.json").read_text(encoding="utf-8"))["mcpServers"]["electrical-engineer"]["args"]


@pytest.mark.parametrize("where", ["arc", "home", "project"])
def test_installed_command_saves_in_the_project(where: str, tmp_path: Path, home: Path, monkeypatch) -> None:
    monkeypatch.setattr(vertical_pack, "find_program", lambda _name: None)
    project = tmp_path / "my home work"
    args = _installed(project)
    serve = ["mcp", "--project", str(project)]
    assert args[:4] == ["run", "--project", str(ARC), "electrical-engineer"]  # uv: keeps the folder
    assert args[4:] == serve
    hello, run_id, _err = _start(args[4:], {"arc": ARC, "home": home, "project": project}[where], home)
    assert (project / "runs" / run_id).is_dir()
    assert "instructions" not in hello


@pytest.mark.parametrize("where", ["arc", "home"])
def test_no_project_folder_uses_the_users_workspace_and_says_so(where: str, home: Path) -> None:
    hello, run_id, err = _start(["mcp"], ARC if where == "arc" else home, home)
    workspace = home / ".local/share/electrical-engineer/workspace"
    assert (workspace / "runs" / run_id).is_dir()
    assert not (ARC / "runs" / run_id).exists()
    assert str(workspace) in hello["instructions"]
    assert str(workspace) in err


def test_settings_for_every_project_use_the_open_folder(tmp_path: Path, home: Path) -> None:
    args = _installed(home)
    assert args[-1] == "mcp"
    project = tmp_path / "hw"
    project.mkdir()
    hello, run_id, _err = _start(["mcp"], project, home)
    assert (project / "runs" / run_id).is_dir()
    assert "instructions" not in hello


def test_a_project_that_moved_falls_back_to_the_open_folder(tmp_path: Path, home: Path) -> None:
    project = tmp_path / "hw"
    project.mkdir()
    hello, run_id, _err = _start(["mcp", "--project", str(tmp_path / "gone")], project, home)
    assert (project / "runs" / run_id).is_dir()
    assert "not there any more" in hello["instructions"]
