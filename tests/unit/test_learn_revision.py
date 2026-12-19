"""Revision graph data, validation and feedback."""

from __future__ import annotations

from pathlib import Path

from electrical_engineer.learn import revision


def test_real_graph_validates() -> None:
    errs = revision.validate(revision.load_graph())
    assert errs == [], errs


def test_payload_shape() -> None:
    p = revision.payload()
    ids = {c["id"] for c in p["concepts"]}
    assert len(ids) >= 40
    assert all(e["from"] in ids and e["to"] in ids for e in p["edges"])
    assert all(c["sem"] >= 1 for c in p["concepts"])


def test_laplace_feeds_control() -> None:
    edges = {(e["from"], e["to"]) for e in revision.payload()["edges"]}
    assert ("laplace", "tf") in edges


def test_cycle_and_backward_edge_caught() -> None:
    data = revision.load_graph()
    bad = dict(data)
    bad["edges"] = list(data["edges"]) + [
        {"from": "drives", "to": "laplace", "kind": "needs", "why": "x"}
    ]
    errs = revision.validate(bad)
    assert any("backward" in e for e in errs)


def test_unknown_subject_caught() -> None:
    data = revision.load_graph()
    bad = dict(data)
    bad["concepts"] = [dict(data["concepts"][0], subject="nope")] + list(data["concepts"][1:])
    assert any("unknown subject" in e for e in revision.validate(bad))


def test_feedback_roundtrip(tmp_path: Path) -> None:
    entry = revision.add_feedback(
        tmp_path, {"reason": "wrong_direction", "from": "laplace", "to": "tf", "comment": "hi"}
    )
    assert entry["reason"] == "wrong_direction"
    assert revision.list_feedback(tmp_path)[0]["to"] == "tf"


def test_feedback_rejects_unknown(tmp_path: Path) -> None:
    for body in ({"reason": "nope"}, {"reason": "other", "concept": "zzz"}):
        try:
            revision.add_feedback(tmp_path, body)
        except ValueError:
            continue
        raise AssertionError("expected ValueError")
