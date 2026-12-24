"""ngspice runs against hand formulas. Every expected number here is worked out in this file."""

from __future__ import annotations

import cmath
import math

import pytest

from electrical_engineer.engines import spice_runner as sr

pytestmark = pytest.mark.skipif(
    sr._ngspice_executable() is None, reason="ngspice is not installed, so there is nothing to compare"
)


def run(cir: str, tmp_path, **problem) -> float:
    out = sr.run_spice_netlist(cir, tmp_path, problem)
    assert out["ok"], out
    assert out["unchecked"] is False
    return out["value"]


@pytest.mark.parametrize(("r1", "r2", "want"), [(1e3, 3e3, 7.5), (1e3, 1e3, 5.0), (4.7e3, 330, 10 * 330 / 5030)])
def test_dc_divider(tmp_path, r1, r2, want) -> None:
    cir = f"* divider\nV1 in 0 10\nR1 in out {r1}\nR2 out 0 {r2}\n.end\n"
    assert run(cir, tmp_path, probe="v(out)") == pytest.approx(want, rel=1e-6)
    assert run(cir, tmp_path, probe="v(in,out)") == pytest.approx(10 - want, rel=1e-6)
    assert run(cir, tmp_path, probe="i(V1)") == pytest.approx(-10 / (r1 + r2), rel=1e-6)


def test_missing_probe_and_empty_netlist_give_no_value(tmp_path) -> None:
    cir = "* divider\nV1 1 0 10\nR1 1 2 1k\nR2 2 0 1k\n.end\n"
    for out in (sr.run_spice_netlist(cir, tmp_path, {"probe": "v(99)"}), sr.run_spice_netlist("* x\n", tmp_path, {})):
        assert out["ok"] is False and out["unchecked"] is True and "value" not in out


@pytest.mark.parametrize("f", [50.0, 159.15494, 2000.0])
def test_ac_magnitude_and_phase(tmp_path, f) -> None:
    cir = "* rc\nV1 1 0 AC 5\nR1 1 2 1k\nC1 2 0 1u\n.end\n"
    h = 5 / (1 + 2j * math.pi * f * 1e-3)
    assert run(cir, tmp_path, analysis="ac", f_hz=f) == pytest.approx(abs(h), rel=1e-6)
    phase = run(cir, tmp_path, analysis="ac", f_hz=f, probe="ph(v(2))")
    assert phase == pytest.approx(math.degrees(cmath.phase(h)), abs=1e-3)


def test_ac_reads_the_asked_frequency_not_the_end_of_the_sweep(tmp_path) -> None:
    cir = "* rc\nV1 1 0 AC 5\nR1 1 2 1k\nC1 2 0 1u\n.ac dec 10 1 1meg\n.end\n"
    assert run(cir, tmp_path, probe="v(2)", f_hz=159.15494) == pytest.approx(5 / math.sqrt(2), rel=1e-5)


def test_named_nodes_through_the_recipe(tmp_path) -> None:
    from electrical_engineer.runner.execute import execute

    cir = "* divider\nV1 in 0 10\nR1 in out 1k\nR2 out 0 3k\n.end\n"
    out = execute("simulate-circuit", run_root=tmp_path, problem={"cir": cir})
    assert out["summary"]["value"] == pytest.approx(7.5)


def rlc(t: float, r: float, l: float = 10e-3, c: float = 100e-6, v: float = 10.0) -> float:
    """Capacitor voltage of a series RLC from rest, from the two roots of LC s^2 + RC s + 1."""
    a, w2 = r / (2 * l), 1 / (l * c)
    root = cmath.sqrt(a * a - w2)
    s1, s2 = -a + root, -a - root
    return (v * (1 + (s2 * cmath.exp(s1 * t) - s1 * cmath.exp(s2 * t)) / (s1 - s2))).real


def pulse_rlc(r: float) -> str:
    return f"* rlc\nV1 1 0 PULSE(0 10 0 1n 1n 10 20)\nR1 1 2 {r}\nL1 2 3 10m\nC1 3 0 100u\n.end\n"


# R = 2 rings (damping 0.1) and R = 50 does not (damping 2.5).
@pytest.mark.parametrize("r", [2.0, 10.0, 50.0])
@pytest.mark.parametrize("t", [1e-3, 5e-3, 40e-3])
def test_rlc_step(tmp_path, r, t) -> None:
    assert run(pulse_rlc(r), tmp_path, analysis="tran", t_s=t, probe="v(3)") == pytest.approx(rlc(t, r), abs=5e-3)


def test_coarse_step_in_the_netlist_does_not_spoil_the_answer(tmp_path) -> None:
    cir = pulse_rlc(2.0).replace(".end", ".tran 1m 5m\n.end")
    assert rlc(5e-3, 2.0) == pytest.approx(9.0145, abs=1e-4)
    assert run(cir, tmp_path, probe="v(3)") == pytest.approx(9.0145, abs=5e-3)


