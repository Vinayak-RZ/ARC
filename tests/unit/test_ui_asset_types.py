"""Scripts must be served as scripts, whatever the computer's own file types say."""

from __future__ import annotations

import mimetypes

from fastapi.testclient import TestClient

from electrical_engineer import paths
from electrical_engineer.ui_server.app import create_app


def test_mjs_is_javascript_even_if_the_system_says_text(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<title>Arc</title>", encoding="utf-8")
    (dist / "assets" / "worker.mjs").write_text("export {}", encoding="utf-8")
    monkeypatch.setattr(paths, "ui_dist_dir", lambda: dist)
    monkeypatch.setenv("EE_NO_SEED", "1")
    mimetypes.add_type("text/plain", ".mjs")  # what a Windows registry can do

    client = TestClient(create_app(root=tmp_path), base_url="http://127.0.0.1:8765")
    reply = client.get("/assets/worker.mjs")

    assert reply.headers["content-type"].startswith("text/javascript")
