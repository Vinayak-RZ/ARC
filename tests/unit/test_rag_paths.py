"""Study-material files: read inside the project only, and never overwrite another book's chunks."""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest

from electrical_engineer.rag.inventory import add_doc
from electrical_engineer.rag.parse import parse_document
from electrical_engineer.rag.retrieve import retrieve


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    proj = tmp_path / "proj"
    (proj / ".electrical-engineer" / "rag" / "chunks").mkdir(parents=True)
    monkeypatch.chdir(proj)
    monkeypatch.delenv("EE_CORPUS_DIR", raising=False)
    return proj


def _inventory(project: Path, *paths: str) -> None:
    rows = [{"book_id": "Z", "path": p} for p in paths]
    (project / ".electrical-engineer" / "rag" / "inventory.json").write_text(json.dumps(rows))


@pytest.mark.parametrize("url", ["\\\\canary.invalid\\s\\a.png", "//canary.invalid/s/a.png", "<tmp>/a.png", "/a.png", "C:a.png"])
def test_only_relative_image_links_are_looked_up(project: Path, tmp_path: Path, monkeypatch, url: str) -> None:
    (tmp_path / "a.png").write_bytes(b"x")
    url = url.replace("<tmp>", tmp_path.as_posix())
    doc = project / "n.md"
    doc.write_text(f"![x]({url}) ![y](b.png)", encoding="utf-8")
    (project / "b.png").write_bytes(b"x")
    seen: list[str] = []
    real = os.stat
    monkeypatch.setattr(os, "stat", lambda p, *a, **k: (seen.append(str(p)), real(p, *a, **k))[1])
    figures = parse_document(doc).figures
    assert not [p for p in seen if p.endswith("a.png")]
    assert [f.path for f in figures] == [url, str((project / "b.png").resolve())]


def test_inventory_reads_inside_the_project_only(project: Path, tmp_path: Path) -> None:
    (tmp_path / "s.txt").write_text("canary resistor")
    _inventory(project, str(tmp_path / "s.txt"), "../s.txt", "../../../s.txt", "\\\\canary.invalid\\s\\x.txt")
    assert "canary resistor" not in json.dumps(retrieve(query="resistor"))


def test_chunks_from_before_the_new_names_are_still_found(project: Path) -> None:
    old = project / ".electrical-engineer" / "rag" / "chunks" / "notes-0.txt"
    old.write_text("resistor old chunk")
    (project / "seed.md").write_text("resistor seed")
    _inventory(project, str(old), "seed.md", "chunks/notes-0.txt")
    texts = {p["text"] for p in retrieve(query="resistor")["passages"]}
    assert texts == {"resistor old chunk", "resistor seed"}


def test_same_name_in_two_folders_keeps_both(project: Path, tmp_path: Path) -> None:
    for book, text in (("A", "alpha thevenin"), ("B", "beta norton")):
        d = tmp_path / book  # a person may add a file from anywhere on their own command line
        d.mkdir()
        (d / ("notes" * 12 + ".md")).write_text(text)
        add_doc(str(d / ("notes" * 12 + ".md")), tags={"book_id": book})
    got = [retrieve({"book_id": b}, query="thevenin norton")["passages"][0]["text"] for b in "AB"]
    assert got == ["alpha thevenin", "beta norton"]
