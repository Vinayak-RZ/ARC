"""Two sources in one diagram: the step result is the response to both together (issue 116)."""

from __future__ import annotations

from itertools import pairwise
from pathlib import Path

import numpy as np
import pytest

control = pytest.importorskip("control")

from electrical_engineer.control_studio.analyze import analyze
from electrical_engineer.control_studio.compose import compose_closed_loop
from electrical_engineer.control_studio.simulate import simulate


def _diagram(blocks: list[tuple], wires: list[tuple[str, str]]) -> dict:
    return {
        "schema": "arc.control_studio.v1",
        "blocks": [{"id": i, "type": t, "params": p} for i, t, p in blocks],
        "wires": [{"id": f"w{n}", "from": a, "to": b} for n, (a, b) in enumerate(wires)],
    }


# r --> (+ e, -y) --> K=4 --> (+ , - d) --> 1/(s+1) --> y
_ONE_BLOCKS = [
    ("r", "step", {"amplitude": 2.0}),
    ("e", "sum", {"signs": "+-"}),
    ("k", "gain", {"k": 4.0}),
    ("g", "transfer_function", {"tf": "1/(s+1)"}),
    ("y", "scope", {}),
]
_ONE_WIRES = [("r:out", "e:in1"), ("e:out", "k:in"), ("g:out", "y:in"), ("g:out", "e:in2")]
_D = ("d", "step", {"amplitude": 3.0})


def _one_source() -> dict:
    return _diagram(_ONE_BLOCKS, [*_ONE_WIRES, ("k:out", "g:in")])


def _with_load(load: tuple = _D, *between: tuple) -> dict:
    ids = [load[0], *[b[0] for b in between]]
    path = [(f"{a}:out", f"{b}:in") for a, b in pairwise(ids)]
    return _diagram(
        [*_ONE_BLOCKS, ("s", "sum", {"signs": "+-"}), load, *between],
        [*_ONE_WIRES, ("k:out", "s:in1"), *path, (f"{ids[-1]}:out", "s:in2"), ("s:out", "g:in")],
    )


def test_reference_step_and_load_step_are_added(tmp_path: Path) -> None:
    # (s+1) Y = 4 (R - Y) - D, so Y = (4R - D)/(s+5). With R = 2/s and D = 3/s:
    # Y = 5/(s (s+5)), y(t) = 1 - exp(-5t). Final value 1, error to the reference 2 - 1 = 1.
    out = simulate(_with_load(), run_dir=tmp_path, t_final=10.0, plots=False)
    t, y = np.array(out["step_series"]["t"]), np.array(out["step_series"]["y"])
    assert y == pytest.approx(1.0 - np.exp(-5.0 * t), abs=1e-6)
    assert out["y_ss"] == pytest.approx(1.0) and out["y_final"] == pytest.approx(1.0)
    assert out["error_constants"]["ess_step"] == pytest.approx(1.0)
    assert out["step_series"]["setpoint"] == 2.0
    assert out["unchecked"] is False and out["unchecked_reasons"] == []
    assert analyze(_with_load(), run_dir=tmp_path, plots=False)["unchecked"] is False


def test_a_block_only_the_load_passes_through_counts(tmp_path: Path) -> None:
    # The load passes through a gain of 2 first: Y = (4R - 2D)/(s+5), final value (8 - 6)/5 = 0.4.
    out = simulate(_with_load(_D, ("h", "gain", {"k": 2.0})), run_dir=tmp_path, plots=False)
    assert out["y_ss"] == pytest.approx(0.4) and out["y_final"] == pytest.approx(0.4)


def test_one_source_is_unchanged(tmp_path: Path) -> None:
    # Y = 4R/(s+5): final value 8/5 = 1.6, error 0.4. The series is python-control's own, to the last bit.
    d = _one_source()
    out = simulate(d, run_dir=tmp_path, t_final=10.0, plots=False)
    t = np.linspace(0, 10.0, 500)
    _, y = control.step_response(compose_closed_loop(d)[0] * control.tf([2.0], [1.0]), T=t)
    assert out["step_series"]["y"] == [float(v) for v in y]
    assert out["y_ss"] == pytest.approx(1.6) and out["error_constants"]["ess_step"] == pytest.approx(0.4)
    assert out["unchecked"] is False and out["unchecked_reasons"] == []


