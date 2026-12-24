"""Workspaces: bind, list, confine, send, sidecar, and the desktop-only gate (issue 88)."""

from __future__ import annotations

import base64
import hashlib
import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.workspaces import store
from electrical_engineer.workspaces.store import WorkspaceError
from electrical_engineer.workspaces.targets import (
    BY_ID,
    TARGETS,
    quantities,
    read_values,
    suggest,
    suggest_values,
)

HEAD = {"X-Arc-Desktop": "t0ken"}
PDF = b"%PDF-1.4\n%fake but never parsed by the server\n"


@pytest.fixture
def folder(tmp_path, monkeypatch) -> Path:
    home = tmp_path / "home"
    home.mkdir()
    monkeypatch.setattr(Path, "home", lambda: home)
    course = tmp_path / "EEN-201"
    (course / "week 1").mkdir(parents=True)
    (course / "week 1" / "lecture3.pdf").write_bytes(PDF)
    (course / "notes.md").write_text("# n", encoding="utf-8")
    (course / "holiday.jpg").write_bytes(b"x")
    return course


def _client(tmp_path, monkeypatch, token="t0ken") -> TestClient:
    from electrical_engineer.ui_server.app import create_app

    monkeypatch.setenv("EE_NO_SEED", "1")
    if token:
        monkeypatch.setenv("ARC_DESKTOP_TOKEN", token)
    else:
        monkeypatch.delenv("ARC_DESKTOP_TOKEN", raising=False)
    cwd = tmp_path / "app"
    cwd.mkdir(exist_ok=True)
    return TestClient(create_app(cwd))


def _body(**over) -> dict:
    return {
        "path": "week 1/lecture3.pdf",
        "target": "ohms-law",
        "values": {"v": "24", "r": "6"},
        "selection": {"page": 2, "text": "A 24 V source drives a 6 ohm resistor."},
        "rights": True,
        **over,
    }


def test_web_build_has_no_workspace_routes(tmp_path, monkeypatch, folder):
    assert _client(tmp_path, monkeypatch, token="").get("/api/workspaces", headers=HEAD).status_code == 404


def test_every_route_needs_the_desktop_token(tmp_path, monkeypatch, folder):
    c = _client(tmp_path, monkeypatch)
    paths = [r for r in c.app.openapi()["paths"].items() if r[0].startswith("/api/workspaces")]
    assert len(paths) >= 7
    for path, methods in paths:
        for method in methods:
            for headers in ({}, {"X-Arc-Desktop": "wrong"}):
                r = c.request(method, path.replace("{workspace_id}", "x"), headers=headers, json={}, params={"path": "a.pdf"})
                assert r.status_code == 403, (method, path)


def test_bind_survives_a_restart_and_keeps_the_index_out_of_the_folder(tmp_path, monkeypatch, folder):
    before = sorted(p.name for p in folder.rglob("*"))
    ws = _client(tmp_path, monkeypatch).post("/api/workspaces", headers=HEAD, json={"path": str(folder)}).json()["workspace"]
    again = _client(tmp_path, monkeypatch)
    assert [w["id"] for w in again.get("/api/workspaces", headers=HEAD).json()["workspaces"]] == [ws["id"]]
    out = again.get(f"/api/workspaces/{ws['id']}/files", headers=HEAD).json()
    assert {f["path"]: f["kind"] for f in out["files"]} == {"week 1/lecture3.pdf": "pdf", "notes.md": "note"}
    assert sorted(p.name for p in folder.rglob("*")) == before


def test_rebinding_does_not_duplicate_and_forget_leaves_files(folder):
    a = store.bind(str(folder))
    assert store.bind(str(folder))["id"] == a["id"]
    assert len(store.recent()) == 1
    store.forget(a["id"])
    assert store.recent() == [] and (folder / "notes.md").is_file()


def test_bind_refuses_drives_home_and_missing(folder):
    for bad in (folder.anchor, str(Path.home()), str(folder / "nope"), "relative", ""):
        with pytest.raises(WorkspaceError):
            store.bind(bad)


def test_moved_folder_is_listed_as_unavailable(folder):
    ws = store.bind(str(folder))
    folder.rename(folder.with_name("moved"))
    assert store.recent()[0]["available"] is False
    with pytest.raises(WorkspaceError):
        store.root_of(ws["id"])


