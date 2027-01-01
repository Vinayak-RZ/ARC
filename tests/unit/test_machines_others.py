"""The DC motor page: every number twice, and the page's own model held to the same answers."""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import pytest

from electrical_engineer.machines_studio import others
from electrical_engineer.studio_kernel import simulators

PAGE = Path(__file__).parents[2] / "ui/src/studio-engine/machines"


def _values(kind: str, **params) -> dict:
    out = simulators.run("machine", {"kind": kind, "skip_svg": True, **params})
    assert out["ok"], out
    return out["values"]


def _reference(kind: str) -> list[dict]:
    """``<kind>.test.js`` holds the page's model to this file, so the file must say what the solver says."""
    return json.loads((PAGE / f"{kind}.reference.json").read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("case", _reference("dc"), ids=lambda c: json.dumps(c["set"]))
def test_the_dc_page_is_compared_with_these_answers(case: dict) -> None:
    got = _values("dc", **{"t_load": 50, **case["set"]})
    assert {k: v["value"] for k, v in got.items()} == pytest.approx(case["want"], rel=1e-9, abs=1e-9)


def test_dc_reference_case_from_the_plan() -> None:
    at = _values("dc", v=220, ra=0.5, kt=1.2, t_load=20)
    assert at["current_a"]["value"] == pytest.approx(16.67, abs=0.005)
    assert at["speed_rpm"]["value"] == pytest.approx(1684, abs=0.5)
    assert {v["status"] for v in at.values()} == {"verified"}


def test_fifty_random_dc_motors_agree_both_ways() -> None:
    rng = random.Random(2027)
    for _ in range(50):
        v, ra, kt = rng.uniform(12, 600), rng.uniform(0.02, 5), rng.uniform(0.05, 4)
        t_load = rng.uniform(0.01, 0.99) * kt * v / ra
        bad = {k: x for k, x in _values("dc", v=v, ra=ra, kt=kt, t_load=t_load).items() if x["status"] != "verified"}
        assert not bad, (v, ra, kt, t_load, bad)


def test_dc_at_standstill_and_past_it() -> None:
    still = _values("dc", v=220, ra=0.5, kt=1.2, t_load=1.2 * 220 / 0.5)
    assert still["current_a"]["value"] == pytest.approx(440) and still["current_a"]["status"] == "verified"
    assert still["speed_rpm"]["value"] == pytest.approx(0, abs=1e-9) and still["torque_nm"]["status"] == "unchecked"
    past = _values("dc", v=220, ra=0.5, kt=1.2, t_load=600)
    assert {v["status"] for v in past.values()} == {"unchecked"}
    assert "no speed" in past["speed_rpm"]["reason"]


def test_a_wrong_dc_answer_is_not_verified(monkeypatch) -> None:
    real = others.dc_by_power
    monkeypatch.setattr(others, "dc_by_power", lambda *a: tuple(x * 1.01 for x in real(*a)))
    at = others.dc_values(220, 0.5, 1.2, 20)
    assert at["current_a"]["status"] == at["speed_rpm"]["status"] == at["heat_w"]["status"] == "unchecked"
    assert math.isclose(at["current_a"]["value"], 20 / 1.2)
