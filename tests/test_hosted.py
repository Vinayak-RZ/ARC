"""The hosted server keeps each browser's work apart."""

from __future__ import annotations

import asyncio

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.ui_server.hosted import Hosted, Turns, allowed_hosts

HOST = "arc.test"


@pytest.fixture()
def site(tmp_path, monkeypatch):
    monkeypatch.setenv("EE_NO_SEED", "1")
    return Hosted(tmp_path, frozenset({HOST}))


def browser(site) -> TestClient:
    return TestClient(site, base_url=f"http://{HOST}")


def test_two_browsers_do_not_see_each_others_work(site):
    a, b = browser(site), browser(site)
    made = a.post("/api/control-studio/sessions", json={"seed_golden": True}).json()
    sid = made["session_id"]
    assert a.get(f"/api/control-studio/sessions/{sid}").status_code == 200
    assert b.get(f"/api/control-studio/sessions/{sid}").status_code == 404
    assert b.get("/api/control-studio/sessions").json()["sessions"] == []


def test_a_recipe_writes_only_in_the_visitors_folder(site, tmp_path, monkeypatch):
    # Recipe nodes run on their own threads, and this one also makes a studio session.
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    monkeypatch.chdir(elsewhere)
    a = browser(site)
    assert a.post("/api/examples/control-step/run").status_code == 200
    assert list(elsewhere.iterdir()) == []
    assert a.get("/api/control-studio/sessions").json()["sessions"]


def test_only_the_sites_own_name_and_origin_are_answered(site):
    a = browser(site)
    assert a.get("/api/runs", headers={"host": "evil.test"}).status_code == 400
    assert a.post("/api/solve", json={}, headers={"origin": "https://evil.test"}).status_code == 403
    assert a.get("/healthz", headers={"host": "10.0.0.1"}).status_code == 200


def test_uploads_are_off_and_large_bodies_refused(site):
    a = browser(site)
    assert a.post("/api/rag/upload?rights=true&filename=a.md", content=b"x").status_code == 403
    assert a.post("/api/solve", content=b"x" * (3 * 1024 * 1024)).status_code == 413


def test_a_full_folder_refuses_new_work_but_not_reading(tmp_path, monkeypatch):
    monkeypatch.setenv("EE_NO_SEED", "1")
    site = Hosted(tmp_path, frozenset({HOST}), quota_mb=0)
    a = browser(site)
    a.get("/")
    folder = next(site.visitors.iterdir())
    (folder / "big").write_bytes(b"x")
    assert a.post("/api/solve", json={}).status_code == 413
    assert a.get("/api/runs").status_code == 200


def test_old_folders_are_removed(tmp_path, monkeypatch):
    monkeypatch.setenv("EE_NO_SEED", "1")
    site = Hosted(tmp_path, frozenset({HOST}), keep_days=-1)
    browser(site).get("/api/runs")
    assert site.remove_old() == 1
    assert list(site.visitors.iterdir()) == []


def test_host_names_come_from_the_setting_or_the_platform():
    assert allowed_hosts({"ARC_HOSTS": "a.org, B.org"}) == {"a.org", "b.org"}
    assert allowed_hosts({"FLY_APP_NAME": "arc"}) == {"arc.fly.dev"}
    assert allowed_hosts({}) == frozenset()


def test_one_browser_cannot_take_every_turn():
    async def run():
        turns = Turns(total=3, each=2, waiting=4, wait_s=0.05)
        async with (
            turns.turn("a") as first,
            turns.turn("a") as second,
            turns.turn("a") as third,
            turns.turn("b") as other,
        ):
            assert (first, second, third, other) == (True, True, False, True)
        async with turns.turn("a") as again:
            assert again
        assert turns._theirs == {}

    asyncio.run(run())


def test_a_crowd_of_requests_from_one_browser_is_refused_at_once():
    async def run():
        turns = Turns(total=8, each=1, waiting=1, wait_s=30)
        async with turns.turn("a"), asyncio.timeout(1), turns.turn("a") as extra:
            assert extra is False

    asyncio.run(run())