def test_outside_changes_move_the_revision(folder):
    first = store.list_files(folder)["revision"]
    assert store.list_files(folder)["revision"] == first
    (folder / "notes.md").write_text("# changed outside", encoding="utf-8")
    second = store.list_files(folder)["revision"]
    (folder / "new.pdf").write_bytes(PDF)
    third = store.list_files(folder)["revision"]
    (folder / "new.pdf").unlink()
    assert len({first, second, third}) == 3 and store.list_files(folder)["revision"] == second


def test_paths_cannot_leave_the_workspace(tmp_path, folder):
    (tmp_path / "secret.pdf").write_bytes(PDF)
    for bad in ("../secret.pdf", str(tmp_path / "secret.pdf"), "week 1", "", "holiday.jpg", "a\0.pdf"):
        with pytest.raises(WorkspaceError):
            store.resolve_file(folder, bad, {".pdf"})
    try:
        os.symlink(tmp_path / "secret.pdf", folder / "link.pdf")
    except OSError:
        return  # Windows without the symlink privilege
    with pytest.raises(WorkspaceError):
        store.resolve_file(folder, "link.pdf", {".pdf"})


def test_send_writes_sidecar_and_run_and_never_the_pdf(tmp_path, monkeypatch, folder):
    c = _client(tmp_path, monkeypatch)
    ws = store.bind(str(folder))
    pdf = folder / "week 1" / "lecture3.pdf"
    stat = pdf.stat()
    png = base64.b64encode(b"\x89PNG\r\n\x1a\nrest").decode()
    r = c.post(f"/api/workspaces/{ws['id']}/send", headers=HEAD, json=_body(image=png, answer="4"))
    assert r.status_code == 200, r.text
    entry = r.json()["entry"]
    assert entry["result"] == {"label": "Current", "value": 4.0, "unit": "A", "unchecked": False}
    assert entry["step"]["agrees"] is True

    assert pdf.read_bytes() == PDF and pdf.stat().st_mtime_ns == stat.st_mtime_ns
    side = json.loads((folder / "week 1" / "lecture3.pdf.arc.json").read_text(encoding="utf-8"))
    assert side["entries"] == [entry] and entry["pdf_sha256"] == hashlib.sha256(PDF).hexdigest()
    run = folder / entry["run"]
    assert run.parent == folder / "Arc" / "runs"
    assert "Current: 4 A (Verified)" in (run / "result.md").read_text(encoding="utf-8")
    assert (folder / entry["selection"]["image"]).is_file()
    assert not (tmp_path / "app" / "runs").exists()

    c.post(f"/api/workspaces/{ws['id']}/send", headers=HEAD, json=_body(answer="5"))
    side = c.get(f"/api/workspaces/{ws['id']}/sidecar", headers=HEAD, params={"path": "week 1/lecture3.pdf"}).json()
    assert [e.get("step", {}).get("agrees") for e in side["entries"]] == [True, False]
    kinds = [f["kind"] for f in c.get(f"/api/workspaces/{ws['id']}/files", headers=HEAD).json()["files"]]
    assert sorted(kinds) == ["note", "pdf", "result", "result", "sidecar"]


@pytest.mark.parametrize(
    "over",
    [
        {"rights": False},
        {"rights": "true"},
        {"target": "nope"},
        {"values": {"v": "24"}},
        {"values": {"v": "24", "r": "6 V"}},
        {"values": {"v": "nan", "r": "6"}},
        {"selection": {"page": 1, "text": ""}},
        {"selection": {"page": 1, "text": "", "region": [0, 0, 2, 1]}},
        {"image": "bm90IGEgcG5n"},
        {"answer": "four"},
        {"path": "../x.pdf"},
    ],
)
def test_send_refuses_bad_input_with_a_message(tmp_path, monkeypatch, folder, over):
    ws = store.bind(str(folder))
    r = _client(tmp_path, monkeypatch).post(f"/api/workspaces/{ws['id']}/send", headers=HEAD, json=_body(**over))
    assert r.status_code == 400 and r.json()["error"], r.text
    assert not list(folder.rglob("*.arc.json"))


def test_a_run_without_a_value_is_unchecked_even_with_an_answer(tmp_path, monkeypatch, folder):
    ws = store.bind(str(folder))
    body = _body(values={"v": "24", "r": "0"}, answer="4")
    entry = _client(tmp_path, monkeypatch).post(f"/api/workspaces/{ws['id']}/send", headers=HEAD, json=body).json()["entry"]
    assert entry["result"]["value"] is None and entry["result"]["unchecked"] is True
    assert entry["step"]["agrees"] is None


