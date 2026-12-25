"""Every answer has a name and a unit, taken from the step that computed it."""

from __future__ import annotations

import pytest

from electrical_engineer.catalog import list_workflow_ids
from electrical_engineer.circuit.answer_label import KEY_NAMES, answer_label, format_answer
from electrical_engineer.circuit.title import run_title
from electrical_engineer.engines.ee_v2_runner import DEFAULT_VALUE_KEY
from electrical_engineer.runner.execute import execute


def test_every_solver_answer_has_a_name() -> None:
    assert set(DEFAULT_VALUE_KEY.values()) <= set(KEY_NAMES)


def test_the_label_comes_from_the_step_with_that_value() -> None:
    steps = {"a": {"value": 1.0, "value_key": "gain", "unit": "1"}, "b": {"value": 0.03, "value_key": "C_F", "unit": "F"}}
    assert answer_label(steps, 0.03) == ("Capacitance", "F")
    assert answer_label(steps, 1.0) == ("Gain", "")
    assert answer_label(steps, 7.0) is None


@pytest.mark.parametrize(
    ("value", "unit", "shown"),
    [
        (0.0012, "A", "1.20 mA"),
        (8.79e-9, "F/km", "8.79 nF/km"),
        (0.0599, "Hz", "0.0599 Hz"),
        (1.234e6, "W", "1.23 MW"),
        (0.002, "", "0.002"),
        (3, "", "3"),
        (0, "V", "0.00 V"),
        (45.5, "°", "45.50°"),
        (float("nan"), "V", "nan"),
    ],
)
def test_numbers_keep_their_size(value: float, unit: str, shown: str) -> None:
    assert format_answer(value, unit) == shown


def test_a_run_saves_name_and_unit(tmp_path) -> None:
    out = execute("resonance-study", run_root=tmp_path, problem={"solver": "resonance", "r": 10, "l": 1e-3, "c": 1e-6, "config": "series"})
    summary = out["summary"]
    assert not summary["unchecked"]
    assert (summary["quantity"], summary["unit"]) == ("Resonant frequency", "Hz")
    assert summary["value"] == pytest.approx(5032.92, abs=0.01)


def test_an_unchecked_run_has_no_answer_to_name(tmp_path) -> None:
    assert "quantity" not in execute("resonance-study", run_root=tmp_path)["summary"]


def test_workflow_titles_read_as_words() -> None:
    titles = {w: run_title(w) for w in list_workflow_ids(None)}
    assert titles["study-machines-v2"] == "Study machines"
    assert titles["agc-two-area-study"] == "AGC two area"
    assert titles["pid-zn-ultimate-study"] == "PID tuning from steady swings"
    assert titles["rectifier-1ph-study"] == "Single-phase rectifier"
    assert not any(t.lower().endswith("study") or "  " in t for t in titles.values())
