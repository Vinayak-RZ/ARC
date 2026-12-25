"""Curriculum load and validate."""

from __future__ import annotations

import copy

from electrical_engineer.learn.curriculum import (
    expand_topics,
    load_curriculum,
    validate,
)


def test_real_curriculum_validates() -> None:
    data = load_curriculum()
    assert data["schema"] == "arc.curriculum.v1"
    assert data["current_semester"] == 5
    errs = validate(data)
    assert errs == [], errs


def test_bad_recipe_caught() -> None:
    data = copy.deepcopy(load_curriculum())
    subj = next(s for sem in data["semesters"] for s in sem["subjects"] if s["id"] == "eec-303")
    subj["topics"] = [{"id": "t1", "title": "T", "anchor": "", "recipes": ["not-a-real-recipe"], "labs": []}]
    errs = validate(data)
    assert any("not-a-real-recipe" in e for e in errs)


def test_coverage_expansion_yields_topics() -> None:
    topics = expand_topics({"id": "x", "units_from": "circuits", "topic_recipes": {"01-charge-current-voltage-power": ["r"]}})
    assert topics and all(t["id"] and t["title"] for t in topics)
    assert topics[0]["id"] == "01-charge-current-voltage-power"
    assert topics[0]["recipes"] == ["r"]


def test_pending_removed_all_recipes_known() -> None:
    data = load_curriculum()
    errs = validate(data)
    assert errs == [], errs
