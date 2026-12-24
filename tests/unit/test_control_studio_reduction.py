"""Block-graph reduction against hand-derived transfer functions, and what simulate/analyze say of them."""

from __future__ import annotations

import math
from itertools import pairwise
from pathlib import Path

import numpy as np
import pytest

control = pytest.importorskip("control")

from electrical_engineer.control_studio.analyze import analyze
from electrical_engineer.control_studio.compose import (
    compose_closed_loop,
    open_loop_with_controller,
)
from electrical_engineer.control_studio.goldens import GOLDENS
from electrical_engineer.control_studio.margins import extract_margins
from electrical_engineer.control_studio.mcp_tools import handle_tool
from electrical_engineer.control_studio.schema import StudioError
from electrical_engineer.control_studio.session import ensure_run_session
from electrical_engineer.control_studio.simulate import simulate


def _diagram(blocks: list[tuple], wires: list[tuple[str, str]], **meta) -> dict:
    return {
        "schema": "arc.control_studio.v1",
        "blocks": [{"id": i, "type": t, "params": p} for i, t, p in blocks],
        "wires": [{"id": f"w{n}", "from": a, "to": b} for n, (a, b) in enumerate(wires)],
        "meta": meta,
    }


def _loop(plant: tuple, *, source=("r", "step", {}), forward=(), h: float | None = None, signs: str = "+-") -> dict:
    chain = [*forward, plant]
    ids = ["sum", *[b[0] for b in chain]]
    blocks = [source, ("sum", "sum", {"signs": signs}), *chain, ("y", "scope", {})]
    wires = [("r:out", "sum:in1"), *[(f"{a}:out", f"{b}:in") for a, b in pairwise(ids)], (f"{ids[-1]}:out", "y:in")]
    if h is None:
        return _diagram(blocks, [*wires, (f"{ids[-1]}:out", "sum:in2")])
    blocks.append(("h", "gain", {"k": h}))
    return _diagram(blocks, [*wires, (f"{ids[-1]}:out", "h:in"), ("h:out", "sum:in2")])


def _tf(expr: str, bid: str = "g") -> tuple:
    return (bid, "transfer_function", {"tf": expr})


def _coeffs(sys) -> tuple[list[float], list[float]]:
    den = sys.den[0][0]
    return (sys.num[0][0] / den[0]).tolist(), (den / den[0]).tolist()


@pytest.mark.parametrize("wire_order", [1, -1])
@pytest.mark.parametrize("block_order", [1, -1])
def test_sensor_gain_is_in_the_loop_whatever_the_order(wire_order: int, block_order: int) -> None:
    d = _loop(_tf("1/(s*(s+1)*(s+2))"), h=10.0)
    d["wires"] = d["wires"][::wire_order]
    d["blocks"] = d["blocks"][::block_order]
    # T = G/(1 + GH) = 1/(s^3 + 3s^2 + 2s + 10)
    num, den = _coeffs(compose_closed_loop(d)[0])
    assert num == pytest.approx([1.0]) and den == pytest.approx([1.0, 3.0, 2.0, 10.0])
    # Phase of GH is -180 deg at w = sqrt(2), where |GH| = 10/(1*2*3) = 10/6: GM = 6/10.
    m = extract_margins(open_loop_with_controller(d)[0])
    assert m["phase_crossover_rad_s"] == pytest.approx(math.sqrt(2.0), rel=1e-6)
    assert m["gain_margin_db"] == pytest.approx(20 * math.log10(0.6), abs=1e-6)
    # w*sqrt(w^2+1)*sqrt(w^2+4) = 10 gives the gain crossover: a cubic in w^2.
    w = math.sqrt(max(np.roots([1.0, 5.0, 4.0, -100.0]).real))
    assert m["phase_margin_deg"] == pytest.approx(90 - math.degrees(math.atan(w) + math.atan(w / 2)), abs=1e-3)
    assert m["phase_margin_deg"] < 0


def test_unstable_loop_has_no_steady_state(tmp_path: Path) -> None:
    out = simulate(_loop(_tf("1/(s*(s+1)*(s+2))"), h=10.0), run_dir=tmp_path)
    assert out["routh"]["stable"] is False  # 3*2 < 10
    assert out["y_ss"] is None and out["error_constants"] is None
    assert out["step_series"]["metrics"]["status"] == "not_settled"


