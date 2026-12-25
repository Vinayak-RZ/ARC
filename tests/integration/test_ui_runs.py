from pathlib import Path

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


def test_server_started_in_a_subfolder_uses_the_project_runs(tmp_path: Path, monkeypatch) -> None:
    (tmp_path / ".electrical-engineer").mkdir()
    week = tmp_path / "week1"
    week.mkdir()
    monkeypatch.chdir(week)
    client = TestClient(create_app())
    run_id = client.post("/api/examples/boost-ccm/run").json()["run_id"]
    assert (tmp_path / "runs" / run_id).is_dir()
    assert client.get(f"/api/runs/{run_id}").status_code == 200
    assert [r["id"] for r in client.get("/api/runs").json()["runs"]] == [run_id]


def test_a_run_that_stopped_early_is_not_listed_and_nothing_is_verified_without_a_record(tmp_path: Path) -> None:
    (tmp_path / "runs" / "aaaa-20260101T000000Z" / "nodes").mkdir(parents=True)
    started = tmp_path / "runs" / "bbbb-20260101T000000Z"
    started.mkdir()
    (started / "problem.json").write_text('{"prompt": "Half done"}', encoding="utf-8")
    listed = TestClient(create_app(tmp_path)).get("/api/runs").json()["runs"]
    assert [(r["id"], r["unchecked"]) for r in listed] == [("bbbb-20260101T000000Z", True)]
