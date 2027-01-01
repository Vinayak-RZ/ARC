"""Machines Studio, induction motor: the reference case, the "verified" rule, sessions and routes."""

from __future__ import annotations

import json
import math
import random
import threading
from pathlib import Path

import pytest

from electrical_engineer.machines_studio import compute, mcp_tools, state
from electrical_engineer.studio_kernel import registry


def _diagram(example: str = "460v_60hz", **values) -> dict:
    return state.apply_values(state.example_diagram(example), values)


def _results(out: dict) -> list[dict]:
    r = out
    return [*r["point"]["values"].values(), *r["peak"].values(), *r["starting"].values()]


def test_reference_case() -> None:
    r = compute.answer(_diagram(slip=0.022))
    at, peak = r["point"]["values"], r["peak"]
    assert at["torque_nm"]["value"] == pytest.approx(62.8, abs=0.05)
    assert at["current_a"]["value"] == pytest.approx(18.89, abs=0.005)
    assert peak["torque_nm"]["value"] == pytest.approx(230.8, abs=0.2)
    assert peak["slip"]["value"] == pytest.approx(0.2014, abs=0.00005)
    assert all(v["status"] == "verified" for v in _results(r))
    assert r["curve"]["status"] == "verified"
    assert r["load"]["status"] == "verified" and not r["load"]["stalls"]


def test_the_page_is_compared_with_these_answers() -> None:
    """``motor.test.js`` holds the page's own model to this file, so the file must say what the solver says."""
    page = Path(__file__).parents[2] / "ui/src/studio-engine/machines/reference.json"
    ref = json.loads(page.read_text(encoding="utf-8"))
    assert ref["examples"] == {k: {"motor": e["motor"], "load_nm": e["load_nm"]} for k, e in state.EXAMPLES.items()}
    assert ref["limits"] == {k: list(v[2:]) for k, v in state.MOTOR_FIELDS.items()}
    for case in ref["cases"]:
        r, want = compute.answer(_diagram(case["example"], **case["set"]), curve=False), case["want"]
        at = {k: v["value"] for k, v in r["point"]["values"].items()}
        got = {
            **{k: at[k] for k in ("slip", "speed_rpm", "torque_nm", "current_a", "efficiency_pct")},
            "peak_nm": r["peak"]["torque_nm"]["value"], "peak_slip": r["peak"]["slip"]["value"],
            "start_nm": r["starting"]["torque_nm"]["value"],
            "rest": r["point"]["source"], "stalls": r["load"]["stalls"], "starts": r["load"]["starts_from_rest"],
        }
        assert got == pytest.approx(want, rel=1e-6), case


@pytest.mark.parametrize("values", [{"load_nm": 0}, {"speed_rpm": 1500}, {"slip": 0}])
def test_no_power_in_is_an_answer(values: dict) -> None:
    r = compute.answer(_diagram("400v_50hz", r1_ohm=0, **values))
    eff = r["point"]["values"]["efficiency_pct"]
    assert eff["value"] is None and eff["status"] == "unchecked" and "No power goes in" in eff["reason"]


def test_fifty_random_motors_agree_both_ways() -> None:
    rng = random.Random(2027)
    for n in range(50):
        motor = {
            "v_line_v": rng.uniform(100, 11000), "f_hz": rng.uniform(10, 100), "f_rated_hz": rng.choice([50, 60]),
            "poles": rng.choice([2, 4, 6, 8]), "r1_ohm": rng.uniform(0, 3), "x1_ohm": rng.uniform(0.1, 5),
            "r2_ohm": rng.uniform(0.05, 5), "x2_ohm": rng.uniform(0.1, 5), "xm_ohm": rng.uniform(10, 150),
        }
        d = _diagram(**motor, v_follows_f=n % 2 == 0, slip=rng.uniform(0.002, 1.9), load_nm=0.1)
        r = compute.answer(d, curve=n % 10 == 0)
        bad = [v for v in _results(r) if v["status"] != "verified" and v["value"] is not None]
        assert not bad and r["load"]["status"] == "verified", (n, motor, bad, r["load"])


def test_standstill_and_a_tiny_slip_do_not_trip_the_checks() -> None:
    big = compute.answer(_diagram(v_line_v=11000, r1_ohm=0.013, slip=1.0), curve=False)
    assert all(v["status"] == "verified" for v in _results(big))
    tiny = compute.answer(_diagram(slip=1e-300), curve=False)["point"]["values"]
    assert tiny["torque_nm"]["status"] in ("verified", "unchecked")


def test_rotor_resistance_moves_the_peak_slip_not_its_height() -> None:
    low, high = (compute.answer(_diagram(r2_ohm=r), curve=False)["peak"] for r in (0.332, 0.664))
    assert high["slip"]["value"] == pytest.approx(2 * low["slip"]["value"], rel=1e-6)
    assert high["torque_nm"]["value"] == pytest.approx(low["torque_nm"]["value"], rel=1e-9)