def test_fast_circuit_in_a_long_window(tmp_path) -> None:
    """1 uH and 1 nF ring at 5 MHz: peak 10 (1 + exp(-pi z / sqrt(1 - z^2))) with z = 0.158."""
    cir = "* fast\nV1 1 0 PULSE(0 10 0 1p 1p 1 2)\nR1 1 2 10\nL1 2 3 1u\nC1 3 0 1n\n.end\n"
    z = 5 * math.sqrt(1e-3)
    want = 10 * (1 + math.exp(-math.pi * z / math.sqrt(1 - z * z)))
    got = run(cir, tmp_path, analysis="tran", t_s=1e-7, t_stop=2e-5, derive_metric="peak", probe="v(3)")
    assert got == pytest.approx(want, rel=1e-3)


def test_unsettled_run_has_no_final_value(tmp_path) -> None:
    cir = "* slow rc\nV1 1 0 PULSE(0 10 0 1n 1n 10 20)\nR1 1 2 1meg\nC1 2 0 1u\n.end\n"
    ask = {"analysis": "tran", "probe": "v(2)", "derive_metric": "Vc_final"}
    out = sr.run_spice_netlist(cir, tmp_path, {**ask, "t_stop": 0.02})
    assert out["ok"] is False and "still changing" in out["error"]
    assert run(cir, tmp_path, **ask, t_stop=9.0) == pytest.approx(10 * (1 - math.exp(-9)), rel=1e-3)


@pytest.mark.parametrize("t", [0.5e-3, 1e-3, 5e-3])
def test_rc_and_rl_from_rest(tmp_path, t) -> None:
    rise = 1 - math.exp(-t / 1e-3)
    rc = "* rc\nV1 1 0 DC 10\nR1 1 2 1k\nC1 2 0 1u\n.end\n"
    assert run(rc, tmp_path, analysis="tran", t_s=t) == pytest.approx(10 * rise, abs=5e-3)
    rl = "* rl\nV1 1 0 DC 10\nR1 1 2 10\nL1 2 0 10m\n.end\n"
    assert run(rl, tmp_path, analysis="tran", t_s=t, probe="i(L1)") == pytest.approx(rise, abs=5e-4)
    assert run(rl, tmp_path, analysis="tran", t_s=t, probe="v(2)") == pytest.approx(10 * (1 - rise), abs=5e-3)


def test_initial_value_in_the_netlist_is_kept(tmp_path) -> None:
    cir = "* rc\nV1 1 0 DC 10\nR1 1 2 1k\nC1 2 0 1u IC=4\n.end\n"
    want = 10 - 6 * math.exp(-1)
    assert run(cir, tmp_path, analysis="tran", t_s=1e-3) == pytest.approx(want, abs=5e-3)


def test_rlc_example_through_the_recipe(tmp_path) -> None:
    from electrical_engineer.runner.execute import execute
    from electrical_engineer.ui_server.app import _UI_EXAMPLES

    problem = next(e["problem"] for e in _UI_EXAMPLES if e["id"] == "rlc-step")
    out = execute("simulate-circuit", run_root=tmp_path, problem=problem)
    want = 10 * (1 + math.exp(-math.pi / math.sqrt(3)))  # damping 0.5
    assert want == pytest.approx(11.630, abs=1e-3)
    assert out["summary"]["unchecked"] is False
    assert out["summary"]["value"] == pytest.approx(want, abs=5e-3)


@pytest.mark.parametrize("f", [50.0, 159.15494, 2000.0])
def test_ac_of_a_drawn_circuit(tmp_path, f) -> None:
    from electrical_engineer.circuit.graph import rc_lowpass_graph
    from electrical_engineer.circuit.simulate_graph import simulate_graph

    ask = {"analysis": "ac", "f_hz": f}
    out = simulate_graph(rc_lowpass_graph(5, 1000, 1e-6), ask, run_dir=tmp_path)
    assert out["simulated"] == pytest.approx(5 / math.hypot(1, 2 * math.pi * f * 1e-3), rel=1e-6)


def test_renamed_and_retyped_parts(tmp_path) -> None:
    from electrical_engineer.circuit.graph import divider_graph
    from electrical_engineer.circuit.simulate_graph import simulate_graph

    graph = divider_graph(10, 1000, 3000)
    graph["nodes"][2]["refdes"] = "Load"
    assert simulate_graph(graph, {}, run_dir=tmp_path)["simulated"] == pytest.approx(7.5)
    # With R1 a 1 uF capacitor the circuit is a high-pass: 10 exp(-t / RC), RC = 3 ms.
    graph["nodes"][1] |= {"type": "capacitor", "value": 1e-6}
    ask = {"analysis": "tran", "t_s": 3e-3, "probe": "v(2)"}
    out = simulate_graph(graph, ask, run_dir=tmp_path)
    assert out["simulated"] == pytest.approx(10 / math.e, abs=5e-3)


def test_source_stays_on_in_a_long_run(tmp_path) -> None:
    from electrical_engineer.circuit.graph import rc_lowpass_graph
    from electrical_engineer.circuit.simulate_graph import simulate_graph

    slow = rc_lowpass_graph(5, 1e6, 1e-6)
    out = simulate_graph(slow, {"analysis": "tran", "t_s": 3.0}, run_dir=tmp_path)
    assert out["simulated"] == pytest.approx(5 * (1 - math.exp(-3)), abs=5e-3)
