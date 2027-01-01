"""The first-start answers, kept on this computer."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.learn import profile as profile_mod
from electrical_engineer.learn import progress as progress_mod
from electrical_engineer.ui_server.app import create_app

URL = "/api/learn/profile"
ASHA = {"name": "Asha", "semester": 3, "favourites": ["power", "signals"]}


@pytest.fixture
def client(tmp_path: Path) -> TestClient:
    (tmp_path / ".electrical-engineer").mkdir()
    return TestClient(create_app(tmp_path))


def test_a_new_computer_has_no_answers_and_no_work(client: TestClient) -> None:
    assert client.get(URL).json() == {"profile": None, "used": False}


def test_answers_survive_a_restart(client: TestClient, tmp_path: Path) -> None:
    assert client.put(URL, json=ASHA).json() == {"profile": ASHA}
    # The desktop app starts a new server, on a new port, every time.
    assert TestClient(create_app(tmp_path)).get(URL).json()["profile"] == ASHA


def test_skipping_is_remembered_too(client: TestClient) -> None:
    client.put(URL, json={"name": "", "semester": None, "favourites": []})
    assert client.get(URL).json()["profile"] == {"name": "", "semester": None, "favourites": []}


@pytest.mark.parametrize(
    "body",
    [
        [],
        {"name": 4},
        {"name": "a" * 41},
        {"semester": 0},
        {"semester": 9},
        {"semester": True},
        {"semester": "3"},
        {"favourites": "power"},
        {"favourites": ["cooking"]},
        {"favourites": [["power"]]},
    ],
)
def test_bad_answers_are_refused(client: TestClient, body: object) -> None:
    assert client.put(URL, json=body).status_code == 422
    assert client.get(URL).json()["profile"] is None


def test_a_damaged_file_reads_as_no_answers(client: TestClient, tmp_path: Path) -> None:
    client.put(URL, json=ASHA)
    saved = tmp_path / ".electrical-engineer" / "learn" / "profile.json"
    for text in ("not json", "[]", '{"semester": 40}'):
        saved.write_text(text, encoding="utf-8")
        assert profile_mod.load(tmp_path) is None


def test_earlier_work_counts_as_used_and_samples_do_not(client: TestClient, tmp_path: Path) -> None:
    run = tmp_path / "runs" / "one"
    run.mkdir(parents=True)
    (run / "evidentiary.json").write_text(json.dumps({"title": "A divider"}), encoding="utf-8")
    (run / "sample.json").write_text("{}", encoding="utf-8")
    assert client.get(URL).json()["used"] is False
    (run / "sample.json").unlink()
    assert client.get(URL).json()["used"] is True


def test_lesson_progress_counts_as_used(client: TestClient, tmp_path: Path) -> None:
    progress_mod.mark_lab(tmp_path, "rectifier")
    assert client.get(URL).json()["used"] is True