def test_a_damaged_sidecar_is_never_overwritten(tmp_path, monkeypatch, folder):
    ws = store.bind(str(folder))
    side = folder / "week 1" / "lecture3.pdf.arc.json"
    side.write_text('{"mine": ', encoding="utf-8")
    r = _client(tmp_path, monkeypatch).post(f"/api/workspaces/{ws['id']}/send", headers=HEAD, json=_body())
    assert r.status_code == 400
    assert side.read_text(encoding="utf-8") == '{"mine": ' and not (folder / "Arc").exists()


VALUES = {
    "ohms-law": ({"v": "24", "r": "6"}, 4.0, False),
    "voltage-divider": ({"vin": "24", "r1": "1k", "r2": "3 kΩ"}, 18.0, False),
    "max-power": ({"vth_rms": "10", "rth": "5"}, 5.0, False),
    "opamp-inverting": ({"rf": "22k", "r1": "1k"}, -22.0, False),
    "wheatstone": ({"r1": "100", "r2": "200", "r3": "50"}, 100.0, False),
    "second-order": ({"zeta": "0.5", "wn": "10"}, 16.3034, False),
    "rectifier-3ph": ({"v_ll_rms": "415", "alpha_deg": "30", "f_hz": "50"}, 485.361, False),
    "dc-motor": ({"v_dc": "120", "ra_ohm": "1", "k_torque": "0.5", "t_load_nm": "5"}, 2100.845, False),
    "idmt": ({"i_fault_a": "2000", "ct_primary_a": "100", "ct_secondary_a": "1", "plug_setting": "1", "tms": "0.5"}, 1.13368, False),
    "lg-fault": ({"z1_pu": "0.1", "z2_pu": "0.1", "z0_pu": "0.3"}, 6.0, False),
    # The simulator does not check itself, so Arc must not call it verified.
    "studio-thevenin": ({"vin": "24", "r1": "1k", "r2": "3k"}, 18.0, True),
    "studio-smith": ({"zl_re": "100", "zl_im": "50", "z0": "50"}, 2.61803, False),
}


@pytest.mark.parametrize("target", TARGETS, ids=lambda t: t.id)
def test_every_target_runs(tmp_path, monkeypatch, folder, target):
    values, want, unchecked = VALUES[target.id]
    ws = store.bind(str(folder))
    r = _client(tmp_path, monkeypatch).post(
        f"/api/workspaces/{ws['id']}/send", headers=HEAD, json=_body(target=target.id, values=values)
    )
    assert r.status_code == 200, r.text
    res = r.json()["entry"]["result"]
    assert res["value"] == pytest.approx(want, rel=1e-4) and res["unchecked"] is unchecked


def test_quantities_read_units_prefixes_and_names():
    text = "R1 = 4.7 kΩ, C = 10 µF at 1,000 Hz, 10k load, V_s = 24 V, page 12, 5 m away, −3 V"
    got = [(round(q.value, 9), q.dim, q.symbol) for q in quantities(text)]
    assert got == [
        (4700, "ohm", "r1"),
        (10, None, "c"),
        (1000, "Hz", None),
        (10000, "ohm", None),
        (24, "V", "vs"),
        (-3, "V", None),
    ]


def test_suggestions_never_guess_between_two_candidates():
    s = suggest("A voltage divider has Vin = 24 V, R1 = 1 kΩ and R2 = 3 kΩ. Find Vout.")
    assert s["target"] == "voltage-divider"
    assert s["values"]["voltage-divider"] == {"vin": 24, "r1": 1000, "r2": 3000}
    divider = BY_ID["voltage-divider"]
    assert suggest_values(divider, "24 V across 1 kΩ and 3 kΩ") == {"vin": 24}
    assert suggest_values(BY_ID["ohms-law"], "either 5 V or 12 V") == {}
    assert suggest("Dear diary")["target"] is None


def test_confirmed_values_take_units():
    v = read_values(BY_ID["voltage-divider"], {"vin": "500 mV", "r1": "1k", "r2": "2,000"})
    assert v == {"vin": 0.5, "r1": 1000, "r2": 2000}
