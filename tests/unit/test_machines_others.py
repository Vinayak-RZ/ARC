"""The DC motor, generator and transformer pages: every number twice, and the page's own model held to the same answers."""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import pytest

from electrical_engineer.machines_studio import others
from electrical_engineer.studio_kernel import simulators

PAGE = Path(__file__).parents[2] / "ui/src/studio-engine/machines"


def _values(kind: str, **params) -> dict:
    out = simulators.run("machine", {"kind": kind, "skip_svg": True, **params})
    assert out["ok"], out
    return out["values"]


def _reference(kind: str) -> list[dict]:
    """``<kind>.test.js`` holds the page's model to this file, so the file must say what the solver says."""
    return json.loads((PAGE / f"{kind}.reference.json").read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("case", _reference("dc"), ids=lambda c: json.dumps(c["set"]))
def test_the_dc_page_is_compared_with_these_answers(case: dict) -> None:
    got = _values("dc", **{"t_load": 50, **case["set"]})
    assert {k: v["value"] for k, v in got.items()} == pytest.approx(case["want"], rel=1e-9, abs=1e-9)


def test_dc_reference_case_from_the_plan() -> None:
    at = _values("dc", v=220, ra=0.5, kt=1.2, t_load=20)
    assert at["current_a"]["value"] == pytest.approx(16.67, abs=0.005)
    assert at["speed_rpm"]["value"] == pytest.approx(1684, abs=0.5)
    assert {v["status"] for v in at.values()} == {"verified"}


def test_fifty_random_dc_motors_agree_both_ways() -> None:
    rng = random.Random(2027)
    for _ in range(50):
        v, ra, kt = rng.uniform(12, 600), rng.uniform(0.02, 5), rng.uniform(0.05, 4)
        t_load = rng.uniform(0.01, 0.99) * kt * v / ra
        bad = {k: x for k, x in _values("dc", v=v, ra=ra, kt=kt, t_load=t_load).items() if x["status"] != "verified"}
        assert not bad, (v, ra, kt, t_load, bad)


def test_dc_at_standstill_and_past_it() -> None:
    still = _values("dc", v=220, ra=0.5, kt=1.2, t_load=1.2 * 220 / 0.5)
    assert still["current_a"]["value"] == pytest.approx(440) and still["current_a"]["status"] == "verified"
    assert still["speed_rpm"]["value"] == pytest.approx(0, abs=1e-9) and still["torque_nm"]["status"] == "unchecked"
    past = _values("dc", v=220, ra=0.5, kt=1.2, t_load=600)
    assert {v["status"] for v in past.values()} == {"unchecked"}
    assert "no speed" in past["speed_rpm"]["reason"]


def test_a_wrong_dc_answer_is_not_verified(monkeypatch) -> None:
    real = others.dc_by_power
    monkeypatch.setattr(others, "dc_by_power", lambda *a: tuple(x * 1.01 for x in real(*a)))
    at = others.dc_values(220, 0.5, 1.2, 20)
    assert at["current_a"]["status"] == at["speed_rpm"]["status"] == at["heat_w"]["status"] == "unchecked"
    assert math.isclose(at["current_a"]["value"], 20 / 1.2)


# --- the synchronous generator ---------------------------------------------------------------


@pytest.mark.parametrize("case", _reference("generator"), ids=lambda c: json.dumps(c["set"]))
def test_the_generator_page_is_compared_with_these_answers(case: dict) -> None:
    got = _values("synchronous", **{"e": math.hypot(282, 61), **case["set"]})
    assert {v["status"] for v in got.values()} == {"verified"}
    assert {k: v["value"] for k, v in got.items()} == pytest.approx(case["want"], rel=1e-9, abs=1e-9)


@pytest.mark.parametrize(("pf_type", "inside", "regulation"), [("lag", 288.5, 25.4), ("lead", 197.7, -14.0)])
def test_generator_reference_cases_from_the_plan(pf_type: str, inside: float, regulation: float) -> None:
    at = _values("synchronous", v=230, i=10, pf=0.8, pf_type=pf_type, xs=8, ra=0.5)
    assert at["inside_v"]["value"] == pytest.approx(inside, abs=0.05)
    assert at["regulation_pct"]["value"] == pytest.approx(regulation, abs=0.05)
    assert {v["status"] for v in at.values()} == {"verified"}
    assert "voltage_v" not in at  # the caller typed it, so there is nothing to check


def test_fifty_random_generators_agree_both_ways() -> None:
    rng = random.Random(2027)
    for _ in range(50):
        params = {
            "v": rng.uniform(100, 7000), "i": rng.uniform(0.1, 400), "pf": rng.uniform(0, 1), "pf_type": rng.choice(["lag", "lead"]),
            "xs": rng.uniform(0.2, 20), "ra": rng.uniform(0, 2), "e": rng.uniform(100, 9000),
        }
        bad = {k: x for k, x in _values("synchronous", **params).items() if x["status"] != "verified"}
        assert not bad, (params, bad)


def test_the_voltage_found_from_inside_gives_the_same_inside_again() -> None:
    at = _values("synchronous", v=230, i=7, pf=0.6, xs=8, ra=0.5, e=250)
    again = _values("synchronous", v=at["voltage_v"]["value"], i=at["current_a"]["value"], pf=0.6, xs=8, ra=0.5)
    assert again["inside_v"]["value"] == pytest.approx(250)
    assert simulators.run("machine", {"kind": "synchronous", "e": 0})["ok"] is False


@pytest.mark.parametrize(("i", "ra"), [(28.75, 0), (28.75, 0.5), (24, 0.5), (34, 0.5)])
def test_near_resonance_nothing_is_verified_and_the_reason_is_given(i: float, ra: float) -> None:
    """A capacitor that cancels the coils: 230 V / 8 Ω = 28.75 A. On paper the voltage has no end."""
    out = simulators.run("machine", {"kind": "synchronous", "v": 230, "i": i, "pf": 0, "pf_type": "lead", "xs": 8, "ra": ra, "e": 288.5, "skip_svg": True})
    assert out["ok"] and math.isfinite(out["regulation_percent"])
    assert {v["status"] for v in out["values"].values()} == {"unchecked"}
    assert all("Resonance" in v["reason"] for v in out["values"].values())
    assert out["values"]["voltage_v"]["value"] is None and out["values"]["inside_v"]["value"] == pytest.approx(288.5)
    typed = _values("synchronous", v=230, i=i, pf=0, pf_type="lead", xs=8, ra=ra)  # the voltage outside is given: the inside is a number, still unchecked
    assert typed["inside_v"]["status"] == "unchecked" and typed["inside_v"]["value"] < others.RESONANCE * 230


def test_well_away_from_resonance_it_is_verified_again() -> None:
    for i in (20, 40):
        assert {v["status"] for v in _values("synchronous", v=230, i=i, pf=0, pf_type="lead", xs=8, ra=0.5, e=288.5).values()} == {"verified"}


def test_the_page_has_the_same_limit_for_resonance() -> None:
    assert f"export const NEAR = {others.RESONANCE};" in (PAGE / "generator.js").read_text(encoding="utf-8")


def test_a_wrong_generator_answer_is_not_verified() -> None:
    row = {"e_mag_V": 290.0, "e_re_V": 283.0, "e_im_V": 63.0, "regulation_percent": 26.0}
    at = others.synchronous_values(230, 10, 0.8, "lag", 8, 0.5, row)
    assert at["inside_v"]["status"] == at["regulation_pct"]["status"] == at["angle_deg"]["status"] == "unchecked"


# --- the transformer -------------------------------------------------------------------------


@pytest.mark.parametrize("case", _reference("transformer"), ids=lambda c: json.dumps(c["set"]))
def test_the_transformer_page_is_compared_with_these_answers(case: dict) -> None:
    got = _values("transformer", **case["set"])
    assert {k: v["status"] for k, v in got.items() if v["status"] != "verified"} == {}
    assert {k: v["value"] for k, v in got.items()} == pytest.approx(case["want"], rel=1e-9, abs=1e-9)


def test_transformer_reference_case_from_the_plan() -> None:
    at = {k: v["value"] for k, v in _values("transformer").items()}
    assert at["efficiency_pct"] == pytest.approx(93.52, abs=0.005) and at["copper_w"] == pytest.approx(354.4, abs=0.05)
    assert (at["r0_ohm"], at["req_ohm"]) == (pytest.approx(264.5), pytest.approx(18.75))
    assert at["x0_ohm"] == pytest.approx(127.7, abs=0.05) and at["xeq_ohm"] == pytest.approx(23.42, abs=0.005)


def test_fifty_random_transformers_agree_both_ways() -> None:
    rng = random.Random(2027)
    for _ in range(50):
        oc_v, oc_i, sc_v, sc_i = rng.uniform(100, 500), rng.uniform(0.2, 10), rng.uniform(10, 500), rng.uniform(1, 50)
        params = {
            "kva": rng.uniform(1, 500), "v_hv": rng.uniform(400, 33000), "oc_v": oc_v, "oc_i": oc_i, "oc_p": rng.uniform(0.05, 0.95) * oc_v * oc_i,
            "sc_v": sc_v, "sc_i": sc_i, "sc_p": rng.uniform(0.05, 0.95) * sc_v * sc_i, "load_frac": rng.uniform(0, 1.5), "pf": rng.uniform(0.1, 1),
        }
        bad = {k: x for k, x in _values("transformer", **params).items() if x["status"] != "verified"}
        assert not bad, (params, bad)


def test_impossible_test_readings_are_not_verified() -> None:
    at = _values("transformer", oc_p=500)  # 230 V and 2 A cannot be more than 460 W
    assert {v["status"] for v in at.values()} == {"unchecked"}
    assert "No transformer can give these test readings" in at["efficiency_pct"]["reason"]


def test_a_wrong_transformer_answer_is_not_verified() -> None:
    from electrical_engineer.engines.solvers.machines import transformer_oc_sc

    row = transformer_oc_sc(10, 230, 2300, 230, 2, 200, 120, 4, 300)
    at = others.transformer_values({}, {**row, "pcu_w": row["pcu_w"] * 1.01, "x_max_efficiency": 0.76})
    assert at["copper_w"]["status"] == at["p_in_w"]["status"] == at["best_load_pct"]["status"] == "unchecked"
    assert at["iron_w"]["status"] == "verified"
