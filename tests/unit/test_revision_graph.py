"""The revision map's data: no repeats, and every link leads somewhere."""

from __future__ import annotations

import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
GRAPH = yaml.safe_load((ROOT / "src/electrical_engineer/learn/revision_graph.yaml").read_text(encoding="utf-8"))
CONCEPTS = GRAPH["concepts"]


def test_no_formula_is_listed_twice_in_a_topic() -> None:
    for concept in CONCEPTS:
        formulas = concept.get("formulas") or []
        assert formulas, concept["id"]
        plain = [re.sub(r"\\(text|quad|qquad|left|right|[,;!])|[{}\s]", "", f["tex"]) for f in formulas]
        assert len(plain) == len(set(plain)), concept["id"]
        labels = [f["label"] for f in formulas]
        assert len(labels) == len(set(labels)), concept["id"]


def test_lessons_point_at_real_topics() -> None:
    ids = {c["id"] for c in CONCEPTS}
    metas = list((ROOT / "ui/src/explore/lessons").glob("*/meta.js"))
    assert metas
    for meta in metas:
        topics = re.search(r"topics:\s*\[([^\]]*)\]", meta.read_text(encoding="utf-8"))
        # some courses, such as machine learning, are not on the map yet
        assert not topics or set(re.findall(r'"([^"]+)"', topics[1])) <= ids, meta.parent.name
