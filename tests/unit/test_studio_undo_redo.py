"""Undo/redo walk the edit history in both studios (regression: redo was always empty and the
first undo after create did nothing)."""

from __future__ import annotations

import copy
import json

import pytest

from electrical_engineer.control_studio import session as cs
from electrical_engineer.digital_studio import session as ds


def _digital_edit(diagram: dict, label: str) -> dict:
    d = copy.deepcopy(diagram)
    d["fsm"]["states"][0]["label"] = label
    return d


def _control_edit(diagram: dict, label: str) -> dict:
    d = copy.deepcopy(diagram)
    d["blocks"][0]["label"] = label
    return d


STUDIOS = [
    pytest.param(ds, "sequence_detector_101", _digital_edit, lambda d: d["fsm"]["states"][0]["label"], id="digital"),
    pytest.param(cs, None, _control_edit, lambda d: d["blocks"][0].get("label"), id="control"),
]


def _create(mod, golden, root):
    if golden:
        return mod.create_session("t", root, golden=golden)
    templates = __import__(
        "electrical_engineer.control_studio.goldens", fromlist=["GOLDENS"]
    ).GOLDENS
    return mod.create_session("t", root, golden=next(iter(templates)))


@pytest.mark.parametrize(("mod", "golden", "edit", "read"), STUDIOS)
def test_undo_redo_walks_history(tmp_path, mod, golden, edit, read):
    created = _create(mod, golden, tmp_path)
    sid = created["session_id"]
    initial = read(created["diagram"])

    with pytest.raises(mod.StudioError):
        mod.undo(sid, root=tmp_path)  # nothing to undo right after create

    a = mod.apply_diagram(sid, edit(created["diagram"], "A"), author="human", op="edit", root=tmp_path)
    mod.apply_diagram(sid, edit(a["diagram"], "B"), author="human", op="edit", root=tmp_path)

    assert read(mod.undo(sid, root=tmp_path)["diagram"]) == "A"
    assert read(mod.undo(sid, root=tmp_path)["diagram"]) == initial
    with pytest.raises(mod.StudioError):
        mod.undo(sid, root=tmp_path)

    assert read(mod.redo(sid, root=tmp_path)["diagram"]) == "A"
    assert read(mod.redo(sid, root=tmp_path)["diagram"]) == "B"
    with pytest.raises(mod.StudioError):
        mod.redo(sid, root=tmp_path)

    # undo then a fresh edit discards the redo branch
    mod.undo(sid, root=tmp_path)
    mod.apply_diagram(
        sid, edit(mod.load_session(sid, tmp_path)["diagram"], "C"), author="human", op="edit", root=tmp_path
    )
    with pytest.raises(mod.StudioError):
        mod.redo(sid, root=tmp_path)
    assert read(mod.undo(sid, root=tmp_path)["diagram"]) == "A"
    assert read(mod.load_session(sid, tmp_path)["diagram"]) == "A"


def test_digital_rapid_edits_to_one_target_are_one_undo_step(tmp_path):
    created = ds.create_session("t", tmp_path, golden="sequence_detector_101")
    sid = created["session_id"]
    d = created["diagram"]
    for label in ("2", "25", "250"):  # typing a value digit by digit
        r = ds.apply_diagram(sid, _digital_edit(d, label), author="human", op="edit_state", target="S0", root=tmp_path)
    assert r["can_undo"] is True and r["can_redo"] is False
    back = ds.undo(sid, root=tmp_path)
    assert back["diagram"]["fsm"]["states"][0]["label"] == d["fsm"]["states"][0]["label"]
    assert back["can_undo"] is False and back["can_redo"] is True
    assert ds.redo(sid, root=tmp_path)["diagram"]["fsm"]["states"][0]["label"] == "250"


def test_digital_edits_to_different_targets_stay_separate(tmp_path):
    created = ds.create_session("t", tmp_path, golden="sequence_detector_101")
    sid = created["session_id"]
    a = ds.apply_diagram(sid, _digital_edit(created["diagram"], "A"), author="human", op="edit_state", target="S0", root=tmp_path)
    b = copy.deepcopy(a["diagram"])
    b["fsm"]["states"][1]["label"] = "B"
    ds.apply_diagram(sid, b, author="human", op="edit_state", target="S1", root=tmp_path)
    assert ds.undo(sid, root=tmp_path)["diagram"]["fsm"]["states"][1]["label"] != "B"
    assert ds.load_session(sid, tmp_path)["diagram"]["fsm"]["states"][0]["label"] == "A"


def test_digital_unchanged_save_is_not_an_undo_step_and_keeps_redo(tmp_path):
    created = ds.create_session("t", tmp_path, golden="sequence_detector_101")
    sid = created["session_id"]
    a = ds.apply_diagram(sid, _digital_edit(created["diagram"], "A"), author="human", op="edit", root=tmp_path)
    back = ds.undo(sid, root=tmp_path)
    same = ds.apply_diagram(sid, back["diagram"], author="human", op="set_view", root=tmp_path)
    assert same["can_redo"] is True
    assert ds.redo(sid, root=tmp_path)["diagram"] == a["diagram"]


def test_undo_skips_duplicate_snapshots_in_old_sessions(tmp_path):
    created = ds.create_session("t", tmp_path, golden="sequence_detector_101")
    sid = created["session_id"]
    a = ds.apply_diagram(sid, _digital_edit(created["diagram"], "A"), author="human", op="edit", root=tmp_path)
    # simulate a session saved by the old code: every snapshot pushed twice
    payload = ds.load_session(sid, tmp_path)
    payload["undo_stack"] = [s for s in payload["undo_stack"] for _ in (0, 1)]
    ds.save_session(sid, payload, tmp_path)

    restored = ds.undo(sid, root=tmp_path)["diagram"]
    assert restored["fsm"]["states"][0]["label"] != "A"
    assert json.dumps(restored, sort_keys=True) != json.dumps(a["diagram"], sort_keys=True)


def test_digital_saves_unwired_gates_so_they_can_be_undone(tmp_path):
    """A gate just dropped from the palette has no wires yet; saving it must work (and undo it)."""
    created = ds.create_session("t", tmp_path, golden="full_adder_carry")
    sid = created["session_id"]
    d = copy.deepcopy(created["diagram"])
    d["logic"]["gates"].append({"id": "g9", "type": "NOT", "inputs": [], "tpd_ns": 1, "x": 0, "y": 0})
    d["logic"]["outputs"].append({"id": "Q", "from": "", "x": 0, "y": 0})
    saved = ds.apply_diagram(sid, d, author="human", op="add_gate", root=tmp_path)
    assert any(g["id"] == "g9" and g["inputs"] == [] for g in saved["diagram"]["logic"]["gates"])
    assert saved["can_undo"] is True
    back = ds.undo(sid, root=tmp_path)["diagram"]
    assert all(g["id"] != "g9" for g in back["logic"]["gates"])


def test_strict_analysis_still_rejects_unwired_gates():
    from electrical_engineer.digital_studio.goldens import GOLDENS
    from electrical_engineer.digital_studio.schema import StudioError
    from electrical_engineer.digital_studio.timing import analyze

    logic = copy.deepcopy(GOLDENS["full_adder_carry"]()["logic"])
    logic["gates"].append({"id": "g9", "type": "NOT", "inputs": [], "tpd_ns": 1})
    with pytest.raises(StudioError):
        analyze(logic)