def _cascade() -> dict:
    return _diagram(
        [
            ("r", "step", {}),
            ("s1", "sum", {"signs": "+-"}),
            ("c", "gain", {"k": 2.0}),
            ("s2", "sum", {"signs": "+-"}),
            _tf("10/(s+1)", "g1"),
            _tf("1/s", "g2"),
            ("tach", "gain", {"k": 3.0}),
            ("y", "scope", {}),
        ],
        [
            ("r:out", "s1:in1"),
            ("s1:out", "c:in"),
            ("c:out", "s2:in1"),
            ("s2:out", "g1:in"),
            ("g1:out", "tach:in"),
            ("tach:out", "s2:in2"),
            ("g1:out", "g2:in"),
            ("g2:out", "y:in"),
            ("g2:out", "s1:in2"),
        ],
    )


@pytest.mark.parametrize("order", [1, -1])
def test_inner_loop_is_kept(order: int) -> None:
    d = _cascade()
    d["wires"] = d["wires"][::order]
    # Inner loop 10/(s + 1 + 30) = 10/(s+31); outer L = 20/(s(s+31)); T = 20/(s^2 + 31s + 20).
    num, den = _coeffs(compose_closed_loop(d)[0])
    assert num == pytest.approx([20.0]) and den == pytest.approx([1.0, 31.0, 20.0])
    loop, meta = open_loop_with_controller(d)
    num, den = _coeffs(loop)
    assert num == pytest.approx([20.0]) and den == pytest.approx([1.0, 31.0, 0.0])
    assert meta["forward_chain"] == ["c", "g1", "g2"]


def test_parallel_paths_and_positive_feedback() -> None:
    d = _diagram(
        [("r", "step", {}), _tf("1/(s+1)", "a"), _tf("2/(s+3)", "b"), ("s", "sum", {"signs": "++"}), ("y", "scope", {})],
        [("r:out", "a:in"), ("r:out", "b:in"), ("a:out", "s:in1"), ("b:out", "s:in2"), ("s:out", "y:in")],
    )
    num, den = _coeffs(compose_closed_loop(d)[0])  # 1/(s+1) + 2/(s+3) = (3s+5)/(s^2+4s+3)
    assert num == pytest.approx([3.0, 5.0]) and den == pytest.approx([1.0, 4.0, 3.0])
    _, den = _coeffs(compose_closed_loop(_loop(_tf("2/(s+1)"), signs="++"))[0])
    assert den == pytest.approx([1.0, -1.0])  # s + 1 - 2


def test_deeply_nested_loops_stay_fast() -> None:
    n = 20  # y = x_n; each integrator output feeds its own sum: denominator s^n + s^(n-1) + ... + 1
    ids = [f"s{i}" for i in range(n)] + [f"i{i}" for i in range(n)]
    blocks = [("r", "step", {}), *[(b, "sum" if b[0] == "s" else "integrator", {}) for b in ids], ("y", "scope", {})]
    wires = [(f"{a}:out", f"{b}:in1") for a, b in pairwise(["r", *ids, "y"])]
    wires += [(f"i{i}:out", f"s{n - 1 - i}:in2") for i in range(n)]
    num, den = _coeffs(compose_closed_loop(_diagram(blocks, wires))[0])
    assert num == pytest.approx([1.0]) and den == pytest.approx([1.0] * (n + 1))


def test_source_that_never_reaches_the_scope_is_refused() -> None:
    d = _loop(_tf("1/(s+1)"))
    d["wires"] = [w for w in d["wires"] if w["from"] != "r:out"]
    with pytest.raises(StudioError, match="no block between a source and the scope"):
        compose_closed_loop(d)


def test_ambiguous_wiring_is_refused() -> None:
    d = _loop(_tf("1/(s+1)"))
    d["wires"].append({"id": "extra", "from": "r:out", "to": "g:in"})
    with pytest.raises(StudioError, match="two wires"):
        compose_closed_loop(d)


def test_edited_blocks_win_over_stale_meta() -> None:
    d = GOLDENS["unity_first_order"]()
    next(b for b in d["blocks"] if b["id"] == "G")["params"]["k"] = 100.0  # meta still says 10/(s+1)
    _, den = _coeffs(compose_closed_loop(d)[0])
    assert den == pytest.approx([1.0, 101.0])


def test_run_session_simulates_the_problem_plant(tmp_path: Path) -> None:
    d = ensure_run_session("cs-run-x", "t", tmp_path, plant_k=4.0, plant_tau=2.0)["diagram"]
    assert simulate(d, run_dir=tmp_path)["y_ss"] == pytest.approx(4.0 / 5.0)  # K/(1+K); tau drops out


def test_step_amplitude_scales_the_response(tmp_path: Path) -> None:
    out = simulate(_loop(_tf("4/(s+1)"), source=("r", "step", {"amplitude": 5.0})), run_dir=tmp_path)
    # y(t) = 5 * 4/5 * (1 - exp(-5t))
    t, y = np.array(out["step_series"]["t"]), np.array(out["step_series"]["y"])
    assert y == pytest.approx(4.0 * (1 - np.exp(-5.0 * t)), abs=1e-6)
    assert out["y_ss"] == pytest.approx(4.0) and out["step_series"]["setpoint"] == 5.0
    assert out["error_constants"]["ess_step"] == pytest.approx(1.0)
    assert out["error_constants"]["Kp"] == pytest.approx(4.0)


