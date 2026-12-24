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