def test_a_load_that_cannot_be_added_is_named(tmp_path: Path) -> None:
    # A derivative straight into the scope's sum: its step response is an impulse, which has no samples.
    d = _one_source()
    d["wires"] = [w for w in d["wires"] if w["to"] != "y:in"]
    d["blocks"] += [
        {"id": "d", "type": "step", "params": {}, "label": "Load"},
        {"id": "dd", "type": "derivative", "params": {}},
        {"id": "o", "type": "sum", "params": {"signs": "++"}},
    ]
    d["wires"] += [
        {"id": "a", "from": "g:out", "to": "o:in1"},
        {"id": "b", "from": "d:out", "to": "dd:in"},
        {"id": "c", "from": "dd:out", "to": "o:in2"},
        {"id": "f", "from": "o:out", "to": "y:in"},
    ]
    out = simulate(d, run_dir=tmp_path, plots=False)
    assert out["unchecked"] is True and out["y_ss"] == pytest.approx(1.6)
    assert out["unchecked_reasons"][0].startswith("only the response to Step is shown, not Load: ")


def test_blocks_with_the_same_name_are_told_apart(tmp_path: Path) -> None:
    # A load path with no linear model cannot be added; the reference's own answer stands.
    out = simulate(_with_load(_D, ("z", "zoh", {})), run_dir=tmp_path, plots=False)
    assert out["y_ss"] == pytest.approx(1.6) and out["unchecked"] is True
    assert out["unchecked_reasons"][0] == "only the response to Step (r) is shown, not Step (d): Arc has no linear model for Zoh"


def test_a_model_from_meta_has_one_input(tmp_path: Path) -> None:
    d = _with_load()
    d["blocks"] = [{**b, "type": "zoh"} if b["id"] == "g" else b for b in d["blocks"]]
    d["meta"] = {"num": [1.0], "den": [1.0, 1.0]}
    reasons = simulate(d, run_dir=tmp_path, plots=False)["unchecked_reasons"]
    assert reasons == [
        "Arc has no linear model for Zoh, so the numbers come from the model saved with this diagram, not from the blocks",
        "only the response to Step (r) is shown, not Step (d): the model saved with this diagram has one input",
    ]


@pytest.mark.parametrize(
    "between",
    [
        ("h", "transfer_function", {"tf": "garbage"}),
        ("h", "transfer_function", {"tf": "1/0"}),
        ("h", "transfer_function", {"tf": "1/(s"}),
        ("h", "lag", {"tau": "abc"}),
        None,  # the load's own amplitude
    ],
)
def test_a_bad_value_on_the_load_path_is_named(tmp_path: Path, between) -> None:
    d = _with_load(_D, between) if between else _with_load(("d", "step", {"amplitude": "abc"}))
    out = simulate(d, run_dir=tmp_path, plots=False)
    assert out["ok"] is True and out["y_ss"] == pytest.approx(1.6)
    (reason,) = out["unchecked_reasons"]
    assert reason.startswith("only the response to Step (r) is shown, not Step (d): ")
    assert reason.endswith(" has a value Arc cannot read")


def test_the_order_of_the_blocks_does_not_pick_the_setpoint(tmp_path: Path) -> None:
    d = _with_load()
    swapped = {**d, "blocks": sorted(d["blocks"], key=lambda b: b["id"] != "d")}  # the load listed first
    one, two = (simulate(x, run_dir=tmp_path, t_final=10.0, plots=False) for x in (d, swapped))
    assert two["step_series"]["y"] == one["step_series"]["y"]
    assert two["step_series"]["setpoint"] == one["step_series"]["setpoint"] == 2.0
    assert two["error_constants"]["ess_step"] == one["error_constants"]["ess_step"] == pytest.approx(1.0)
    assert two["unchecked_reasons"] == []


def test_two_sources_into_the_same_sum_have_no_single_setpoint(tmp_path: Path) -> None:
    # Y = 4 (R + D - Y)/(s+1), so Y = 4 (R + D)/(s+5): final value 4 * 5 / 5 = 4.
    d = _one_source()
    d["blocks"] = [{**b, "params": {"signs": "+-+"}} if b["id"] == "e" else b for b in d["blocks"]]
    d["blocks"].append({"id": "d", "type": "step", "params": {"amplitude": 3.0}})
    d["wires"].append({"id": "a", "from": "d:out", "to": "e:in3"})
    out = simulate(d, run_dir=tmp_path, plots=False)
    assert out["y_ss"] == pytest.approx(4.0)
    assert out["step_series"]["setpoint"] is None and out["error_constants"]["ess_step"] is None
    assert out["unchecked_reasons"] == ["Arc cannot tell which source is the setpoint, so no setpoint error is shown"]


def test_an_unwired_source_is_not_named(tmp_path: Path) -> None:
    d = _with_load(_D, ("z", "zoh", {}))
    d["blocks"].insert(0, {"id": "x", "type": "step", "params": {}, "label": "Spare"})
    (reason,) = simulate(d, run_dir=tmp_path, plots=False)["unchecked_reasons"]
    assert reason == "only the response to Step (r) is shown, not Step (d): Arc has no linear model for Zoh"
