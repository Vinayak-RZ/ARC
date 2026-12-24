"""Signals workspaces on the kernel SessionStore: undo/redo, navigation, notes, runs, export, CLI."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.mcp_tools import handle_tool
from electrical_engineer.signals_studio.schema import DEFAULTS, SignalsStudioError
from electrical_engineer.ui_server.app import create_app


def call(root: Path, name: str, **args):
    return handle_tool(name, args, root=root)


def test_undo_and_redo_step_through_student_and_agent_edits(tmp_path):
    call(tmp_path, "signals_studio_set", view="sampling", params={"f": 7})
    state_mod.apply_change(author="human", view="sampling", params={"fs": 25}, root=tmp_path)
    back = call(tmp_path, "signals_studio_undo")
    assert back["views"]["sampling"]["fs"] == DEFAULTS["sampling"]["fs"] and back["can_redo"]
    assert call(tmp_path, "signals_studio_undo")["views"]["sampling"]["f"] == DEFAULTS["sampling"]["f"]
    assert "nothing to undo" in call(tmp_path, "signals_studio_undo")["error"]
    again = call(tmp_path, "signals_studio_redo")
    assert again["views"]["sampling"]["f"] == 7 and again["can_undo"]


def test_opening_a_view_is_not_an_undo_step(tmp_path):
    call(tmp_path, "signals_studio_set", view="series", params={"N": 9})
    call(tmp_path, "signals_studio_show", view="laplace")
    st = state_mod.load_state(tmp_path)
    assert st["view"] == "laplace"
    undone = state_mod.undo(root=tmp_path)
    assert undone["views"]["series"]["N"] == DEFAULTS["series"]["N"] and undone["view"] == "laplace"


def test_slider_drag_is_one_undo_step(tmp_path):
    for fs in (5, 6, 7, 8):
        state_mod.apply_change(author="human", view="sampling", params={"fs": fs}, root=tmp_path)
    assert state_mod.undo(root=tmp_path)["views"]["sampling"]["fs"] == DEFAULTS["sampling"]["fs"]


def test_one_revision_per_agent_call_and_the_log_names_the_author(tmp_path):
    start = state_mod.load_state(tmp_path)["revision"]
    out = call(tmp_path, "signals_studio_set", view="filters", params={"W": 3})
    assert out["revision"] == start + 1
    log = state_mod.load_state(tmp_path)["log"]
    assert log[-1]["author"] == "agent" and log[-1]["opened"] == "filters" and log[-1]["changed"] == {"W": 3.0}


def test_workspaces_are_separate_and_listed(tmp_path):
    other = call(tmp_path, "signals_studio_open_workspace", workspace="lab-2", title="Lab 2")
    assert other["workspace"] == "lab-2" and other["title"] == "Lab 2"
    call(tmp_path, "signals_studio_set", workspace="lab-2", view="sampling", params={"f": 9})
    assert state_mod.load_state(tmp_path)["views"]["sampling"]["f"] == DEFAULTS["sampling"]["f"]
    assert state_mod.load_state(tmp_path, workspace="lab-2")["views"]["sampling"]["f"] == 9
    names = {w["workspace"] for w in call(tmp_path, "signals_studio_list_workspaces")["workspaces"]}
    assert {"default", "lab-2"} <= names
    with pytest.raises(SignalsStudioError, match="letters, digits"):
        state_mod.load_state(tmp_path, workspace="../etc")


def test_a_run_workspace_exports_into_the_run(tmp_path):
    ws = call(tmp_path, "signals_studio_open_workspace", run_id="brpx-7")
    assert ws["workspace"] == "run-brpx-7" and ws["run_binding"] == {"run_id": "brpx-7"}
    out = call(tmp_path, "signals_studio_export", workspace="run-brpx-7", view="sampling")
    assert Path(out["dir"]) == tmp_path / "runs" / "brpx-7" / "signals_studio"
    assert {"state.json", "sampling.readouts.json"} <= set(out["files"])
    readouts = json.loads((Path(out["dir"]) / "sampling.readouts.json").read_text(encoding="utf-8"))
    assert any(r["id"] == "alias" for r in readouts["readouts"])


def test_notes_are_kept_and_shown(tmp_path):
    out = call(tmp_path, "signals_studio_add_note", text="Compare with problem 3", view="sampling")
    assert out["notes"][-1]["text"] == "Compare with problem 3" and out["notes"][-1]["author"] == "agent"
    assert "1 to 2000" in call(tmp_path, "signals_studio_add_note", text="  ")["error"]
    # a note is not an undo step
    with pytest.raises(SignalsStudioError, match="nothing to undo"):
        state_mod.undo(root=tmp_path)


def test_an_old_state_json_moves_into_the_default_workspace(tmp_path):
    d = tmp_path / ".electrical-engineer" / "signals_studio"
    d.mkdir(parents=True)
    (d / "state.json").write_text(json.dumps({"revision": 12, "view": "laplace", "views": {"series": {"N": 21}}}), encoding="utf-8")
    st = state_mod.load_state(tmp_path)
    assert st["view"] == "laplace" and st["views"]["series"]["N"] == 21
    assert st["views"]["series"]["wave"] == DEFAULTS["series"]["wave"]


def test_routes_cover_undo_workspaces_notes_readouts_and_export(tmp_path):
    client = TestClient(create_app(tmp_path))
    client.put("/api/signals/state", json={"view": "sampling", "params": {"f": 7, "fs": 10}})
    assert client.post("/api/signals/undo").json()["can_redo"] is True
    assert client.post("/api/signals/redo").json()["views"]["sampling"]["f"] == 7
    assert client.post("/api/signals/redo").status_code == 409
    alias = next(r for r in client.get("/api/signals/readouts", params={"view": "sampling"}).json()["readouts"] if r["id"] == "alias")
    assert alias["value"] == pytest.approx(3) and alias["status"] == "verified"
    opened = client.post("/api/signals/workspaces", json={"workspace": "hw", "title": "Homework"}).json()
    assert opened["workspace"] == "hw"
    assert client.put("/api/signals/state", params={"workspace": "hw"}, json={"view": "series", "params": {"N": 3}}).json()["workspace"] == "hw"
    assert any(w["workspace"] == "hw" for w in client.get("/api/signals/workspaces").json()["workspaces"])
    assert client.post("/api/signals/notes", json={"text": "check the alias"}).json()["notes"][-1]["author"] == "human"
    files = client.post("/api/signals/export", json={"view": "sampling"}).json()["files"]
    assert client.get("/api/signals/export/sampling.readouts.json").status_code == 200
    assert "state.json" in files and client.get("/api/signals/export/..%2Fsecret.json").status_code == 404


def test_signals_cli_drives_the_same_workspace(tmp_path, monkeypatch, capsys):
    from electrical_engineer.cli import main

    monkeypatch.chdir(tmp_path)
    assert main(["signals-studio", "set", "--view", "sampling", "--params", '{"f": 7, "fs": 10}']) == 0
    out = json.loads(capsys.readouterr().out)
    assert any(r["id"] == "alias" and r["status"] == "verified" for r in out["results"]["sampling"]["readouts"])
    assert main(["signals-studio", "undo"]) == 0 and json.loads(capsys.readouterr().out)["can_redo"] is True
    assert main(["signals-studio", "set", "--view", "sampling", "--params", "{bad"]) == 2
    assert main(["signals-studio", "set", "--view", "sampling", "--params", '{"fs": -1}']) == 1


def test_syllabus_signals_forwards_to_the_studio():
    from electrical_engineer.studio_kernel.simulators import run

    out = run("signals", {"kind": "sampling", "f_hz": 7, "fs_hz": 10, "skip_svg": True})
    assert out["alias_hz"] == pytest.approx(3)  # the old field, for one release
    studio = out["signals_studio"]
    assert studio["view"] == "sampling" and "deprecated" in out
    assert next(r for r in studio["readouts"] if r["id"] == "alias")["status"] == "verified"
    conv = run("signals", {"kind": "convolution", "x": [1, 2], "h": [1, 1]})
    assert conv["y"] == [1, 3, 2] and conv["signals_studio"]["params"]["x_values"] == [1, 2]


SOUND = {"title": "Homework", "views": {"series": {"N": 21}, "sampling": {"f": 9.0}}}


@pytest.mark.parametrize(
    ("content", "series_n", "sampling_f", "title"),
    [
        ('{"diagram": {"views": {"ser', 5, 3.0, "Default workspace"),
        ("", 5, 3.0, "Default workspace"),
        ("[1, 2]", 5, 3.0, "Default workspace"),
        (json.dumps({"revision": 3}), 5, 3.0, "Default workspace"),
        (json.dumps({"revision": 3, "diagram": {**SOUND, "views": {**SOUND["views"], "series": "abc"}}}), 5, 9.0, "Homework"),
        (json.dumps({"revision": 3, "diagram": {**SOUND, "views": {**SOUND["views"], "series": [1]}}}), 5, 9.0, "Homework"),
        (json.dumps({"revision": 3, "diagram": {**SOUND, "views": {"series": {"N": "abc"}, "sampling": {"f": 9.0}}}}), 5, 9.0, "Homework"),
        (json.dumps({"revision": 3, "diagram": SOUND, "op_log": "text"}), 21, 9.0, "Homework"),
    ],
)
def test_a_damaged_workspace_opens_and_the_damaged_file_is_kept(tmp_path, content, series_n, sampling_f, title):
    folder = tmp_path / ".electrical-engineer" / "signals_studio"
    folder.mkdir(parents=True)
    (folder / "sg-default.json").write_text(content, encoding="utf-8")
    client = TestClient(create_app(tmp_path))
    for _ in range(2):
        st = client.get("/api/signals/state")
        assert st.status_code == 200, st.text
        body = st.json()
        assert (body["views"]["series"]["N"], body["views"]["sampling"]["f"], body["title"]) == (series_n, sampling_f, title)
        assert "damaged" in body["notes"][-1]["text"] and len(body["notes"]) == 1
    assert client.put("/api/signals/state", json={"view": "sampling", "params": {"fs": 50}}).status_code == 200
    kept = [p for p in folder.iterdir() if ".damaged-" in p.name]
    assert len(kept) == 1 and kept[0].read_text(encoding="utf-8") == content
    assert [w["workspace"] for w in client.get("/api/signals/workspaces").json()["workspaces"]] == ["default"]


@pytest.mark.parametrize("bad", ['{"views": {"ser', json.dumps({"views": {"series": "abc", "sampling": {"f": 9.0}}}), json.dumps({"views": {"series": [1]}})])
def test_a_damaged_old_state_json_opens_and_is_left_alone(tmp_path, bad):
    folder = tmp_path / ".electrical-engineer" / "signals_studio"
    folder.mkdir(parents=True)
    (folder / "state.json").write_text(bad, encoding="utf-8")
    st = state_mod.load_state(tmp_path)
    assert st["views"]["series"]["N"] == DEFAULTS["series"]["N"]
    assert st["views"]["sampling"]["f"] == (9.0 if "9.0" in bad else DEFAULTS["sampling"]["f"])
    assert (folder / "state.json").read_text(encoding="utf-8") == bad
