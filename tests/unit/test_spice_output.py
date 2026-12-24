"""What Arc reads from ngspice's output. The output here was recorded, so ngspice is not needed."""

from __future__ import annotations

import math
from pathlib import Path

import pytest

from electrical_engineer.engines import spice_runner as sr

RECORDED = Path(__file__).parents[1] / "fixtures" / "ngspice"
DIVIDER = "* divider\nV1 in 0 10\nR1 in out 1k\nR2 out 0 3k\n.end\n"


def recorded(name: str) -> str:
    return (RECORDED / f"{name}.txt").read_text(encoding="utf-8")


@pytest.fixture()
def ngspice_says(monkeypatch):
    def use(name: str) -> None:
        monkeypatch.setattr(sr, "_ngspice_executable", lambda: "ngspice")
        monkeypatch.setattr(sr, "_run_ngspice", lambda deck: (recorded(name), None))

    return use


def test_dc_value_is_the_probe_value() -> None:
    assert sr._parse_print_voltage(recorded("op"), "v(out)") == pytest.approx(7.5)


@pytest.mark.parametrize("name", ["op_missing_node", "bad_value", "ac_sweep"])
def test_other_numbers_in_the_output_are_not_an_answer(name) -> None:
    assert sr._parse_print_voltage(recorded(name), "v(99)") is None


def test_another_probe_is_not_the_requested_one() -> None:
    assert sr._parse_print_voltage("v(12) = 3.0e+00\nv(2) = 5.0e+00\n", "v(2)") == 5.0
    assert sr._parse_print_voltage("v(12) = 3.0e+00\n", "v(2)") is None


def test_ac_value_at_1_khz() -> None:
    want = 5 / math.hypot(1, 2 * math.pi)  # wRC = 2 pi
    assert sr._parse_print_voltage(recorded("ac"), "v(2)") == pytest.approx(want, rel=1e-6)


def test_transient_table_is_read_by_name_across_wrapped_tables() -> None:
    vectors = sr._parse_tran_all_vectors(recorded("tran"))
    assert {"_arc_out", "v(1)", "v(2)", "v(3)", "l1#branch", "v1#branch"} <= set(vectors)
    assert vectors["_arc_out"] == vectors["v(3)"]
    assert vectors["_arc_out"][-1][0] == pytest.approx(1e-3)
    # The current in the one loop is the same through L1 and, with its sign, through V1.
    assert vectors["l1#branch"][-1][1] == pytest.approx(-vectors["v1#branch"][-1][1])


def test_a_row_that_does_not_fit_its_header_is_skipped() -> None:
    text = "Index   time   v(a_long_name)v(2)\n0\t0.0\t1.0\t2.0\n"
    assert not sr._parse_tran_all_vectors(text)["v(a_long_name)v(2)"]


def test_missing_probe_is_an_error(ngspice_says, tmp_path) -> None:
    ngspice_says("op_missing_node")
    out = sr.run_spice_netlist(DIVIDER, tmp_path, {"probe": "v(99)"})
    assert out["ok"] is False and out["unchecked"] is True
    assert "v(99)" in out["error"] and "value" not in out


def test_floating_node_is_an_error(ngspice_says, tmp_path) -> None:
    """ngspice prints 5 V for a node held only by two capacitors. It has no DC voltage of its own."""
    ngspice_says("op_floating_node")
    out = sr.run_spice_netlist(DIVIDER, tmp_path, {"probe": "v(2)"})
    assert out["ok"] is False and "Node 2" in out["error"]


def test_netlist_ngspice_rejects_is_an_error(ngspice_says, tmp_path) -> None:
    ngspice_says("bad_value")
    out = sr.run_spice_netlist(DIVIDER, tmp_path, {"probe": "v(2)"})
    assert out["ok"] is False and "r1 1 2 abc" in out["error"]


def test_sweep_needs_a_frequency_to_read(ngspice_says, tmp_path) -> None:
    ngspice_says("ac_sweep")
    cir = "* rc\nV1 1 0 AC 5\nR1 1 2 1k\nC1 2 0 1u\n.ac lin 3 100 300\n.end\n"
    out = sr.run_spice_netlist(cir, tmp_path, {"probe": "v(2)"})
    assert out["ok"] is False and "f_hz" in out["error"]


def test_run_that_stops_early_is_an_error() -> None:
    found = sr._measure_tran(recorded("tran"), "peak", None, 5e-3)
    assert isinstance(found, str) and "before the 0.005 s" in found


