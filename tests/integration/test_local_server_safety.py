"""Ids and file names stay in their folder, and the local server answers this computer only.

The same names are refused on every OS, so each case means something on Linux too.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path, PureWindowsPath
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.mcp import server
from electrical_engineer.runner.runs import create_run_dir, new_run_id, node_dir
from electrical_engineer.ui_server import app as app_mod

SECRET = "outside-secret"
# <drive> and <tmp> stand for the test's own temp folder: on code without the fix these ids really
# are written to, so they must never name a real place on the machine.
BAD_IDS = [
    "..",
    ".",
    "..\\victim",
    "..\\..\\victim",
    "<drive>victim",
    "<drive><tmp>\\victim",
    "\\\\?\\<drive><tmp>\\victim",
    "\\\\.\\<drive><tmp>\\victim",
    "<tmp>\\victim",
    "ok:stream",
    "ok.",
    "ok ",
    " ok",
    "NUL",
    "con.json",
    "COM1",
    "a\x00b",
]


def _fill(bad: str, tmp_path: Path) -> str:
    win = PureWindowsPath(tmp_path) if os.name == "nt" else PureWindowsPath("C:\\tmp\\none")
    return bad.replace("<drive>", win.drive).replace("<tmp>", str(win)[len(win.drive) :])


def _seg(value: str) -> str:
    """One percent-encoded path segment; dots too, so the client does not fold ``..`` away."""
    return quote(value, safe="").replace(".", "%2E")


def _files(root: Path) -> dict[str, bytes]:
    return {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}


def _link(link: Path, target: Path) -> None:
    if sys.platform == "win32":
        import _winapi

        _winapi.CreateJunction(str(target), str(link))  # needs no privilege, unlike a symlink
    else:
        link.symlink_to(target, target_is_directory=True)


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    """tmp/proj is the project; the same secret run files sit in it and beside it."""
    proj = tmp_path / "proj"
    (proj / ".electrical-engineer").mkdir(parents=True)
    (proj / "runs" / "ok").mkdir(parents=True)
    for d in (proj, proj / "victim", tmp_path / "victim"):
        d.mkdir(exist_ok=True)
        for name in ("evidentiary.json", "secret.json"):
            (d / name).write_text(json.dumps({"title": SECRET}), encoding="utf-8")
        (d / "artifact.svg").write_text(SECRET, encoding="utf-8")
        (d / "artifact.png").write_bytes(SECRET.encode())
    monkeypatch.chdir(proj)
    return proj


@pytest.fixture
def client(project: Path) -> TestClient:
    return TestClient(app_mod.create_app(project), raise_server_exceptions=False)


# --- HTTP ids ------------------------------------------------------------------------------------


@pytest.mark.parametrize("bad", BAD_IDS)
def test_http_run_id_cannot_read_outside(client: TestClient, tmp_path: Path, bad: str) -> None:
    bad = _fill(bad, tmp_path)
    for tail in ("", "/file/secret.json", "/artifact.svg", "/artifact.png", "/lab"):
        r = client.get(f"/api/runs/{_seg(bad)}{tail}")
        assert 400 <= r.status_code < 500, (tail, r.status_code)
        assert SECRET not in r.text


def test_http_absolute_folder_cannot_be_read(client: TestClient, tmp_path: Path) -> None:
    r = client.get(f"/api/runs/{_seg(str(tmp_path / 'victim'))}/file/secret.json")
    assert 400 <= r.status_code < 500
    assert SECRET not in r.text


@pytest.mark.parametrize("bad", BAD_IDS)
def test_http_run_id_cannot_write_outside(client: TestClient, tmp_path: Path, bad: str) -> None:
    bad = _fill(bad, tmp_path)
    before = _files(tmp_path)
    run = f"/api/runs/{_seg(bad)}"
    replies = [
        client.post(f"{run}/confirm"),
        client.put(f"{run}/graph", json={"nodes": [], "edges": []}),
        *(client.post(f"{run}/lab/{op}") for op in ("verify", "re-derive", "restore", "accept-simulated")),
    ]
    assert all(400 <= r.status_code < 500 for r in replies), [r.status_code for r in replies]
    assert _files(tmp_path) == before


@pytest.mark.parametrize("bad", ["..\\secret.json", "<drive>secret.json", "secret.json:s", "NUL"])
def test_http_file_name_is_one_plain_name(client: TestClient, tmp_path: Path, bad: str) -> None:
    bad = _fill(bad, tmp_path)
    assert client.get(f"/api/runs/ok/file/{_seg(bad)}").status_code == 400
    assert client.get(f"/api/control-studio/sessions/ok/plot/{_seg(bad + chr(92) + 'x')}").status_code == 400


def test_http_events_refuses_a_bad_id_before_streaming(client: TestClient, monkeypatch) -> None:
    from electrical_engineer.collab import run_events

    async def one_event(_run_id: str):
        yield "data: {}\n\n"

    monkeypatch.setattr(run_events, "sse_stream", one_event)
    assert client.get("/api/runs/%2E%2E/events").status_code == 400
    ok = client.get("/api/runs/ok/events")
    assert ok.status_code == 200 and ok.text == "data: {}\n\n"


@pytest.mark.parametrize("wrap", ["..\\{}", "<drive>{}", "{}.", "{}:s"])
def test_studio_session_alias_does_not_load_or_write(client: TestClient, tmp_path: Path, wrap: str) -> None:
    """The store used to strip a bad id down to a real one, while runs/<id> kept the raw one."""
    for studio, op in (("control-studio", "simulate"), ("digital-studio", "simulate")):
        sid = client.post(f"/api/{studio}/sessions", json={"seed_golden": True}).json()["session_id"]
        before = _files(tmp_path)
        url = f"/api/{studio}/sessions/{_seg(_fill(wrap, tmp_path).format(sid))}"
        assert 400 <= client.get(url).status_code < 500
        assert 400 <= client.post(f"{url}/{op}", json={}).status_code < 500
        assert _files(tmp_path) == before


def test_rag_upload_stays_in_the_corpus(client: TestClient, project: Path) -> None:
    def up(filename: str, book_id: str):
        q = {"rights": "yes", "filename": filename, "book_id": book_id}
        return client.post("/api/rag/upload", params=q, content=b"Ohm's law.")

    corpus = project / ".electrical-engineer" / "corpus"
    up("escaped.md", "..")
    assert not (corpus.parent / "escaped.md").exists()
    for sent, stored in {
        "Chapter 3 (notes) é.md": "Chapter 3 (notes) é.md",
        "Lecture 3: Op-amps.md": "Lecture 3- Op-amps.md",
        'What is "Q"?.md': "What is -Q--.md",
        "notes.md:hidden.md": "notes.md-hidden.md",
        "..\\..\\up.md": "up.md",
        "../../up2.md": "up2.md",
        "NUL.md": "_NUL.md",
    }.items():
        assert up(sent, "Book 1").status_code == 200, sent
        assert (corpus / "Book-1" / stored).is_file(), stored
    for part in "12":  # titles too long for a path are cut, and stay two files
        assert up("अ" * 120 + part + ".md", "long").status_code == 200
    assert len(list((corpus / "long").iterdir())) == 2
    assert up("a.md", "con").status_code == 200 and (corpus / "_con" / "a.md").is_file()
    assert up("..", "b").status_code == 400


def test_visual_golden_cannot_reach_a_sibling_folder(client: TestClient, tmp_path: Path, monkeypatch) -> None:
    for folder, text in (("visual-goldens", "golden"), ("visual-goldens-private", SECRET)):
        d = tmp_path / "artifacts" / folder / "a"
        d.mkdir(parents=True)
        (d / "x.png").write_text(text)
    monkeypatch.setattr(app_mod, "_repo_root", lambda: tmp_path)
    assert client.get("/api/visual-kit/golden/a/x.png").text == "golden"
    r = client.get(f"/api/visual-kit/golden/{_seg('../visual-goldens-private/a/x.png')}")
    assert r.status_code == 400 and SECRET not in r.text


def test_link_out_of_runs_is_refused(client: TestClient, project: Path, tmp_path: Path) -> None:
    _link(project / "runs" / "linked", tmp_path / "victim")
    before = _files(tmp_path / "victim")
    assert SECRET not in client.get("/api/runs/linked/file/secret.json").text
    assert client.post("/api/runs/linked/confirm").status_code == 400
    assert _files(tmp_path / "victim") == before


# --- ids that must keep working --------------------------------------------------------------------


@pytest.mark.parametrize(
    "rid",
    [
        new_run_id(),
        "cs-852b8fdd54a7",
        "cs-run-" + new_run_id(),
        "trl-rlc-a-20260101T000000Z",
        "_mm_smoke",
        "nope-run",
        "x",
        "lab.v2",
        "console",
        "my run (1)",
    ],
)
def test_valid_ids_still_work(client: TestClient, project: Path, rid: str) -> None:
    assert client.post(f"/api/runs/{quote(rid)}/confirm").json()["id"] == rid
    assert (project / "runs" / rid / "confirmed.json").is_file()
    assert client.get(f"/api/runs/{quote(rid)}/file/confirmed.json").json()["confirmed"] is True


def test_an_id_longer_than_any_disk_can_store_is_a_clean_error(client: TestClient) -> None:
    assert client.get(f"/api/runs/{'a' * 256}").status_code == 400
    assert client.get(f"/api/runs/{quote('é' * 128)}").status_code == 400
    assert client.get(f"/api/runs/{'a' * 200}").status_code == 404


def test_runs_folder_itself_may_be_a_link(client: TestClient, project: Path, tmp_path: Path) -> None:
    (tmp_path / "elsewhere").mkdir()
    (project / "runs" / "ok").rmdir()
    (project / "runs").rmdir()
    _link(project / "runs", tmp_path / "elsewhere")
    assert client.post("/api/runs/ok/confirm").status_code == 200
    assert (tmp_path / "elsewhere" / "ok" / "confirmed.json").is_file()


# --- MCP ---------------------------------------------------------------------------------------------


def _call(name: str, **args) -> dict:
    return server.handle("tools/call", {"name": name, "arguments": args})


SUBMIT = {"web_sources": {"claims": []}}
MCP_BY_ID = [
    ("label", {}),
    ("arc_web_evidence_request", {}),
    ("arc_web_evidence_submit", SUBMIT),
    ("render_visual", {"component_id": "schematic.divider"}),
    ("circuit_studio_open", {}),
    ("circuit_studio_get", {}),
    ("circuit_studio_simulate", {}),
    ("circuit_studio_image_to_netlist", {"component_id": "schematic.divider"}),
    ("lab_collab_finish_control", {"problem": {"kind": "unity"}}),
]


@pytest.mark.parametrize("bad", ["..", "../../victim", "../new", "..\\victim", "<drive>victim", "NUL"])
@pytest.mark.parametrize("name,args", MCP_BY_ID, ids=[n for n, _ in MCP_BY_ID])
def test_mcp_run_id_stays_in_runs(project: Path, tmp_path: Path, name: str, args: dict, bad: str) -> None:
    bad = _fill(bad, tmp_path)
    before = _files(tmp_path)
    dirs = {p for p in tmp_path.rglob("*") if p.is_dir()}
    out = _call(name, run_id=bad, **args)
    assert out.get("isError") is True, out
    assert "invalid id or name" in json.loads(out["content"][0]["text"])["error"]
    assert _files(tmp_path) == before
    assert {p for p in tmp_path.rglob("*") if p.is_dir()} == dirs


@pytest.mark.parametrize("wrap", ["../{}", "..\\{}", "{}."])
def test_mcp_session_id_is_not_stripped_to_a_real_one(project: Path, tmp_path: Path, wrap: str) -> None:
    made = json.loads(_call("control_studio_create_diagram", golden="pid_dc_motor")["content"][0]["text"])
    before = _files(tmp_path)
    out = _call("control_studio_simulate", session_id=wrap.format(made["session_id"]))
    assert out.get("isError") is True
    assert _files(tmp_path) == before


def test_mcp_composed_node_id_cannot_leave_the_run(project: Path) -> None:
    out = _call(
        "propose_composition", id="x", apply=True, nodes={"../../../escaped": {"capability": "render-figure"}}
    )
    assert not (project / "escaped").exists()
    assert out.get("isError") is True


def test_mcp_valid_run_id_works(project: Path) -> None:
    rid = new_run_id()
    out = _call("circuit_studio_open", run_id=rid, problem={"kind": "series_rlc"})
    assert not out.get("isError"), out
    assert (project / "runs" / rid / "lab_meta.json").is_file()


# --- shared helpers -----------------------------------------------------------------------------------


@pytest.mark.parametrize("bad", ["", "a/b", "../x", *BAD_IDS])
def test_run_helpers_refuse_bad_names(tmp_path: Path, bad: str) -> None:
    bad, root = _fill(bad, tmp_path), tmp_path / "a" / "b"  # deep enough that ..\\.. stays in tmp_path
    with pytest.raises(ValueError):
        create_run_dir(root, bad)
    with pytest.raises(ValueError):
        node_dir(root, bad)
    assert not list(tmp_path.rglob("*"))


def test_web_verify_fixture_id_stays_in_its_folder(project: Path) -> None:
    from electrical_engineer.web_verify.providers import OfflineProvider

    (project / "fx").mkdir()
    with pytest.raises(ValueError):
        OfflineProvider(project / "fx")._load("../secret")


# --- Host and Origin -----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "host",
    ["evil.example", "evil.example:8765", "127.0.0.1.evil.example", "localhost.evil.example:8765", "testserver", ""],
)
def test_foreign_host_is_refused(client: TestClient, host: str) -> None:
    for path in ("/api/health", "/api/runs", "/"):
        assert client.get(path, headers={"host": host}).status_code == 400


@pytest.mark.parametrize("host", ["127.0.0.1:8765", "localhost:8765", "LOCALHOST", "127.0.0.1", "[::1]:5173"])
def test_loopback_host_works_on_any_port(client: TestClient, host: str) -> None:
    assert client.get("/api/health", headers={"host": host}).status_code == 200


@pytest.mark.parametrize(
    "origin",
    ["https://evil.example", "null", "", "http://127.0.0.1.evil.example", "http://localhost@evil.example", "file://"],
)
def test_foreign_origin_cannot_change_state(client: TestClient, tmp_path: Path, origin: str) -> None:
    before = _files(tmp_path)
    headers = {"origin": origin, "content-type": "text/plain"}
    assert client.post("/api/runs/ok/confirm", headers=headers, content="{}").status_code == 403
    assert client.put("/api/runs/ok/graph", headers=headers, content="{}").status_code == 403
    assert client.delete("/api/runs/samples", headers=headers).status_code == 403
    assert _files(tmp_path) == before


@pytest.mark.parametrize(
    "origin", [None, "http://127.0.0.1:8765", "http://localhost:5173", "http://127.0.0.1:5173", "http://[::1]:5173"]
)
def test_own_pages_dev_proxy_and_plain_clients_can_change_state(client: TestClient, origin: str | None) -> None:
    headers = {"origin": origin} if origin else {}
    assert client.post("/api/runs/ok/confirm", headers=headers).status_code == 200


@pytest.mark.skipif(os.name != "nt", reason="the reported Windows proof of concept")
def test_reported_windows_reads(client: TestClient, tmp_path: Path) -> None:
    for rid in ("..%5Cvictim", quote(str(tmp_path / "victim"), safe="")):
        r = client.get(f"/api/runs/{rid}/file/secret.json")
        assert r.status_code == 400 and SECRET not in r.text
