"""Unit tests for Digital Studio schema, sync, validate, simulate, minimize."""

from __future__ import annotations

import tempfile
from pathlib import Path

from electrical_engineer.digital_studio.goldens import sequence_detector_101
from electrical_engineer.digital_studio.minimize import minimize_diagram
from electrical_engineer.digital_studio.schema import MAX_STATES, StudioError, parse_diagram
from electrical_engineer.digital_studio import session as session_mod
from electrical_engineer.digital_studio.simulate import simulate_sequence
from electrical_engineer.digital_studio.sync import table_from_fsm
from electrical_engineer.digital_studio.validate import validate


def test_parse_sequence_golden() -> None:
    d = parse_diagram(sequence_detector_101())
    assert d["schema"] == "arc.digital_studio.v1"
    assert len(d["fsm"]["states"]) == 4
    assert sum(1 for s in d["fsm"]["states"] if s["initial"]) == 1


def test_caps_states() -> None:
    raw = sequence_detector_101()
    for i in range(MAX_STATES + 1):
        raw["fsm"]["states"].append(
            {"id": f"X{i}", "x": 0, "y": 0, "label": f"X{i}", "output": "0", "initial": False}
        )
    try:
        parse_diagram(raw)
        raise AssertionError("expected StudioError")
    except StudioError as exc:
        assert "states" in str(exc).lower()


def test_table_sync_and_validate() -> None:
    d = table_from_fsm(sequence_detector_101())
    assert d["transition_table"]["rows"]
    v = validate(d)
    assert v["ok"], v["errors"]


def test_simulate_1011() -> None:
    d = table_from_fsm(sequence_detector_101())
    meta = d["meta"]
    result = simulate_sequence(d, str(meta["sim_example"]))
    assert result["ok"], result.get("errors")
    assert result["output_string"] == meta["sim_expected_output"]
    assert result["final_state"] == meta["sim_expected_final"]
    assert len(result["trace"]) == 4


def test_minimize_three_var() -> None:
    from electrical_engineer.digital_studio.goldens import kmap_three_var

    d = parse_diagram(kmap_three_var())
    out = minimize_diagram(d)
    assert out["ok"]
    assert out["literal_count"] >= 1
    assert "C" in out["sop"] or "c" in out["sop"].lower() or out["n_terms"] >= 1


def test_session_create(tmp_path: Path) -> None:
    # project_root based; use monkey via root arg
    payload = session_mod.create_session("Test", root=tmp_path, golden="sequence_detector_101")
    assert payload["session_id"].startswith("ds-")
    loaded = session_mod.load_session(payload["session_id"], root=tmp_path)
    assert loaded["diagram"]["title"] == "Test"
