"""A problem that leaves inputs out is never answered from built-in example values."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.catalog import list_workflow_ids
from electrical_engineer.runner.execute import execute
from electrical_engineer.ui_server.app import _UI_EXAMPLES, create_app


@pytest.mark.parametrize("recipe_id", sorted(list_workflow_ids()))
def test_text_alone_is_never_a_checked_answer(recipe_id: str, tmp_path: Path) -> None:
    summary = execute(recipe_id, run_root=tmp_path, problem={"prompt": "find the answer"})["summary"]
    assert summary["unchecked"] is True
    assert summary["value"] is None


@pytest.mark.parametrize(
    ("prompt", "subject", "named"),
    [
        ("9 V, 2k and 1k divider", "circuits", ("vin", "r1", "r2")),
        ("speed of a 240 V dc motor", "machines", ("v_dc", "ra_ohm", "k_torque", "t_load_nm")),
        ("bode plot of 10/(s+2)", "control", ("tf",)),
        ("fault current for my generator", "power", ("fault_type", "z1_pu")),
        ("equal area swing for H = 3", "power", ("h_mj_mva", "pm_pu")),
        ("current through 3 ohm at 6 V", "circuits", ()),
    ],
)
def test_ask_box_names_the_missing_inputs(
    prompt: str, subject: str, named: tuple[str, ...], tmp_path: Path
) -> None:
    client = TestClient(create_app(tmp_path))
    out = client.post("/api/problems", json={"prompt": prompt, "subject": subject}).json()
    assert out["unchecked"] is True
    run = client.get(f"/api/runs/{out['run_id']}").json()
    steps = " ".join(step["result"] for step in run["work_steps"])
    for key in named:
        assert f"({key})" in out["message"]
        assert f"({key})" in steps
    if named:
        assert run["observation_excerpt"]["unchecked_reason"] == "missing-inputs"
        assert not (tmp_path / "runs" / out["run_id"] / "artifact.svg").exists()


@pytest.mark.parametrize(
    ("recipe_id", "problem", "missing"),
    [
        ("simulate-power-fault", {"fault_type": "LG", "z1_pu": 0.2, "z2_pu": 0.2}, ["z0_pu"]),
        ("solve-drives-problem", {"kind": "dc", "v_dc": 240, "ra_ohm": 1, "t_load_nm": 5}, ["k_torque"]),
        ("smib-swing-study", {"pm_pu": 0.8, "h_mj_mva": 3}, ["f0_hz", "pmax_pre_pu"]),
        ("ed-lambda-study", {"PD": 400}, ["units"]),
        ("derive-circuit", {"kind": "series_rlc", "r_ohm": 5, "l_h": 0.01, "v_step": 5}, ["c_f"]),
    ],
)
def test_one_missing_input_is_named_not_assumed(
    recipe_id: str, problem: dict, missing: list[str], tmp_path: Path
) -> None:
    summary = execute(recipe_id, run_root=tmp_path, problem=problem)["summary"]
    assert summary["unchecked"] is True
    for key in missing:
        assert f"({key})" in summary["message"]


def test_symmetrical_and_line_faults_need_only_their_own_impedances(tmp_path: Path) -> None:
    for problem in ({"fault_type": "3PH", "z1_pu": 0.2}, {"fault_type": "LL", "z1_pu": 0.2, "z2_pu": 0.2}):
        summary = execute("simulate-power-fault", run_root=tmp_path, problem=problem)["summary"]
        assert summary["unchecked"] is False


def test_zero_load_torque_is_not_replaced_by_the_example_load(tmp_path: Path) -> None:
    problem = {"kind": "dc", "v_dc": 120, "ra_ohm": 1, "k_torque": 0.5, "t_load_nm": 0}
    summary = execute("solve-drives-problem", run_root=tmp_path, problem=problem)["summary"]
    assert summary["unchecked"] is False
    assert summary["value"] == pytest.approx(240 * 60 / (2 * 3.141592653589793))


@pytest.mark.parametrize("example", _UI_EXAMPLES, ids=lambda ex: ex["id"])
def test_examples_give_every_input(example: dict, tmp_path: Path) -> None:
    summary = execute(example["recipe_id"], run_root=tmp_path, problem=dict(example["problem"]))["summary"]
    assert "missing_inputs" not in summary
