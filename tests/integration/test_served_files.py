"""How the local server sends files, and how much it reads."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.ui_server import app as app_mod

POLICY = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:"
UPLOAD = "/api/rag/upload?rights=1&filename=book.md&book_id=b"


@pytest.fixture
def client(tmp_path: Path, monkeypatch) -> TestClient:
    monkeypatch.setenv("EE_NO_SEED", "1")
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".electrical-engineer").mkdir()
    return TestClient(app_mod.create_app(tmp_path))


@pytest.mark.parametrize("name", ["a.svg", "a.html", "a.xhtml", "a.xml", "a.json", "a.png", "a.txt", "a.SVG"])
def test_run_files_open_without_scripts(client: TestClient, tmp_path: Path, name: str) -> None:
    run = tmp_path / "runs" / "r1"
    run.mkdir(parents=True)
    (run / name).write_text("<svg xmlns='http://www.w3.org/2000/svg'/>")
    got = client.get(f"/api/runs/r1/file/{name}")
    assert got.status_code == 200
    assert got.headers["content-security-policy"] == POLICY
    assert got.headers["x-content-type-options"] == "nosniff"


def test_a_pdf_still_opens_in_the_browsers_viewer(client: TestClient, tmp_path: Path) -> None:
    run = tmp_path / "runs" / "r1"
    run.mkdir(parents=True)
    (run / "a.pdf").write_bytes(b"%PDF-1.4")
    got = client.get("/api/runs/r1/file/a.pdf")
    assert "content-security-policy" not in got.headers
    assert got.headers["x-content-type-options"] == "nosniff"


def test_course_notes_keep_their_own_policy() -> None:
    client = TestClient(app_mod.create_app(app_mod._repo_root()))
    course = next((app_mod._repo_root() / "knowledge" / "courses").glob("*/*notes.html"))
    paths = [r.path for r in client.app.routes if getattr(r, "name", "") == "learn_course_file"]
    got = client.get(paths[0].format(code=course.parent.name, file=course.name))
    assert got.status_code == 200 and "<script" in got.text
    assert got.headers["content-security-policy"] == "sandbox allow-scripts"


def _chunks(total: int):
    for _ in range(total):
        yield b"x" * 1024


def test_a_body_over_the_limit_is_refused_before_it_is_read(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(app_mod, "_BODY_MAX", 4096)
    monkeypatch.setattr(app_mod, "_UPLOAD_MAX", 8192)
    for path, limit in (("/api/rag/tag", 4096), ("/api/runs/r1/confirm", 4096), (UPLOAD, 8192)):
        assert client.post(path, content=b"x" * (limit + 1)).status_code == 413
        got = client.post(path, content=_chunks(20))  # no Content-Length
        assert got.status_code == 413 and "larger than" in got.json()["error"], path


def test_only_a_whole_upload_reaches_the_corpus(client: TestClient, tmp_path: Path, monkeypatch) -> None:
    from electrical_engineer.rag.inventory import corpus_dir

    monkeypatch.setattr(app_mod, "_UPLOAD_MAX", 8192)
    dest = corpus_dir(tmp_path) / "b" / "book.md"
    assert client.post(UPLOAD, content=_chunks(9)).status_code == 413
    assert client.post(UPLOAD, content=b"").status_code == 400
    assert not dest.parent.exists()
    assert client.post(UPLOAD, content=_chunks(8)).json()["ok"] is True
    assert dest.read_bytes() == b"x" * 8192
    assert client.post(UPLOAD, content=_chunks(9)).status_code == 413
    assert dest.read_bytes() == b"x" * 8192  # the earlier book is still whole


@pytest.mark.parametrize("unit", ["![", "![](", "![a](", "![a]", "]("])
def test_image_links_stay_quick(tmp_path: Path, unit: str) -> None:
    import time

    from electrical_engineer.rag.parse import parse_document

    book = tmp_path / "b.md"
    book.write_text(unit * 100_000 + "\n![A plot](plot.png)\n")
    start = time.perf_counter()
    figures = parse_document(book).figures
    assert time.perf_counter() - start < 5
    assert figures[-1].path.endswith("plot.png")
