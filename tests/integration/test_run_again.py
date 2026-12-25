"""Run again starts a real new run from the saved problem, with the changed numbers."""

import json

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app

FAULT = {"fault_type": "LG", "z1_pu": 0.1, "z2_pu": 0.1, "z0_pu": 0.3, "prompt": "LG fault current"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("EE_NO_SEED", "1")
    return TestClient(create_app(tmp_path))


def _saved(root, run_id, recipe_id, problem=None):
    d = root / "runs" / run_id
    d.mkdir(parents=True)
    (d / "summary.json").write_text(json.dumps({"recipe_id": recipe_id, "title": "t"}), encoding="utf-8")
    if problem is not None:
        (d / "problem.json").write_text(json.dumps(problem), encoding="utf-8")
    return d


def test_changed_numbers_give_a_new_run_with_a_new_answer(client, tmp_path):
    old = _saved(tmp_path, "old-1", "simulate-power-fault", FAULT)
    assert client.get("/api/runs/old-1").json()["rerun"]["editable"] == ["z1_pu", "z2_pu", "z0_pu"]
    out = client.post("/api/runs/old-1/run-again", json={"changes": {"z0_pu": 0.4}})
    assert out.status_code == 200, out.text
    new = tmp_path / "runs" / out.json()["run_id"]
    assert new != old
    # 3 E / (Z1 + Z2 + Z0) = 3 / 0.6
    assert json.loads((new / "evidentiary.json").read_text(encoding="utf-8"))["value"] == pytest.approx(5.0)
    assert json.loads((old / "problem.json").read_text(encoding="utf-8")) == FAULT


def test_what_cannot_be_run_again_says_so(client, tmp_path):
    _saved(tmp_path, "studio-1", "control-studio")
    assert client.get("/api/runs/studio-1").json()["rerun"]["recipe_id"] is None
    assert client.post("/api/runs/studio-1/run-again", json={}).status_code == 409
    for missing in ("nope", "..", "%2e%2e%2fold"):
        assert client.post(f"/api/runs/{missing}/run-again", json={}).status_code in (404, 405)


def test_bad_changes_are_refused(client, tmp_path):
    _saved(tmp_path, "old-1", "simulate-power-fault", FAULT)
    for changes in ({"z0_pu": "abc"}, {"z0_pu": True}, {"fault_type": 3}, {"cir": 1}, {"new": 1}):
        assert client.post("/api/runs/old-1/run-again", json={"changes": changes}).status_code == 400
    assert len(list((tmp_path / "runs").iterdir())) == 1


def test_a_problem_with_its_own_netlist_has_nothing_to_edit(client, tmp_path):
    """Changing r_ohm would leave the netlist, and so the simulated answer, as it was."""
    _saved(tmp_path, "rlc-1", "series-rlc-transient", {"r_ohm": 10, "cir": "* rlc\n.end\n"})
    assert client.get("/api/runs/rlc-1").json()["rerun"] == {"recipe_id": "series-rlc-transient", "editable": [], "names": {}, "fixed": True}
    assert client.post("/api/runs/rlc-1/run-again", json={"changes": {"r_ohm": 20}}).status_code == 400


def test_runs_land_where_the_server_reads_them(tmp_path, monkeypatch):
    """A project marker in a parent folder used to send new runs there, so the page said they were missing."""
    monkeypatch.setenv("EE_NO_SEED", "1")
    (tmp_path / ".electrical-engineer").mkdir()
    here = tmp_path / "lab" / "week1"
    here.mkdir(parents=True)
    client = TestClient(create_app(here))
    example = client.get("/api/examples").json()["examples"][0]["id"]
    run_id = client.post(f"/api/examples/{example}/run").json()["run_id"]
    assert client.get(f"/api/runs/{run_id}").status_code == 200
    assert not (tmp_path / "runs").exists()


def test_a_new_answer_is_not_compared_with_the_old_one(client, tmp_path):
    """The sample says 1591.549 Hz for 10 mH and 1 uF. Four times the inductance gives half that, and it is right."""
    from electrical_engineer.catalog import load_recipe_meta

    sample = load_recipe_meta("resonance-study")["sample_problem"]
    assert "expected" in sample
    _saved(tmp_path, "old-1", "resonance-study", sample)
    rerun = client.get("/api/runs/old-1").json()["rerun"]
    assert not {"expected", "tol"} & set(rerun["editable"])
    assert rerun["names"]["l"] == {"label": "Inductance", "unit": "H"}
    before = client.post("/api/runs/old-1/run-again", json={}).json()
    after = client.post("/api/runs/old-1/run-again", json={"changes": {"l": sample["l"] * 4}}).json()
    assert before["unchecked"] is False
    assert after["unchecked"] is False
    value = [json.loads((tmp_path / "runs" / r["run_id"] / "evidentiary.json").read_text(encoding="utf-8"))["value"] for r in (before, after)]
    assert value[1] == pytest.approx(value[0] / 2)
