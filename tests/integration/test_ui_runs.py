
from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app


def test_run_list_and_detail(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("EE_NO_SEED", "1")
    runs = tmp_path / "runs" / "abcd-1"
    runs.mkdir(parents=True)
    (runs / "summary.json").write_text(
        '{"recipe_id":"x","unchecked":false,"title":"Voltage divider · Vout"}',
        encoding="utf-8",
    )
    client = TestClient(create_app(tmp_path))
    payload = client.get("/api/runs").json()
    listed = payload["runs"]
    assert payload.get("seeding") is False
    assert any(row["id"] == "abcd-1" for row in listed)
    item = next(row for row in listed if row["id"] == "abcd-1")
    assert item["title"] == "Voltage divider · Vout"
    assert item["unchecked"] is False
    assert item["recipe_id"] == "x"
    assert item.get("sample") is False
    hidden = tmp_path / "runs" / "abcd-unchecked"
    hidden.mkdir()
    (hidden / "summary.json").write_text(
        '{"recipe_id":"x","unchecked":true,"title":"Voltage divider · Vout"}',
        encoding="utf-8",
    )
    again = client.get("/api/runs").json()["runs"]
    ids = {row["id"] for row in again}
    assert "abcd-1" in ids
    assert "abcd-unchecked" in ids
    detail = client.get("/api/runs/abcd-1")
    assert detail.status_code == 200
    body = detail.json()
    assert "unchecked" in body["summary"]
    assert body["title"] == "Voltage divider · Vout"


def test_capabilities_endpoint(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("EE_NO_SEED", "1")
    client = TestClient(create_app(tmp_path))
    body = client.get("/api/capabilities").json()
    assert "packs" in body
    assert len(body["packs"]) == 10
    assert any(p["id"] == "circuits" for p in body["packs"])
    assert any(p["id"] == "power_electronics" for p in body["packs"])
    assert "recipe_total" in body