def test_load_above_the_peak_stalls() -> None:
    r = compute.answer(_diagram(load_nm=300), curve=False)
    assert r["load"]["stalls"] and r["load"]["speed_rpm"] is None and "stalls" in r["load"]["message"]
    assert r["load"]["status"] == "verified"
    assert (r["point"]["source"], r["point"]["mode"]) == ("standstill", "standstill")


def test_load_between_starting_and_peak_torque_runs_but_cannot_start() -> None:
    r = compute.answer(_diagram(load_nm=200), curve=False)["load"]
    assert not r["stalls"] and not r["starts_from_rest"] and "cannot start" in r["message"]


def test_peak_beyond_standstill_holds_only_the_starting_torque() -> None:
    d = _diagram(r2_ohm=5)
    r = compute.answer(d, curve=False)
    start = r["starting"]["torque_nm"]["value"]
    assert r["peak"]["slip"]["value"] > 1
    d["load_nm"] = start * 1.01
    assert compute.answer(d, curve=False)["load"]["stalls"]


@pytest.mark.parametrize(
    ("slip", "mode", "torque_status", "current_status"),
    [
        (0.0, "no_load", "unchecked", "unchecked"),
        (-0.05, "generating", "unchecked", "verified"),
        (1.5, "braking", "verified", "verified"),
    ],
)
def test_slips_outside_motoring(slip: float, mode: str, torque_status: str, current_status: str) -> None:
    r = compute.answer(_diagram(slip=slip), curve=False)["point"]
    assert r["mode"] == mode
    assert r["values"]["torque_nm"]["status"] == torque_status
    assert r["values"]["current_a"]["status"] == current_status
    assert r["values"]["p_out_w"]["status"] == ("verified" if slip > 0 else "unchecked")
    if slip > 1:
        assert r["values"]["efficiency_pct"]["value"] is None


def test_no_load_settles_at_synchronous_speed_unchecked() -> None:
    r = compute.answer(_diagram(load_nm=0), curve=False)["load"]
    assert r["speed_rpm"]["value"] == 1800 and r["speed_rpm"]["status"] == "unchecked"


def test_voltage_follows_frequency_up_to_rated() -> None:
    half = compute.answer(_diagram(f_hz=30, v_follows_f=True), curve=False)["applied"]
    assert half["v_line_v"] == 230 and half["x1_ohm"] == pytest.approx(0.553)
    assert compute.answer(_diagram(f_hz=90, v_follows_f=True), curve=False)["applied"]["v_line_v"] == 460


def test_chosen_speed_gives_the_slip() -> None:
    r = compute.answer(_diagram(speed_rpm=1760.4), curve=False)["point"]
    assert r["source"] == "chosen_speed" and r["values"]["slip"]["value"] == pytest.approx(0.022)


@pytest.mark.parametrize("scale", [1.01, -1.0])
def test_a_broken_main_method_is_not_verified(monkeypatch, scale: float) -> None:
    real = compute.solve_loop
    monkeypatch.setattr(compute, "solve_loop", lambda c, s: {k: v * scale for k, v in real(c, s).items()})
    r = compute.answer(_diagram(slip=0.022))
    assert {v["status"] for k, v in r["point"]["values"].items() if k not in ("slip", "speed_rpm")} == {"unchecked"}
    assert r["peak"]["torque_nm"]["status"] == r["starting"]["torque_nm"]["status"] == "unchecked"
    assert r["curve"]["status"] == r["load"]["status"] == "unchecked"


def test_one_wrong_loss_spoils_the_power_balance(monkeypatch) -> None:
    real = compute.solve_loop
    monkeypatch.setattr(compute, "solve_loop", lambda c, s: {**real(c, s), "rotor_copper_w": 0.0})
    at = compute.answer(_diagram(slip=0.022), curve=False)["point"]["values"]
    assert at["p_out_w"]["status"] == at["efficiency_pct"]["status"] == at["rotor_copper_w"]["status"] == "unchecked"


# --- sessions, tools, routes -----------------------------------------------------------------


def test_undo_and_redo(tmp_path) -> None:
    assert state.load_state(root=tmp_path)["motor"]["v_line_v"] == 400
    assert not list(tmp_path.iterdir())  # reading writes nothing
    state.load_example("460v_60hz", author="agent", root=tmp_path)
    after = state.set_values({"load_nm": 80}, author="human", root=tmp_path)
    assert after["can_undo"] and after["load_nm"] == 80
    assert state.undo(author="human", root=tmp_path)["load_nm"] == 60
    assert state.undo(author="human", root=tmp_path)["motor"]["v_line_v"] == 400
    with pytest.raises(state.MachinesStudioError, match="nothing to undo"):
        state.undo(author="human", root=tmp_path)
    assert state.redo(author="human", root=tmp_path)["motor"]["v_line_v"] == 460


def test_choosing_a_speed_forgets_the_slip(tmp_path) -> None:
    state.set_values({"slip": 0.1}, author="human", root=tmp_path)
    out = state.set_values({"speed_rpm": 1400}, author="human", root=tmp_path)
    assert out["slip"] is None and out["speed_rpm"] == 1400
    assert state.set_values({"follow_load": True}, author="human", root=tmp_path)["speed_rpm"] is None


