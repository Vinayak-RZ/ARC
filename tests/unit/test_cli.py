import json
from pathlib import Path

import pytest

from electrical_engineer.cli import COMMANDS, build_parser, main


def test_help_lists_commands() -> None:
    text = build_parser().format_help()
    for cmd in COMMANDS:
        assert cmd in text


def test_version_flag() -> None:
    try:
        main(["--version"])
    except SystemExit as exc:
        assert exc.code == 0
    else:
        raise AssertionError("expected SystemExit")


def test_ui_accepts_run_flag() -> None:
    ns = build_parser().parse_args(["ui", "--run", "brpx-1"])
    assert ns.run == "brpx-1"


@pytest.mark.parametrize(
    ("argv", "expected"),
    [
        (["run", "nope"], "unknown workflow 'nope'"),
        (["run", "solve-circuit-problem"], "problem.json"),
        (["run"], "problem.json"),
        (["control-studio", "validate", "--session", "nope"], "nope"),
        (["digital-studio", "validate", "--session", "nope"], "nope"),
        (["syllabus", "rectifier", "--params", "{bad"], "--params is not valid JSON"),
        (["lab", "finish", "--problem", "{bad"], "--problem is not valid JSON"),
        (["lab", "finish", "--problem", "[1]"], "--problem must be a JSON object"),
        (["lab", "simulate", "--problem", "{bad"], "--problem is not valid JSON"),
        (["provenance", "audit", "missing.md"], "missing.md"),
        (["reference", "engine", "idmt", "{bad"], "not valid JSON"),
        (["reference", "engine", "idmt", "[1]"], "must be a JSON object"),
        (["studio", "call", "signals_studio_get_state", "--args", "{bad"], "--args is not valid JSON"),
        (["hosts", "install", "--into", "problem.json"], "problem.json"),
    ],
)
@pytest.mark.parametrize("problem", ["{bad", "[1]"])
def test_bad_input_is_one_plain_line(
    argv: list[str], expected: str, problem: str, tmp_path: Path, monkeypatch, capsys
) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("EE_DEBUG", raising=False)
    (tmp_path / "problem.json").write_text(problem, encoding="utf-8")
    if argv[:2] == ["run", "nope"]:
        (tmp_path / "problem.json").unlink()
    assert main(argv) != 0
    err = capsys.readouterr().err.strip()
    assert expected in err
    assert len(err.splitlines()) == 1
    assert "Traceback" not in err
    assert not (tmp_path / "runs").exists()


def test_run_still_reads_problem_json(tmp_path: Path, monkeypatch, capsys) -> None:
    monkeypatch.chdir(tmp_path)
    problem = {"kind": "voltage_divider", "vin": 9, "r1": 2000, "r2": 1000}
    (tmp_path / "problem.json").write_text(json.dumps(problem), encoding="utf-8")
    assert main(["run", "solve-circuit-problem"]) == 0
    assert '"value": 3.0' in capsys.readouterr().out
