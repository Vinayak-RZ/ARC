"""Every form matches its solver, and every example has been worked out by hand or by an independent formula."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest
import yaml

from electrical_engineer.catalog import list_workflow_ids
from electrical_engineer.engines.solvers import SPECS
from electrical_engineer.engines.solvers.forms import CHOICES, FORMS, TOPICS, all_forms, form
from electrical_engineer.engines.solvers.spec import REQUIRED
from electrical_engineer.engines.solvers.working import FORMULAS, formulas
from electrical_engineer.ui_server.solve_routes import BadInput, read_problem, work_out


def answer(solver: str, **change: object) -> dict:
    return work_out(read_problem(solver, {**FORMS[solver]["example"], **change}))


def test_forms_and_solvers_agree() -> None:
    # These take a netlist, a matrix, or a typed signal. Signals Studio is the place for the last kind.
    signals = {
        "rational_tf", "laplace_transform_at", "laplace_response_at", "sampling_alias_tones", "ct_convolution_at", "ct_transform_at", "windowed_filter_response",
        "analog_filter_response", "fourier_series_numeric", "z_system_response", "dft_bin", "lti_response_at", "dtft_at",
    }  # fmt: skip
    assert set(SPECS) - set(FORMS) == {"thevenin_dc", "two_port_convert"} | signals
    workflows = set(list_workflow_ids(None))
    for f in all_forms():
        names = {x["name"] for x in f["fields"]}
        assert names == {p.name for p in SPECS[f["id"]].params}
        assert set(f["example"]) <= names, f["id"]
        assert f["recipe"] in workflows
        for x in f["fields"]:
            assert x["label"] and all(c["id"] in CHOICES or c["id"] in {"1", "3", "P", "PI", "PID"} for c in x["choices"])
            if x["when"]:
                other = next(y for y in f["fields"] if y["name"] == x["when"]["field"])
                assert set(x["when"]["in"]) <= {c["id"] for c in other["choices"]}
            required = next(p for p in SPECS[f["id"]].params if p.name == x["name"]).default is REQUIRED
            assert x["required"] or not required


@pytest.mark.parametrize("solver", sorted(FORMS))
def test_every_example_solves_and_names_its_answer(solver: str) -> None:
    out = answer(solver)
    assert out["quantity"] != "Answer"
    assert math.isfinite(out["value"])


@pytest.mark.parametrize(
    ("solver", "expected"),
    [
        ("resonance", 1 / (2 * math.pi * math.sqrt(0.01 * 1e-6))),
        ("max_power_transfer", 10**2 / (4 * 50)),
        ("bjt_divider_bias", 100 * (12 * 10 / 57 - 0.7) / (47000 * 10000 / 57000 + 101 * 1000)),
        ("second_order_specs", 100 * math.exp(-0.5 * math.pi / math.sqrt(0.75))),
        ("idmt_relay_time", 0.1 * 0.14 / (10**0.02 - 1)),
        ("meter_range_extension", 100 * 0.001 / 0.999),
        ("bridge_balance", 1000 * 235 / 100),
        ("sampling_alias", 1000),
        ("laplace_inverse_pf", math.exp(-1) - math.exp(-2)),
        ("rectifier_1ph", 2 * 230 * math.sqrt(2) / math.pi * math.cos(math.radians(30))),
        ("rectifier_3ph", 3 * math.sqrt(2) * 400 / math.pi * math.cos(math.radians(30))),
        ("boost_ccm", 24),
        ("inverter_six_step", math.sqrt(6) / math.pi * 600),
        ("lfc_single_area", -0.1 / (1 / 0.05 + 1) * 50),
        ("line_parameters", 2e-4 * math.log((3 * 3 * 6) ** (1 / 3) / 0.007788)),
        ("transformer_oc_sc", 100 * 8000 / (8000 + 70 + 100)),
    ],
)
def test_examples_by_hand(solver: str, expected: float) -> None:
    assert answer(solver)["value"] == pytest.approx(expected, rel=2e-3)


def test_topics_are_on_the_revision_map() -> None:
    graph = Path(__file__).resolve().parents[2] / "src/electrical_engineer/learn/revision_graph.yaml"
    ids = {c["id"] for c in yaml.safe_load(graph.read_text(encoding="utf-8"))["concepts"]}
    assert set(TOPICS.values()) <= ids
    assert set(TOPICS) <= set(FORMS)


def every_choice() -> list[tuple[str, str, str]]:
    return [(f["id"], x["name"], c["id"]) for f in all_forms() for x in f["fields"] for c in x["choices"]]


# enough to make the other choices of a form solvable
MORE = {
    "opamp_config": {"r2": 1000, "r3": 10000, "vin": [0.5, 0.2]},
    "bridge_balance": {"c1": 1e-6, "c2": 1e-9, "r4": 300, "c4": 1e-7},
    "meter_range_extension": {"v_range": 10},
    "line_parameters": {"d_m": 2},
    "capacitance_geometry": {"a_m": 0.01, "b_m": 0.02, "length_m": 5},
}


@pytest.mark.parametrize(("solver", "field", "choice"), every_choice())
def test_every_choice_solves_and_shows_its_formulas(solver: str, field: str, choice: str) -> None:
    out = answer(solver, **MORE.get(solver, {}), **{field: choice})
    assert out["quantity"] != "Answer"
    problem = read_problem(solver, {**FORMS[solver]["example"], **MORE.get(solver, {}), field: choice})
    assert formulas(solver, problem)


def test_an_adder_with_two_inputs_needs_two_resistors() -> None:
    out = work_out(read_problem("opamp_config", {"config": "summing", "vin": [1, 2], "rf": 1000, "r1": 1000, "r2": 2000}))
    assert {"label": "Output voltage", "value": -2.0, "unit": "V"} in out["also"]


def test_every_solver_has_its_formulas() -> None:
    assert set(FORMULAS) == set(FORMS)
    for solver, rows in FORMULAS.items():
        choices = {x["name"]: {c["id"] for c in x["choices"]} for x in form(solver)["fields"]}
        for _label, _tex, *only in rows:
            assert not only or set(only[0][1]) <= choices[only[0][0]], solver


def test_a_distance_relay_says_nothing_about_tripping_without_a_fault() -> None:
    def trips(**more: float) -> list[str]:
        return [r["value"] for r in answer("mho_reach", **more)["also"] if r["label"] == "Trips"]

    assert trips() == []
    assert trips(zf_mag_ohm=10) == ["yes"]
    assert trips(zf_mag_ohm=60) == ["no"]


def test_nothing_is_made_up_and_messages_use_the_labels() -> None:
    with pytest.raises(BadInput, match="Fill in Inductance"):
        read_problem("resonance", {"config": "series", "r": 1, "c": 1e-6})
    with pytest.raises(BadInput, match="Fill in Plate area"):
        read_problem("capacitance_geometry", {"geometry": "parallel_plate", "d_m": 1})
    with pytest.raises(BadInput, match="needs a number"):
        read_problem("resonance", {"config": "series", "r": "abc", "l": 1, "c": 1})
    with pytest.raises(BadInput, match="Pick a kind"):
        read_problem("load_flow_json", {})
    with pytest.raises(BadInput, match="at most"):
        read_problem("kmap_minimize", {"n_vars": 40, "minterms": [1]})


def test_an_input_the_choice_does_not_use_is_left_out() -> None:
    problem = read_problem("capacitance_geometry", {"geometry": "isolated_sphere", "a_m": 0.1, "area_m2": 5})
    assert problem == {"solver": "capacitance_geometry", "geometry": "isolated_sphere", "a_m": 0.1}
    assert "d_m" not in {x["name"] for x in form("capacitance_geometry")["fields"] if x["when"] is None}


def test_routes(tmp_path) -> None:
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.app import create_app

    client = TestClient(create_app(tmp_path))
    assert len([f for f in client.get("/api/solvers").json()["forms"] if not f.get("basic")]) == 36
    body = {"solver": "resonance", "inputs": FORMS["resonance"]["example"]}
    live = client.post("/api/solve", json=body).json()
    assert (live["quantity"], live["unit"]) == ("Resonant frequency", "Hz")
    assert {"label": "Quality factor Q", "value": 10.0, "unit": ""} in live["also"]
    assert client.get("/api/runs").json()["runs"] == []
    saved = client.post("/api/solve/save", json=body).json()
    detail = client.get(f"/api/runs/{saved['run_id']}").json()
    evidence = json.loads(detail["evidentiary"]) if isinstance(detail["evidentiary"], str) else detail["evidentiary"]
    assert evidence["value"] == pytest.approx(live["value"])
    assert evidence["quantity"] == "Resonant frequency"
    assert detail["problem"]["l"] == 0.01
    steps = {s["title"]: s for s in detail["work_steps"]}
    assert {"label": "Inductance", "value": "0.01 H", "unit": ""} in steps["What was given"]["rows"]
    assert "f_0" in steps["Formulas"]["formulas"][0]["tex"]
    assert steps["Results"]["rows"][0]["label"] == "Resonant frequency"
    assert detail["title"] == "Resonant circuit"
    for bad in (None, [], "x", {"solver": ["resonance"]}, {"solver": "resonance", "inputs": []}):
        assert client.post("/api/solve", json=bad).status_code == 422
        assert client.post("/api/solve/save", json=bad).status_code == 422