def test_a_damaged_file_is_set_aside(tmp_path) -> None:
    state.set_values({"load_nm": 80}, author="human", root=tmp_path)
    path = state.STORE.path("ms-default", tmp_path)
    path.write_text("{nonsense", encoding="utf-8")
    assert state.load_state(root=tmp_path)["load_nm"] == 50
    assert state.set_values({"load_nm": 70}, author="human", root=tmp_path)["load_nm"] == 70
    assert list(path.parent.glob("*.damaged-*"))


@pytest.mark.parametrize(
    ("values", "message"),
    [
        ({"r2_ohm": 0}, "rotor resistance R2 to a number between"),
        ({"poles": 3}, "even number"),
        ({"v_line_v": "400"}, "line voltage"),
        ({"f_hz": math.nan}, "supply frequency"),
        ({"load_nm": -1}, "speed above synchronous"),
        ({"slip": 5}, "slip to a number between -1 and 2"),
        ({"slip": 0.1, "speed_rpm": 100}, "not both"),
        ({"v_follows_f": 1}, "true or false"),
        ({"r3": 1}, "no setting called"),
        ({}, "at least one"),
    ],
)
def test_bad_input_says_what_to_change(values: dict, message: str, tmp_path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    out = registry.call_tool("machines_studio_set", values)
    assert out["ok"] is False and message in out["error"]
    assert not list(tmp_path.rglob("ms-*.json"))


def test_agent_tools(tmp_path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    assert registry.call_tool("machines_studio_load_example", {"example": "460v_60hz"})["motor"]["xm_ohm"] == 26.3
    trial = registry.call_tool("machines_studio_compute", {"slip": 0.022})
    assert trial["results"]["point"]["values"]["torque_nm"]["status"] == "verified" and "curve" not in trial["results"]
    assert registry.call_tool("machines_studio_get_state", {})["slip"] is None
    assert registry.call_tool("machines_studio_reset", {})["motor"]["v_line_v"] == 400
    assert registry.call_tool("machines_studio_undo", {})["motor"]["v_line_v"] == 460
    assert registry.call_tool("machines_studio_redo", {})["motor"]["v_line_v"] == 400
    assert "no example" in registry.call_tool("machines_studio_load_example", {"example": "x"})["error"]
    assert {t["name"] for t in mcp_tools.TOOL_DEFS} <= {t["name"] for t in registry.studio_tools()}


def test_routes(tmp_path) -> None:
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.machines_studio_routes import register_machines_studio_routes

    app = FastAPI()
    register_machines_studio_routes(app, root=tmp_path)
    client = TestClient(app)
    base = "/api/machines-studio"
    first = client.get(f"{base}/state").json()
    assert first["revision"] == 1 and "curve" not in first["results"]
    assert client.get(f"{base}/state?curve=true").json()["results"]["curve"]["points"]
    assert client.get(f"{base}/state?since=1").json() == {"revision": 1, "unchanged": True}
    assert client.get(f"{base}/state?since=9").json()["load_nm"] == 50  # the file was removed: the page hears of it
    assert client.post(f"{base}/undo").status_code == 409
    assert client.put(f"{base}/state", json={"load_nm": 80}).json()["load_nm"] == 80
    state.set_values({"xm_ohm": 41}, author="agent", root=tmp_path)
    assert client.put(f"{base}/state", json={"r1_ohm": 0}).json()["author_before"] == "agent"
    assert client.put(f"{base}/state", json={"load_nm": 0}).json()["author_before"] == "human"
    assert client.get(f"{base}/state").status_code == 200  # no stator resistance, no load: no power in
    for _ in range(3):
        client.post(f"{base}/undo")
    assert client.put(f"{base}/state", json={"poles": 5}).status_code == 400
    assert client.put(f"{base}/state", content=b"[1]").status_code == 400
    assert client.post(f"{base}/compute", json={"load_nm": 999}).json()["results"]["load"]["stalls"]
    assert client.post(f"{base}/undo").json()["load_nm"] == 50
    assert client.post(f"{base}/redo").json()["load_nm"] == 80
    assert client.post(f"{base}/example", json={"example": "460v_60hz"}).json()["motor"]["v_line_v"] == 460
    assert client.post(f"{base}/reset").json()["motor"]["v_line_v"] == 400
    assert client.get(f"{base}/examples").json()["fields"]["load_nm"]["unit"] == "N·m"
    assert client.get(f"{base}/state?session=a/b").status_code == 400


def test_an_edit_made_while_another_is_saved_is_kept(tmp_path, monkeypatch) -> None:
    agent = threading.Thread(target=lambda: state.set_values({"xm_ohm": 55}, author="agent", root=tmp_path))
    apply = state.apply_values

    def meanwhile(diagram, values):
        if agent.ident is None:  # the student's edit has been read but not saved yet
            agent.start()
            agent.join(0.5)
        return apply(diagram, values)

    monkeypatch.setattr(state, "apply_values", meanwhile)
    state.set_values({"r1_ohm": 2}, author="human", root=tmp_path)
    agent.join(20)
    motor = state.load_state(root=tmp_path)["motor"]
    assert (motor["r1_ohm"], motor["xm_ohm"]) == (2, 55)