@pytest.mark.parametrize(
    ("cir", "problem", "says"),
    [
        ("", {}, "no parts"),
        ("* empty\n.end\n", {"probe": "v(1)"}, "no parts"),
        ("* no ground\nV1 1 2 10\nR1 1 2 1k\n.end\n", {}, "no ground"),
        ("* rc\nV1 1 0 5\nR1 1 2 1k\nC1 2 0 1u\n.end\n", {"analysis": "ac", "f_hz": 100}, "AC size"),
        ("* rc\nV1 1 0 AC 5\nR1 1 2 1k\nC1 2 0 1u\n.end\n", {"analysis": "ac"}, "frequency"),
        ("* rc\nV1 1 0 5\nR1 1 2 1k\nC1 2 0 1u\n.end\n", {"analysis": "tran"}, "needs a time"),
    ],
)
def test_netlists_with_no_answer_are_refused_before_running(tmp_path, cir, problem, says) -> None:
    out = sr.run_spice_netlist(cir, tmp_path, problem)
    assert out["ok"] is False and out["unchecked"] is True
    assert says in out["error"]


@pytest.mark.parametrize(
    ("cir", "probe"),
    [
        (DIVIDER, "v(out)"),
        ("V1 a 0 10\nR1 a b 1k\nR2 b 0 3k\n", "v(b)"),
        ("V1 1 0 10\nR1 1 2 1k\nR2 2 3 1k\nR3 3 out 1k\nR4 out 0 1k\n", "v(out)"),
        ("V1 7 0 10\nR1 7 0 1k\n", "v(7)"),
    ],
)
def test_probe_is_chosen_only_when_there_is_one_candidate(cir, probe) -> None:
    assert sr._probe_node({}, cir) == probe


def test_several_candidates_are_named_instead_of_guessed(tmp_path) -> None:
    out = sr.run_spice_netlist("V1 1 0 10\nR1 1 2 1k\nR2 2 3 1k\nR3 3 0 1k\n", tmp_path, {})
    assert out["ok"] is False
    assert "Say which node" in out["error"] and "1, 2, 3" in out["error"]


RLC = "* rlc\nV1 1 0 DC 10\nR1 1 2 2\nL1 2 3 10m\nC1 3 0 100u\n"


def plan(cir: str, **ask) -> dict:
    return sr._tran_plan(cir, **{"t_s": None, "t_stop": None, "derive_metric": None, **ask})


def test_time_step_follows_the_circuit_and_the_time() -> None:
    assert plan(RLC, t_s=5e-3)["step"] == pytest.approx(5e-6)
    # sqrt(LC) = 1 ms, so a long run still gets twenty steps to the radian.
    assert plan(RLC, t_s=0.5)["step"] == pytest.approx(5e-5)
    # The netlist's own step is kept when it is finer.
    assert plan(RLC + ".tran 1u 5m\n")["step"] == pytest.approx(1e-6)
    assert plan("V1 1 0 SIN(0 1 10k)\nR1 1 0 1k\n", t_s=0.01)["step"] == pytest.approx(2.5e-6)


def test_answer_that_moves_with_the_step_is_refused(monkeypatch, tmp_path) -> None:
    peaks = iter(range(1, 100))

    def table(deck):
        v = next(peaks)
        return f"Index time _arc_out\n0\t0.0\t0.0\n1\t1.0e-3\t{v}\n2\t5.0e-3\t{v}\n", None

    monkeypatch.setattr(sr, "_ngspice_executable", lambda: "ngspice")
    monkeypatch.setattr(sr, "_run_ngspice", table)
    out = sr.run_spice_netlist(RLC, tmp_path, {"analysis": "tran", "t_s": 5e-3, "probe": "v(3)"})
    assert out["ok"] is False and "time step" in out["error"]


def test_spice_number_suffixes() -> None:
    got = [sr._spice_number(t) for t in ("10m", "1Meg", "4.7k", "100uF", "1e-3", "{x}", "abc")]
    assert got == [pytest.approx(0.01), 1e6, 4700, pytest.approx(1e-4), 1e-3, None, None]


def test_final_value_only_when_the_curve_has_settled() -> None:
    rise = [(t / 100, 1 - math.exp(-t / 100)) for t in range(1001)]
    assert sr._settled_value(rise) == pytest.approx(1, abs=1e-3)
    assert sr._settled_value(rise[:300]) is None


def test_plain_dc_sources_switch_on_at_zero_but_waveforms_are_left_alone() -> None:
    assert plan(RLC, t_s=5e-3)["uic"] is True
    pulse = RLC.replace("DC 10", "PULSE(0 10 1m 1n 1n 1 2)")
    assert plan(pulse, t_s=5e-3)["uic"] is False
    assert plan(pulse + ".tran 1u 5m uic\n")["uic"] is True
