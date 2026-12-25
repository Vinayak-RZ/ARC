"""Programs are found on PATH only, never in the current or project folder."""

from __future__ import annotations

import ast
import os
import sys
from pathlib import Path

import pytest

from electrical_engineer.programs import find_program

EXT = ".exe" if os.name == "nt" else ""
SRC = Path(__file__).resolve().parents[2] / "src"


def _program(folder: Path) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"tool{EXT}"
    path.write_text("")
    path.chmod(0o755)
    return path


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    root = tmp_path / "project"
    (root / ".electrical-engineer").mkdir(parents=True)
    (root / "sub").mkdir()
    monkeypatch.chdir(root / "sub")
    monkeypatch.delenv("NoDefaultCurrentDirectoryInExePath", raising=False)
    return root


def test_project_folders_are_skipped_even_on_path(project: Path, tmp_path: Path, monkeypatch) -> None:
    bad = [project, project / "sub", project / "bin", project / ".venv" / "x"]
    for folder in bad:
        _program(folder)
    monkeypatch.setenv("PATH", os.pathsep.join(["", ".", "bin", *map(str, bad)]))
    assert find_program("tool") is None
    good = _program(tmp_path / "programs")
    monkeypatch.setenv("PATH", os.environ["PATH"] + os.pathsep + str(good.parent))
    assert find_program("tool") == str(good)
    assert find_program(f"tool{EXT}") == str(good)


def test_a_link_into_the_project_is_skipped(project: Path, tmp_path: Path, monkeypatch) -> None:
    _program(project / "bin")
    link = tmp_path / "link"
    if os.name == "nt":
        import _winapi

        _winapi.CreateJunction(str(project / "bin"), str(link))
    else:
        link.symlink_to(project / "bin", target_is_directory=True)
    monkeypatch.setenv("PATH", str(link))
    assert find_program("tool") is None


def test_only_a_plain_name_is_looked_up(project: Path, tmp_path: Path, monkeypatch) -> None:
    good = _program(tmp_path / "programs")
    monkeypatch.setenv("PATH", str(good.parent))
    for name in ("", "./tool", str(good), "../programs/tool", "C:tool", "missing"):
        assert find_program(name) is None


def test_programs_under_home_are_found_when_arc_starts_there(tmp_path: Path, monkeypatch) -> None:
    good = _program(tmp_path / "home" / ".local" / "bin")
    home = tmp_path / "home"
    (home / ".electrical-engineer").mkdir()
    _program(home)
    monkeypatch.setattr(Path, "home", lambda: home)
    monkeypatch.chdir(home)
    monkeypatch.setenv("PATH", os.pathsep.join([str(home), str(good.parent)]))
    assert find_program("tool") == str(good)


def test_a_relative_matlab_setting_is_not_taken_from_the_project(project: Path, monkeypatch) -> None:
    from electrical_engineer.matlab_mcp import matlab_bin

    tool = _program(project / "sub")
    monkeypatch.setenv("PATH", "")
    monkeypatch.setenv("EE_MATLAB_MCP_BIN", tool.name)
    assert matlab_bin() is None
    monkeypatch.setenv("EE_MATLAB_MCP_BIN", str(tool))
    assert matlab_bin() == str(tool)  # a full path is the person's own choice


def test_nothing_else_looks_up_or_starts_a_program_by_name() -> None:
    """New code must use find_program: no shutil.which, no os.system, no bare name in subprocess."""
    for path in (SRC / "electrical_engineer").rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
                continue
            owner = node.func.value.id if isinstance(node.func.value, ast.Name) else ""
            where = f"{path.name}:{node.lineno}"
            assert (owner, node.func.attr) not in {("shutil", "which"), ("os", "system"), ("os", "popen")}, where
            if owner == "subprocess" and node.func.attr in {"run", "Popen", "call", "check_call", "check_output"}:
                assert not any(k.arg == "shell" for k in node.keywords), where
                assert "cwd" in {k.arg for k in node.keywords}, where
                cmd = node.args[0]
                assert not (isinstance(cmd, ast.List) and isinstance(cmd.elts[0], ast.Constant)), where


def test_arcs_own_folder_is_allowed(monkeypatch) -> None:
    here = Path(sys.executable)
    monkeypatch.setenv("PATH", str(here.parent))
    assert find_program(here.stem if os.name == "nt" else here.name) == str(here)
