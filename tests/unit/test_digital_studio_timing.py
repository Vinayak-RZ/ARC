"""Digital Studio gate-level timing, glitches and hazards."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.digital_studio import timing
from electrical_engineer.digital_studio.goldens import GOLDENS
from electrical_engineer.digital_studio.schema import StudioError, parse_diagram
from electrical_engineer.ui_server.app import create_app

STIM = {"initial": {"A": 1, "B": 1, "C": 1}, "toggle": "B", "at_ns": 10, "t_end_ns": 40}


def _gate(gid, gtype, inputs, tpd):
    return {"id": gid, "type": gtype, "inputs": inputs, "tpd_ns": tpd}


def _tree() -> dict:
    """F = (A and B) or C ; AND 2 ns, OR 3 ns."""
    return {
        "inputs": [{"id": "A"}, {"id": "B"}, {"id": "C"}],
        "gates": [_gate("g1", "AND", ["A", "B"], 2.0), _gate("g2", "OR", ["g1", "C"], 3.0)],
        "outputs": [{"id": "F", "from": "g2"}],
    }


def _xor_nand() -> dict:
    return {
        "inputs": [{"id": "A"}, {"id": "B"}],
        "gates": [
            _gate("g1", "NAND", ["A", "B"], 2.0),
            _gate("g2", "NAND", ["A", "g1"], 2.0),
            _gate("g3", "NAND", ["B", "g1"], 2.0),
            _gate("g4", "NAND", ["g2", "g3"], 2.0),
        ],
        "outputs": [{"id": "Y", "from": "g4"}],
    }


def test_critical_path_arrival_and_fmax() -> None:
    st = timing.static_timing(timing.parse_logic(_tree()))
    assert st["arrival_ns"]["g1"] == 2
    assert st["arrival_ns"]["g2"] == 5
    assert st["critical_path"] == {"nodes": ["A", "g1", "g2", "F"], "delay_ns": 5, "output": "F"}
    assert st["depth"] == 2
    assert st["fmax_mhz"] == 200.0


def test_loop_rejected_with_names() -> None:
    bad = {
        "inputs": [{"id": "A"}],
        "gates": [_gate("g1", "AND", ["A", "g2"], 2.0), _gate("g2", "OR", ["g1", "A"], 2.0)],
        "outputs": [{"id": "F", "from": "g2"}],
    }
    with pytest.raises(StudioError, match="combinational loop.*g1.*g2"):
        timing.parse_logic(bad)


def test_validation_limits() -> None:
    with pytest.raises(StudioError):
        timing.parse_logic({**_tree(), "gates": [_gate("g1", "NOT", ["A", "B"], 2.0)]})
    with pytest.raises(StudioError):
        timing.parse_logic({**_tree(), "gates": [_gate("g1", "AND", ["A", "B"], 0)]})
    with pytest.raises(StudioError):
        timing.parse_logic({**_tree(), "outputs": [{"id": "A", "from": "g2"}]})


def test_transport_delay_glitch_window_hazard_static1() -> None:
    logic = GOLDENS["hazard_static1"]()["logic"]
    r = timing.analyze(logic, STIM)
    assert r["glitches"] == [{"signal": "F", "kind": "static-1", "t_start_ns": 14, "t_end_ns": 16}]
    f = next(s for s in r["waveforms"]["signals"] if s["id"] == "F")
    assert f["events"] == [[0, 1], [14, 0], [16, 1]]
    n1 = next(s for s in r["waveforms"]["signals"] if s["id"] == "n1")
    assert n1["events"] == [[0, 0], [12, 1]]


def test_hazard_scan_finds_fix_term_and_fix_removes_it() -> None:
    logic = GOLDENS["hazard_static1"]()["logic"]
    r = timing.analyze(logic)
    haz = [h for h in r["hazards"] if h["kind"] == "static-1"]
    assert len(haz) == 1
    h = haz[0]
    assert (h["output"], h["changing"], h["fixed"], h["minterms"]) == ("F", "B", {"A": 1, "C": 1}, [5, 7])
    assert h["fix_term"] == "AC" and h["fixable"] is True

    new_logic, added = timing.fix_hazard(logic, h)
    assert added == "g4"
    again = timing.analyze(new_logic, STIM)
    assert not [x for x in again["hazards"] if x["kind"] == "static-1" and x["output"] == "F"]
    assert again["glitches"] == []
    assert again["truth"]["outputs"] == r["truth"]["outputs"]  # same function


def test_fix_hazard_rejects_unfixable() -> None:
    with pytest.raises(StudioError):
        timing.fix_hazard(_tree(), {"output": "F", "kind": "dynamic", "changing": "A", "fixed": {}})


def test_from_sop_round_trip_matches_minterms() -> None:
    logic = timing.from_sop(["A", "B", "C"], {"F": "AB' + BC", "G": "A'C + B"}, 2)
    truth = timing.truth_table(logic)
    assert truth["outputs"]["F"] == [3, 4, 5, 7]
    assert truth["outputs"]["G"] == [1, 2, 3, 6, 7]
    assert logic["gates"][0]["id"] == "n1"


def test_from_sop_wide_terms_and_errors() -> None:
    logic = timing.from_sop(["A", "B", "C", "D", "E"], {"F": "ABCDE + A'B'"}, 1.5)
    assert timing.truth_table(logic)["outputs"]["F"] == sorted([31, 0, 1, 2, 3, 4, 5, 6, 7])
    with pytest.raises(StudioError):
        timing.from_sop(["A", "B"], {"F": "AZ"})


def test_steady_state_check_passes_on_goldens() -> None:
    for name in ("hazard_static1", "full_adder_carry", "ripple_carry_2bit"):
        r = timing.analyze(GOLDENS[name]()["logic"])
        check = next(c for c in r["checks"] if c["id"] == "steady_state_matches_truth")
        assert check["ok"] and r["unchecked"] is False, name


def test_golden_critical_paths() -> None:
    ripple = timing.analyze(GOLDENS["ripple_carry_2bit"]()["logic"])
    assert ripple["static"]["critical_path"]["nodes"][-3:] == ["t1", "c2", "Cout"]
    assert ripple["static"]["critical_path"]["delay_ns"] == 11
    adder = timing.analyze(GOLDENS["full_adder_carry"]()["logic"])
    assert adder["static"]["per_output"][1]["delay_ns"] == 6  # Sum: two 3 ns XORs
    assert adder["hazards"] == []


def test_xor_netlists_do_not_crash() -> None:
    single = timing.analyze(
        {"inputs": [{"id": "A"}, {"id": "B"}], "gates": [_gate("x", "XOR", ["A", "B"], 2)],
         "outputs": [{"id": "Y", "from": "x"}]}
    )
    assert single["hazards"] == []
    nand = timing.analyze(_xor_nand())
    assert nand["truth"]["outputs"]["Y"] == [1, 2]
    assert all(h["kind"] in ("static-0", "static-1", "dynamic") and not h["fixable"] for h in nand["hazards"])
    assert nand["unchecked"] is False


def test_parse_diagram_keeps_logic_and_old_sessions_unchanged() -> None:
    d = GOLDENS["hazard_static1"]()
    parsed = parse_diagram(d)
    assert parsed["logic"]["gates"][0]["id"] == "n1"
    assert parsed["meta"]["active_view"] == "logic"
    old = parse_diagram({k: v for k, v in GOLDENS["kmap_three_var"]().items() if k != "logic"})
    assert "logic" not in old


def test_evaluate_combinational_really_compares() -> None:
    from electrical_engineer.digital_studio.simulate import evaluate_combinational

    d = GOLDENS["kmap_three_var"]()
    assert evaluate_combinational(d)["mismatches"] == []
    bad = evaluate_combinational(d, sop="A")
    assert bad["mismatches"] and bad["mismatches"][0]["index"] == 1


@pytest.fixture()
def client() -> TestClient:
    return TestClient(create_app())


def test_routes(client: TestClient) -> None:
    logic = GOLDENS["hazard_static1"]()["logic"]
    r = client.post("/api/digital-studio/timing/analyze", json={"logic": logic, "stimulus": STIM})
    assert r.status_code == 200
    body = r.json()
    assert body["schema"] == "arc.digital_timing.v1" and body["glitches"][0]["t_start_ns"] == 14
    haz = next(h for h in body["hazards"] if h["fixable"])

    r = client.post("/api/digital-studio/timing/fix-hazard", json={"logic": logic, "hazard": haz})
    assert r.status_code == 200 and r.json()["added_gate"] == "g4"
    fixed = r.json()["logic"]
    r = client.post("/api/digital-studio/timing/analyze", json={"logic": fixed})
    assert not [h for h in r.json()["hazards"] if h["kind"] == "static-1"]

    r = client.post("/api/digital-studio/timing/fix-hazard", json={"logic": logic, "hazard": {"kind": "dynamic"}})
    assert r.status_code == 400 and "error" in r.json()

    r = client.post(
        "/api/digital-studio/timing/from-sop",
        json={"vars": ["A", "B", "C"], "outputs": {"F": "AB' + BC"}, "tpd_ns": 2},
    )
    assert r.status_code == 200 and r.json()["logic"]["outputs"][0]["id"] == "F"

    loop = {
        "inputs": [{"id": "A"}],
        "gates": [_gate("g1", "AND", ["A", "g2"], 2), _gate("g2", "OR", ["g1", "A"], 2)],
        "outputs": [{"id": "F", "from": "g2"}],
    }
    r = client.post("/api/digital-studio/timing/analyze", json={"logic": loop})
    assert r.status_code == 400 and "loop" in r.json()["error"]


def test_mcp_timing_tools(tmp_path, monkeypatch) -> None:
    from electrical_engineer.digital_studio.mcp_tools import handle_tool

    monkeypatch.setattr("electrical_engineer.digital_studio.session.project_root", lambda: tmp_path)
    monkeypatch.setattr("electrical_engineer.runner.runs.project_root", lambda: tmp_path)
    sid = handle_tool("digital_studio_create", {"golden": "hazard_static1"})["session_id"]
    a = handle_tool("digital_studio_timing_analyze", {"session_id": sid})
    assert a["static"]["critical_path"]["delay_ns"] == 6 and a["hazards"]
    fx = handle_tool("digital_studio_fix_hazard", {"session_id": sid})
    assert fx["ok"] and fx["added_gate"] == "g4"
    again = handle_tool("digital_studio_timing_analyze", {"session_id": sid})
    assert not [h for h in again["hazards"] if h["kind"] == "static-1"]
    assert handle_tool("digital_studio_timing_analyze", {})["error"]
