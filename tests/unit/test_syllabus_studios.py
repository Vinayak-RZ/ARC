"""Syllabus studio numbers and figures."""

import pytest

from electrical_engineer.studio_kernel.syllabus import (
    bridge,
    dcdc,
    inverter,
    machine_case,
    rectifier,
    signals,
)


def test_buck_plot_is_two_periods_and_balances():
    from electrical_engineer.studio_kernel.syllabus import _dcdc_traces

    fs = 5e4
    tr = _dcdc_traces("buck", 12, 4.8, 0.4, 1e-4, fs, 10, ((12 - 4.8) * 0.4) / (1e-4 * fs), True)
    assert tr["t_us"][-1] == pytest.approx(2 / fs * 1e6)
    assert sum(tr["vl"]) / len(tr["vl"]) == pytest.approx(0, abs=0.05)
    assert sum(tr["il"]) / len(tr["il"]) == pytest.approx(4.8 / 10, rel=0.05)


def test_six_step_fundamental_matches_the_square_wave():
    row = inverter({"kind": "six-step", "vdc": 100, "ma": 0.8, "theme": "light"})
    assert row["figure_svg"].startswith("<svg")
    from electrical_engineer.visual_kit.design_tokens import LL_CANVAS

    assert LL_CANVAS.lower() in row["figure_svg"].lower()  # drawn in the light theme
    h1 = row["figures"][1]["bars"][0]["mag"]
    assert h1 == pytest.approx(4 * 100 / 3.141592653589793, rel=0.03)


def test_buck_volt_second_and_dcm():
    ccm = dcdc({"topology": "buck", "vin": 12, "duty": 0.5, "l_h": 1e-3, "c_f": 1e-4, "fs_hz": 1e4, "r_ohm": 10})
    assert ccm["vo_v"] == pytest.approx(6)
    assert ccm["volt_second"]["balanced"] is True
    assert ccm["figures"]
    dcm = dcdc({"topology": "buck", "vin": 12, "duty": 0.5, "l_h": 1e-8, "c_f": 1e-4, "fs_hz": 1e4, "r_ohm": 10})
    assert dcm["ccm"] is False


def test_rectifier_alpha_moves_vo():
    a0 = rectifier({"topology": "full1", "v_rms": 230, "alpha_deg": 0, "load": "RL"})
    a60 = rectifier({"topology": "full1", "v_rms": 230, "alpha_deg": 60, "load": "RL"})
    assert a60["vo_v"] < a0["vo_v"]
    assert a0["figures"]


def test_spwm_overmod_is_unchecked():
    out = inverter({"kind": "spwm", "ma": 1.2, "vdc": 100})
    assert out["unchecked"] is True
    assert out["cannot_do"] == "CD-SPWM-OVERMOD"


def test_agent_then_human_changes_the_figure():
    agent = dcdc({"topology": "buck", "vin": 12, "duty": 0.4, "l_h": 1e-3, "c_f": 1e-4, "fs_hz": 1e4, "r_ohm": 10})
    human = dcdc({"topology": "buck", "vin": 12, "duty": 0.2, "l_h": 1e-3, "c_f": 1e-4, "fs_hz": 1e4, "r_ohm": 10})
    assert human["vo_v"] < agent["vo_v"]
    assert agent["figures"] and human["figures"]


def test_syllabus_route_agent_then_human():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.syllabus_routes import register_syllabus_routes

    app = FastAPI()
    register_syllabus_routes(app)
    client = TestClient(app)
    agent = client.post("/api/syllabus/dcdc", json={"topology": "buck", "vin": 12, "duty": 0.5, "l_h": 1e-3, "c_f": 1e-4, "fs_hz": 1e4, "r_ohm": 10})
    human = client.post("/api/syllabus/dcdc", json={"topology": "buck", "vin": 12, "duty": 0.25, "l_h": 1e-3, "c_f": 1e-4, "fs_hz": 1e4, "r_ohm": 10})
    assert agent.status_code == 200
    assert human.json()["vo_v"] < agent.json()["vo_v"]
    assert agent.json()["figures"]
    from electrical_engineer.studio_kernel.syllabus import digital_timing, idmt

    relay = idmt({"i_fault_a": 400, "ct_primary_a": 100, "tms": 0.2})
    assert relay["t_operate_s"] > 0
    assert relay["figures"]
    timing = digital_timing({"gates": ["AND", "NOT", "AND"], "delay_ns": 2})
    assert timing["path_ns"] == 6
    assert timing["figures"][0]["series"]
    y = signals({"kind": "convolution", "x": [1, 2], "h": [1, 1]})
    assert y["y"] == [1, 3, 2]
    wx = bridge({"kind": "wheatstone", "r2": 100, "r3": 200, "r4": 100})
    assert wx["unknown"] == pytest.approx(200)
    im = machine_case({"kind": "induction", "slip": 0.04, "r2": 0.4})
    im2 = machine_case({"kind": "induction", "slip": 0.04, "r2": 0.8})
    assert im["torque_nm"] != im2["torque_nm"]
    assert im["figures"][0]["title"].startswith("Torque")


def test_six_rectifiers_and_thevenin_and_meter():
    from electrical_engineer.engines.solvers.power_electronics import rectifier_3ph
    from electrical_engineer.studio_kernel.syllabus import circuit_study, meter

    for topo in ("hw1", "semi1", "full1", "hw3", "semi3", "full3"):
        row = rectifier({"topology": topo, "v_rms": 415 if topo.endswith("3") else 230, "alpha_deg": 30, "load": "RL"})
        assert row["figures"]
        assert row["vo_v"] > 0
    overlap = rectifier({"topology": "full1", "v_rms": 230, "alpha_deg": 30, "load": "RL", "ls_h": 0.001, "io_a": 10})
    assert overlap["overlap_deg"] > 0
    semi = rectifier_3ph(415, 30, "semi", io_a=10, ls_h=0.001)
    assert semi["Vo_V"] > 0
    th = circuit_study({"kind": "thevenin", "vin": 10, "r1": 1000, "r2": 1000})
    assert th["vth_v"] == pytest.approx(5)
    assert th["figures"]
    shunt = meter({"kind": "ammeter_shunt", "rm": 100, "im_fs": 0.001, "i_range": 0.1})
    assert shunt["r_ohm"] > 0
    assert shunt["figures"]
