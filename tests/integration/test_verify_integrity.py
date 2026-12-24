"""Derived must not be copied from golden simulation fixtures."""

from __future__ import annotations

import math

import pytest

from electrical_engineer.collab.control_derive import derive_control_metrics


def test_control_derived_follows_problem_not_golden_fixture() -> None:
    """Perturbing the golden diagram must not move hand-derived values; only problem params matter."""
    problem = {
        "kind": "unity_feedback",
        "golden": "unity_first_order",
        "num": [10],
        "den": [1, 1],
        "tf": "10/(s+1)",
    }
    base = derive_control_metrics(problem)
    assert base is not None
    assert float(base["y_ss"]) == pytest.approx(10.0 / 11.0)
    assert float(base["t_settle_s"]) == pytest.approx(math.log(50.0) / 11.0, rel=0.02)

    bumped = derive_control_metrics({**problem, "num": [8]})
    assert bumped is not None
    assert float(bumped["y_ss"]) == pytest.approx(8.0 / 9.0)
    assert base["y_ss"] != bumped["y_ss"]

    same = derive_control_metrics(problem)
    assert float(same["y_ss"]) == float(base["y_ss"])


@pytest.mark.parametrize(
    "problem",
    [{"tf": "10/(s+2)"}, {"num": [10], "den": [1, 2]}, {"num": [5], "den": [0.5, 1]}],
)
def test_control_derivation_uses_the_plant_pole(problem: dict) -> None:
    """10/(s+2) = 5/(0.5s+1): closed loop 10/(s+12), so y = 10/12 and t_s = ln(50)/12."""
    out = derive_control_metrics(problem)
    assert out["y_ss"] == pytest.approx(10.0 / 12.0)
    assert out["t_settle_s"] == pytest.approx(math.log(50.0) / 12.0)


@pytest.mark.parametrize(
    ("problem", "value"),
    [
        ({"num": [1], "den": [1, -1]}, None),  # unstable: no final value
        ({"num": [3], "den": [1, 3, 2]}, 1.5),  # G(0)
        ({"tf": "10/(s+2)"}, 10.0 / 12.0),
    ],
)
def test_control_run_never_reports_the_stock_lab_number(tmp_path, problem: dict, value) -> None:
    pytest.importorskip("control")
    from electrical_engineer.runner.execute import execute

    out = execute("solve-control-problem", run_root=tmp_path, problem=problem)
    summary = out.get("summary") or out
    assert summary["value"] == (None if value is None else pytest.approx(value))
    assert summary["unchecked"] is (value is None)
