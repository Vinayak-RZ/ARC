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
    timing = digital_timing({"gates": ["AND", "NOT", "AND"]})
    assert len(timing["figures"][0]["x"]) == 4
    y = signals({"kind": "convolution", "x": [1, 2], "h": [1, 1]})
    assert y["y"] == [1, 3, 2]
    wx = bridge({"kind": "wheatstone", "r2": 100, "r3": 200, "r4": 100})
    assert wx["unknown"] == pytest.approx(200)
    im = machine_case({"kind": "induction", "slip": 0.04, "r2": 0.4})
    im2 = machine_case({"kind": "induction", "slip": 0.04, "r2": 0.8})
    assert im["torque_nm"] != im2["torque_nm"]
    assert im["figures"][0]["title"].startswith("Torque")