def test_ramp_source_runs_as_a_ramp(tmp_path: Path) -> None:
    out = simulate(_loop(_tf("4/(s*(s+2))"), source=("r", "ramp", {"slope": 3.0})), run_dir=tmp_path, t_final=20.0)
    # Kv = 4/2 = 2, so the ramp error settles at 3/2.
    assert out["error_constants"]["ess_ramp"] == pytest.approx(1.5)
    assert 3.0 * 20.0 - out["y_final"] == pytest.approx(1.5, abs=1e-6)
    assert out["y_ss"] is None and out["step_series"]["input"] == "ramp"


def test_sine_source_matches_the_frequency_response(tmp_path: Path) -> None:
    src = ("r", "sine", {"amplitude": 2.0, "frequency_hz": 0.5})
    out = simulate(_loop(_tf("4/(s+1)"), source=src), run_dir=tmp_path, t_final=20.0)
    t, y = np.array(out["step_series"]["t"]), np.array(out["step_series"]["y"])
    g = 4.0 / (1j * math.pi + 5.0)
    tail = t > 10.0
    assert y[tail] == pytest.approx(2 * abs(g) * np.sin(math.pi * t[tail] + np.angle(g)), abs=1e-6)


def test_final_value_does_not_depend_on_the_window(tmp_path: Path) -> None:
    out = simulate(_loop(_tf("1/(100*s+1)")), run_dir=tmp_path, t_final=10.0)
    assert out["y_ss"] == pytest.approx(0.5) and out["error_constants"]["Kp"] == pytest.approx(1.0)


def test_saturation_is_unchecked(tmp_path: Path) -> None:
    forward = [("k", "gain", {"k": 10.0}), ("sat", "saturation", {"upper": 0.1, "lower": -0.1})]
    d = _loop(_tf("4/(s+1)"), forward=forward)
    # The real loop is limited to y = 4*0.1 = 0.4, which the linear answer 40/41 misses.
    for out in (simulate(d, run_dir=tmp_path), analyze(d, run_dir=tmp_path)):
        assert out["unchecked"] is True and "saturation sat" in out["unchecked_reasons"][0]


@pytest.mark.parametrize("btype", ["plant_agc_area", "zoh", "discrete_tf", "library", "state_space"])
def test_block_without_linear_model_gives_no_number(btype: str) -> None:
    with pytest.raises(StudioError, match="no linear model"):
        compose_closed_loop(_loop(("g", btype, {})))


def test_mcp_marks_an_uncomposable_diagram_unchecked() -> None:
    made = handle_tool("control_studio_create_diagram", {"seed_diagram": _loop(("g", "plant_agc_area", {}))})
    out = handle_tool("control_studio_simulate", {"session_id": made["session_id"]})
    assert out["unchecked"] is True and "plant_agc_area" in out["error"]


def test_second_source_is_reported(tmp_path: Path) -> None:
    d = _loop(_tf("4/(s+1)"))
    d["blocks"] += [{"id": "d", "type": "step", "params": {}}, {"id": "s2", "type": "sum", "params": {"signs": "++"}}]
    d["wires"] = [w for w in d["wires"] if w["to"] != "g:in"] + [
        {"id": "a", "from": "sum:out", "to": "s2:in1"},
        {"id": "b", "from": "d:out", "to": "s2:in2"},
        {"id": "c", "from": "s2:out", "to": "g:in"},
    ]
    out = simulate(d, run_dir=tmp_path)
    assert out["unchecked"] is True and "not d" in out["unchecked_reasons"][0]


def test_analyze_keeps_the_imaginary_parts(tmp_path: Path) -> None:
    out = analyze(_loop(_tf("4/(s*(s+2))")), run_dir=tmp_path)  # s^2 + 2s + 4: -1 +- j*sqrt(3)
    assert sorted(p["im"] for p in out["poles"]) == pytest.approx([-math.sqrt(3), math.sqrt(3)])
    assert [p["re"] for p in out["poles"]] == pytest.approx([-1.0, -1.0])


def test_zero_gain_gives_zero_output(tmp_path: Path) -> None:
    out = simulate(_loop(_tf("4/(s+1)"), forward=[("k", "gain", {"k": 0})]), run_dir=tmp_path)
    assert out["y_ss"] == 0.0 and max(map(abs, out["step_series"]["y"])) == 0.0
