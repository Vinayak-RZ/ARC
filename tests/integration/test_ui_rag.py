from pathlib import Path

from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app

FIXTURE = Path("tests/fixtures/rag/ohm-law-cc-by.md")


def test_inventory_lists_oer_seed() -> None:
    r = TestClient(create_app()).get("/api/rag/inventory")
    assert r.status_code == 200
    items = r.json()["items"]
    assert items
    assert any(row.get("book_id") for row in items)


def test_reference_search_and_get() -> None:
    client = TestClient(create_app())
    domains = client.get("/api/reference").json()
    assert domains["domains"]
    hits = client.get("/api/reference", params={"q": "ampacity"}).json()
    assert "results" in hits
    if hits["results"]:
        rid = hits["results"][0]["id"]
        one = client.get(f"/api/reference/{rid}")
        assert one.status_code == 200
        assert one.json()["record"]["id"] == rid


def test_upload_requires_rights(tmp_path) -> None:
    (tmp_path / "workflows").mkdir()
    client = TestClient(create_app(tmp_path))
    r = client.post(
        "/api/rag/upload?book_id=oer-ohm&licence_tag=CC-BY&filename=ohm.md",
        content=FIXTURE.read_bytes(),
    )
    assert r.status_code == 400
    assert "rights" in r.json()["error"].lower()


def test_upload_tag_and_query(tmp_path) -> None:
    (tmp_path / "workflows").mkdir()
    client = TestClient(create_app(tmp_path))
    up = client.post(
        "/api/rag/upload?rights=true&book_id=oer-ohm&chapter_id=1&domain_tag=circuits&licence_tag=CC-BY&filename=ohm.md",
        content=FIXTURE.read_bytes(),
    )
    assert up.status_code == 200
    rec = up.json()["item"]
    assert rec["book_id"] == "oer-ohm"
    assert rec["untrusted"] is True
    inv = client.get("/api/rag/inventory").json()["items"]
    assert any(row.get("book_id") == "oer-ohm" for row in inv)
    tagged = client.post(
        "/api/rag/tag",
        json={"path": rec["source"], "folder_tag": "lab-notes", "book_id": "oer-ohm"},
    )
    assert tagged.status_code == 200
    assert tagged.json()["item"]["folder_tag"] == "lab-notes"
    hit = client.post("/api/rag/query", json={"query": "ohm", "book_id": "oer-ohm"})
    assert hit.status_code == 200
    body = hit.json()
    assert body["empty"] is False
    miss = client.post("/api/rag/query", json={"query": "ohm", "book_id": "missing-book"})
    assert miss.json()["empty"] is True


def test_upload_keeps_greek_and_maths_symbols(tmp_path) -> None:
    """Windows' default encoding cannot write these, and most EE notes have them."""
    (tmp_path / "workflows").mkdir()
    client = TestClient(create_app(tmp_path))
    text = "Cutoff: \u03c9 = 1/RC, C = 4.7 \u03bcF, gain = \u2212R2/R1, R = 10 k\u03a9"
    up = client.post(
        "/api/rag/upload?rights=true&filename=filters.md", content=text.encode("utf-8")
    )
    assert up.status_code == 200
    hit = client.post("/api/rag/query", json={"query": "cutoff gain"}).json()
    assert text in hit["passages"][0]["text"]


def test_file_opens_listed_documents_only(tmp_path) -> None:
    (tmp_path / "workflows").mkdir()
    client = TestClient(create_app(tmp_path))
    text = "R = 10 k\u03a9"
    up = client.post(
        "/api/rag/upload?rights=true&filename=notes.md", content=text.encode("utf-8")
    )
    source = up.json()["item"]["source"]
    r = client.get("/api/rag/file", params={"source": source})
    assert r.status_code == 200
    assert r.text == text
    assert r.headers["content-type"].startswith("text/plain")
    secret = tmp_path / "secret.txt"
    secret.write_text("private", encoding="utf-8")
    beside = str(Path(source).parent / ".." / ".." / ".." / "secret.txt")
    for other in (str(secret), beside, "secret.txt", ""):
        assert client.get("/api/rag/file", params={"source": other}).status_code == 404
    Path(source).unlink()
    gone = client.get("/api/rag/file", params={"source": source})
    assert gone.status_code == 404
    assert "no longer" in gone.json()["error"]


def test_file_opens_documents_that_come_with_arc() -> None:
    client = TestClient(create_app())
    seed = next(r for r in client.get("/api/rag/inventory").json()["items"] if not r.get("source"))
    assert client.get("/api/rag/file", params={"source": seed["path"]}).status_code == 200
