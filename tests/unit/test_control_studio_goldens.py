"""Golden diagram parity vs independent python-control."""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from electrical_engineer.control_studio.compose import compose_closed_loop
from electrical_engineer.control_studio.goldens import GOLDENS
from electrical_engineer.control_studio.simulate import simulate
from electrical_engineer.control_studio.validate import validate
from electrical_engineer.engines.block_diagram import compose_plant
from electrical_engineer.engines.control_runner import control_available


@pytest.mark.skipif(not control_available(), reason="python-control missing")
@pytest.mark.parametrize("name", list(GOLDENS))
def test_golden_validate_ok(name: str) -> None:
    diagram = GOLDENS[name]()
    rep = validate(diagram)
    assert rep["ok"], rep


@pytest.mark.skipif(not control_available(), reason="python-control missing")
def test_unity_first_order_step_ss() -> None:
    import control

    diagram = GOLDENS["unity_first_order"]()
    legacy = diagram["meta"]["unity_feedback"]
    ref_sys, _ = compose_plant(legacy)
    ref_ss = float(control.step_response(ref_sys)[1][-1])
    out = simulate(diagram)
    assert out["ok"]
    assert abs((out["y_ss"] or 0) - ref_ss) < 0.05 * max(1.0, abs(ref_ss))


@pytest.mark.skipif(not control_available(), reason="python-control missing")
def test_pid_dc_motor_compose() -> None:
    diagram = GOLDENS["pid_dc_motor"]()
    sys, meta = compose_closed_loop(diagram)
    assert meta.get("mode") in ("wired_unity", "unity_feedback")
    assert len(sys.den[0][0]) >= 2


@pytest.mark.skipif(not control_available(), reason="python-control missing")
def test_lead_golden_closed_loop(tmp_path: Path) -> None:
    import control

    from electrical_engineer.control_studio.analyze import analyze

    diagram = GOLDENS["lead_compensator"]()
    # python-control reference: L = 10*(0.5s+1)/(0.1s+1) * 1/(s(s+1)), PM 53.5 deg with the lead
    # and 18.0 deg for 10/(s(s+1)) alone.
    lead = control.tf([0.5, 1], [0.1, 1])
    plant = control.tf([1], [1, 1, 0])
    _, pm_lead, _, _ = control.margin(10 * lead * plant)
    _, pm_bare, _, _ = control.margin(10 * plant)
    assert 53.0 < pm_lead < 54.0 and 17.5 < pm_bare < 18.5
    an = analyze(diagram, run_dir=tmp_path)
    assert abs(an["phase_margin_deg"] - pm_lead) < 0.1
    sim = simulate(diagram, run_dir=tmp_path, t_final=20.0)
    m = sim["step_series"]["metrics"]
    assert abs(sim["y_ss"] - 1.0) < 1e-3 and 17.0 < m["overshoot_pct"] < 20.0 and m["settled"]


@pytest.mark.skipif(not control_available(), reason="python-control missing")
def test_agc_golden_simulate() -> None:
    diagram = GOLDENS["two_area_agc"]()
    out = simulate(diagram, t_final=5.0)
    assert out["ok"]
    assert out.get("y_ss") is not None


TF_BLOCKS = {
    "transfer_function",
    "lead",
    "lag",
    "lead_lag",
    "plant_first_order",
    "plant_dc_motor",
    "plant_agc_area",
    "pid",
    "integrator",
    "delay",
}


@pytest.mark.parametrize("name", list(GOLDENS))
def test_golden_has_tf_bearing_block(name: str) -> None:
    kinds = {b["type"] for b in GOLDENS[name]()["blocks"]}
    assert kinds & TF_BLOCKS, f"{name} has no block that shows a transfer function"


@pytest.mark.skipif(not control_available(), reason="python-control missing")
@pytest.mark.parametrize("name", list(GOLDENS))
def test_golden_simulates_and_analyzes(name: str, tmp_path: Path) -> None:
    from electrical_engineer.control_studio.analyze import analyze

    diagram = GOLDENS[name]()
    # The AGC diagram answers from the transfer function typed in its meta. Its area blocks have no
    # model here (changing the tie gain changes nothing), so that number is not a check of the diagram.
    unchecked = name == "two_area_agc"
    sim = simulate(diagram, run_dir=tmp_path)
    assert sim["ok"] and sim["unchecked"] is unchecked
    an = analyze(diagram, run_dir=tmp_path)
    assert an["ok"] and an["unchecked"] is unchecked
    for png in ("studio_bode.png", "studio_nyquist.png", "studio_root_locus.png"):
        assert (tmp_path / png).is_file() and (tmp_path / png.replace(".png", "_dark.png")).is_file()


@pytest.mark.skipif(not control_available(), reason="python-control missing")
def test_new_example_numbers(tmp_path: Path) -> None:
    from electrical_engineer.control_studio.analyze import analyze

    def run(name: str):
        d = GOLDENS[name]()
        return simulate(d, run_dir=tmp_path, t_final=20.0), analyze(d, run_dir=tmp_path)

    sim, _ = run("p_second_order")  # python-control: closed loop 10/(s^2+3s+12)
    m = sim["step_series"]["metrics"]
    assert abs(sim["y_ss"] - 10 / 12) < 1e-3 and 21.0 < m["overshoot_pct"] < 23.0
    sim, an = run("pi_dc_motor")
    assert abs(sim["y_ss"] - 1.0) < 1e-3 and 50.0 < an["phase_margin_deg"] < 54.0
    sim, _ = run("lag_compensator")  # DC loop gain 9*4/4 = 9 -> 9/10
    assert abs(sim["y_ss"] - 0.9) < 1e-3
    sim, _ = run("type1_integrator")
    assert abs(sim["y_ss"] - 1.0) < 1e-3
    _, an = run("delay_pade")  # Pade(0.4 s) + 2*2/(s+1): PM about 29 deg
    assert 27.0 < an["phase_margin_deg"] < 31.0


def test_presets_list_matches_goldens() -> None:
    js = Path(__file__).resolve().parents[2] / "ui" / "src" / "slots" / "control_studio" / "presets.js"
    ids = re.findall(r'\{\s*id:\s*"([a-z0-9_]+)"', js.read_text(encoding="utf-8"))
    assert sorted(ids) == sorted(GOLDENS)
    titles = re.findall(r'title:\s*"([^"]+)"', js.read_text(encoding="utf-8"))
    assert all(len(t) <= 28 for t in titles), titles
