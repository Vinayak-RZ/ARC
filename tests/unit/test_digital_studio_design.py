"""FSM design steps: encoding, state table, D flip-flop equations."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.digital_studio.design import design_fsm
from electrical_engineer.digital_studio.goldens import GOLDEN_TEMPLATES, GOLDENS
from electrical_engineer.digital_studio.schema import StudioError
from electrical_engineer.digital_studio.sync import table_from_fsm
from electrical_engineer.ui_server.app import create_app

FSM_IDS = [t["id"] for t in GOLDEN_TEMPLATES if t["view"] == "fsm"]


def _eqs(r: dict) -> dict[str, str]:
    return {e["target"]: e["sop"] for e in r["equations"]}


def test_moore_101_binary_matches_hand_derivation() -> None:
    # S0..S3 = 00,01,10,11. D1 = 1 for (S1,0)->S2, (S2,1)->S3, (S3,0)->S2; D0 = x; z = Q1 Q0.
    r = design_fsm(GOLDENS["sequence_detector_101"]())
    assert r["ok"] and not r["unchecked"] and r["machine_type"] == "moore"
    assert r["encoding"] == {
        "kind": "binary",
        "bits": ["Q1", "Q0"],
        "codes": {"S0": "00", "S1": "01", "S2": "10", "S3": "11"},
    }
    eq = _eqs(r)
    assert eq["D0"] == "x"
    assert eq["z"] == "Q1·Q0"
    assert set(eq["D1"].split(" + ")) == {"Q0·x'", "Q1·Q0'·x"}
    d1 = next(e for e in r["equations"] if e["target"] == "D1")
    assert d1["minterms"] == [2, 5, 6] and d1["vars"] == ["Q1", "Q0", "x"]
    assert "\\overline{x}" in d1["latex"]
    z = next(e for e in r["equations"] if e["target"] == "z")
    assert z["vars"] == ["Q1", "Q0"]  # Moore output depends on state only
    assert r["input_columns"] == ["0", "1"]
    s1 = next(row for row in r["state_table"] if row["state"] == "S1")
    assert s1["code"] == "01" and s1["output"] == "0"
    assert s1["next"]["0"] == {"state": "S2", "output": None}
    assert r["cost"]["flip_flops"] == 2 and r["cost"]["literals"] == 8
    assert r["checks"][0]["id"] == "equations_reproduce_table" and r["checks"][0]["ok"]


def test_mealy_101_output_depends_on_input() -> None:
    r = design_fsm(GOLDENS["sequence_detector_101_mealy"]())
    assert r["machine_type"] == "mealy" and not r["unchecked"]
    z = next(e for e in r["equations"] if e["target"] == "z")
    assert "x" in z["vars"] and "x" in z["sop"]
    row = r["state_table"][0]
    assert row["output"] is None and row["next"]["0"]["output"] in ("0", "1")


def test_one_hot_uses_n_flip_flops_and_gray_codes() -> None:
    r = design_fsm(GOLDENS["sequence_detector_101"](), "one_hot")
    assert r["cost"]["flip_flops"] == 4 and not r["unchecked"]
    assert r["encoding"]["codes"]["S0"] == "0001" and r["encoding"]["codes"]["S3"] == "1000"
    g = design_fsm(GOLDENS["sequence_detector_101"](), "gray")
    assert [g["encoding"]["codes"][s] for s in ("S0", "S1", "S2", "S3")] == ["00", "01", "11", "10"]
    with pytest.raises(StudioError):
        design_fsm(GOLDENS["sequence_detector_101"](), "johnson")


def test_vending_two_bit_input() -> None:
    r = design_fsm(GOLDENS["vending_machine"]())
    assert r["input_columns"] == ["00", "01", "10", "11"]
    assert not r["unchecked"] and all(e["vars"][-2:] == ["n", "d"] for e in r["equations"])


def test_multi_output_moore_names_bits() -> None:
    r = design_fsm(GOLDENS["traffic_light"]())
    assert [e["target"] for e in r["equations"] if e["kind"] == "output"] == ["phase1", "phase0"]
    assert not r["unchecked"]


def test_too_many_variables_is_unchecked() -> None:
    r = design_fsm(GOLDENS["counter_2bit"](), "one_hot")  # 4 + 1 = 5, fine
    assert not r["unchecked"]
    r = design_fsm(GOLDENS["vending_machine"](), "one_hot")  # 3 + 2 = 5, fine
    assert not r["unchecked"]
    d = GOLDENS["sequence_detector_101"]()
    d["inputs"] = ["a", "b", "c"]
    r = design_fsm(d, "one_hot")
    assert r["unchecked"] and r["equations"] == [] and not r["checks"][0]["ok"]
    assert "at most 6" in r["checks"][0]["detail"]


@pytest.mark.parametrize("gid", FSM_IDS)
@pytest.mark.parametrize("enc", ["binary", "gray", "one_hot"])
def test_equations_reproduce_table_for_all_goldens(gid: str, enc: str) -> None:
    r = design_fsm(GOLDENS[gid](), enc)
    assert r["checks"][0]["ok"], r["checks"]
    assert r["unchecked"] is False and r["equations"]


def test_moore_table_output_is_present_state_output() -> None:
    d = table_from_fsm(GOLDENS["sequence_detector_101"]())
    rows = {(r["state"], r["input"]): r for r in d["transition_table"]["rows"]}
    assert rows[("S3", "0")]["output"] == "1"  # present state S3 outputs 1
    assert rows[("S2", "1")]["output"] == "0"  # next state S3 outputs 1, present S2 does not


def test_design_route(tmp_path) -> None:
    client = TestClient(create_app(tmp_path))
    sid = client.post("/api/digital-studio/sessions", json={"golden": "sequence_detector_101"}).json()["session_id"]
    r = client.post(f"/api/digital-studio/sessions/{sid}/design")
    assert r.status_code == 200 and r.json()["encoding"]["kind"] == "binary" and not r.json()["unchecked"]
    r = client.post(f"/api/digital-studio/sessions/{sid}/design", json={"encoding": "one_hot"})
    assert r.json()["cost"]["flip_flops"] == 4
    r = client.post(f"/api/digital-studio/sessions/{sid}/design", json={"encoding": "bogus"})
    assert r.status_code == 400
