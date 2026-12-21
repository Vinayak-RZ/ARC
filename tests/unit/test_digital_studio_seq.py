"""Digital Studio sequential timing: setup/hold paths, ripple vs sync counters, FSM slack."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.digital_studio import mcp_tools
from electrical_engineer.digital_studio import seqtiming as sq
from electrical_engineer.digital_studio.goldens import GOLDEN_TEMPLATES, GOLDENS
from electrical_engineer.digital_studio.schema import StudioError, parse_diagram
from electrical_engineer.digital_studio.validate import validate
from electrical_engineer.ui_server.app import create_app

SEQ_IDS = [t["id"] for t in GOLDEN_TEMPLATES if t["view"] == "seq"]


def _path(period=10.0, skew=0.0, d_offset=None, tmin=1.0, tmax=4.0) -> dict:
    return {
        "kind": "path",
        "ff": {"tcq_ns": 1.0, "tsu_ns": 0.8, "th_ns": 0.5},
        "logic": {"tmin_ns": tmin, "tmax_ns": tmax},
        "clock": {"period_ns": period, "skew_ns": skew},
        "d_offset_ns": d_offset,
    }


def _counter(bits=3, decode=2, period=20.0) -> dict:
    return {
        "kind": "counter",
        "bits": bits,
        "ff": {"tcq_ns": 2.0, "tsu_ns": 1.0, "th_ns": 0.5},
        "gate_tpd_ns": 1.5,
        "clock": {"period_ns": period},
        "decode": decode,
    }


def _sig(r: dict, sid: str) -> list:
    return next(s for s in r["waveforms"]["signals"] if s["id"] == sid)["events"]


# ------------------------------------------------------------------ goldens


def test_six_seq_goldens_with_metadata() -> None:
    assert len(SEQ_IDS) == 6 and SEQ_IDS[0] == "setup_hold_window"
    for gid in SEQ_IDS:
        t = next(x for x in GOLDEN_TEMPLATES if x["id"] == gid)
        assert t["title"] and len(t["summary"]) > 20 and "machine_type" not in t
        d = parse_diagram(GOLDENS[gid]())
        assert d["meta"]["active_view"] == "seq" and d["seq"]["kind"] in ("path", "counter")
        assert validate(d)["ok"]


@pytest.mark.parametrize("gid", SEQ_IDS)
def test_every_seq_golden_analyzes_unchecked_false(gid: str) -> None:
    r = sq.analyze(parse_diagram(GOLDENS[gid]())["seq"])
    assert r["ok"] and r["unchecked"] is False
    assert all(c["ok"] for c in r["checks"])


def test_seq_roundtrips_through_parse_diagram() -> None:
    d = parse_diagram(GOLDENS["hold_violation_skew"]())
    assert parse_diagram(d)["seq"] == d["seq"]
    with pytest.raises(StudioError):
        parse_diagram({**GOLDENS["register_path_fmax"](), "seq": {"kind": "bogus"}})


# --------------------------------------------------------------- path slacks


def test_healthy_path_slacks_by_hand() -> None:
    r = sq.analyze_path(_path())
    # setup: T + skew - tsu - (tcq + tmax) = 10 + 0 - 0.8 - 5 = 4.2 ; hold: 1 + 1 - 0.5 - 0 = 1.5
    assert r["setup"]["slack_ns"] == pytest.approx(4.2)
    assert r["setup"]["required_ns"] == pytest.approx(9.2) and r["setup"]["arrival_ns"] == 5
    assert r["hold"]["slack_ns"] == pytest.approx(1.5)
    assert r["min_period_ns"] == pytest.approx(5.8) and r["fmax_mhz"] == 172.4
    assert r["window"] == {"open_ns": -0.8, "close_ns": 0.5}
    assert r["violations"] == [] and not r["unchecked"]
    assert "= 4.2" in r["setup"]["formula"] and "= 1.5" in r["hold"]["formula"]
    assert _sig(r, "Q2")[-1][1] in (0, 1)  # never X


def test_fast_clock_fails_setup_and_passes_when_slower() -> None:
    fast = sq.analyze_path(_path(period=4.0))
    assert fast["setup"]["slack_ns"] == pytest.approx(-1.8) and not fast["setup"]["ok"]
    assert fast["hold"]["ok"] and not fast["unchecked"]
    assert {v["kind"] for v in fast["violations"]} == {"setup"}
    assert fast["violations"][0]["by_ns"] == pytest.approx(1.8)
    assert any(v == "x" for _, v in _sig(fast, "Q2"))
    slow = sq.analyze_path(_path(period=6.0))  # 6 + 0 - 0.8 - 5 = 0.2
    assert slow["setup"]["slack_ns"] == pytest.approx(0.2) and not slow["violations"]
    assert all(v != "x" for _, v in _sig(slow, "Q2"))
    assert slow["fmax_mhz"] == fast["fmax_mhz"]  # f_max does not depend on the chosen period


def test_hold_is_independent_of_period() -> None:
    # skew 2.5 > tcq + tmin - th = 1.5: hold slack = 1 + 1 - 0.5 - 2.5 = -1.0
    for period in (10.0, 100.0):
        r = sq.analyze_path(_path(period=period, skew=2.5))
        assert r["hold"]["slack_ns"] == pytest.approx(-1.0) and not r["hold"]["ok"]
        assert r["setup"]["ok"] and r["unchecked"] is False
        assert {v["kind"] for v in r["violations"]} == {"hold"}
        assert any(v == "x" for _, v in _sig(r, "Q2"))
    g = sq.analyze(GOLDENS["hold_violation_skew"]()["seq"])
    assert not g["hold"]["ok"] and g["hold"]["fixable_by_slower_clock"] is False


def test_negative_skew_helps_hold_costs_setup() -> None:
    r = sq.analyze_path(_path(skew=-1.0))
    assert r["hold"]["slack_ns"] == pytest.approx(2.5) and r["setup"]["slack_ns"] == pytest.approx(3.2)


def test_d_offset_inside_window_makes_q2_x() -> None:
    inside = sq.analyze_path(_path(d_offset=-0.3))
    assert not inside["unchecked"] and inside["manual"]["in_window"]
    assert inside["violations"] and all(v["kind"] == "setup" for v in inside["violations"])
    assert inside["violations"][0]["by_ns"] == pytest.approx(0.5)  # tsu - 0.3
    assert any(v == "x" for _, v in _sig(inside, "Q2"))
    assert all(w["violated"] for w in inside["waveforms"]["windows"])
    hold_side = sq.analyze_path(_path(d_offset=0.2))
    assert {v["kind"] for v in hold_side["violations"]} == {"hold"}
    assert hold_side["violations"][0]["by_ns"] == pytest.approx(0.3)
    for off in (-1.0, 0.6):  # outside (-0.8, +0.5): clean capture
        clean = sq.analyze_path(_path(d_offset=off))
        assert not clean["violations"] and all(v != "x" for _, v in _sig(clean, "Q2"))
        assert not clean["unchecked"]


def test_golden_claims() -> None:
    win = sq.analyze(GOLDENS["setup_hold_window"]()["seq"])
    assert any(v == "x" for _, v in _sig(win, "Q2"))
    fast = sq.analyze(GOLDENS["setup_violation_fast_clock"]()["seq"])
    assert not fast["setup"]["ok"]
    longer = {**GOLDENS["setup_violation_fast_clock"]()["seq"]}
    longer["clock"] = {"period_ns": 8.0, "skew_ns": 0.0}
    assert sq.analyze(longer)["setup"]["ok"]
    healthy = sq.analyze(GOLDENS["register_path_fmax"]()["seq"])
    assert healthy["setup"]["slack_ns"] == pytest.approx(4.2) and healthy["fmax_mhz"] == 172.4


def test_waveform_shape_and_contamination() -> None:
    r = sq.analyze_path(_path(), cycles=2)
    d2 = _sig(r, "D2")
    # launch at 10: contaminated from 10 + 1 + 1 = 12 to 10 + 1 + 4 = 15, then the new value
    assert [12, "x"] in d2 and [15, 1] in d2
    assert _sig(r, "CLK1")[:3] == [[0, 0], [10, 1], [15, 0]]
    assert _sig(r, "CLK2")[1] == [10, 1]
    assert _sig(sq.analyze_path(_path(skew=2.5)), "CLK2")[1] == [12.5, 1]
    assert len(r["waveforms"]["windows"]) == 3
    for bad in ({"period_ns": 0}, {"period_ns": 10, "skew_ns": -10}):
        with pytest.raises(StudioError):
            sq.parse_seq({**_path(), "clock": bad})
    with pytest.raises(StudioError):
        sq.parse_seq({**_path(), "logic": {"tmin_ns": 5, "tmax_ns": 1}})


# ----------------------------------------------------------------- counters


def test_ripple_transients_3_to_4_by_hand() -> None:
    # tcq = 2: Q0 falls at +2, Q1 falls at +4, Q2 rises at +6 -> counts 3 -> 2 -> 0 -> 4
    r = sq.analyze_counter(_counter(3, decode=2))
    tr = next(t for t in r["ripple"]["transients"] if t["from"] == 3)
    assert tr["to"] == 4 and tr["passes_through"] == [2, 0] and tr["edge_ns"] == 80
    q = {s["id"]: s["events"] for s in r["ripple"]["waveforms"]["signals"]}
    assert [82, 0] in q["Q0"] and [84, 0] in q["Q1"] and [86, 1] in q["Q2"]
    # decoder for 2 (AND, 1.5 ns): count==2 from 82 to 84 -> DEC high 83.5..85.5, a glitch
    assert tr["dec_glitches"] == [{"t_start_ns": 83.5, "t_end_ns": 85.5}]
    assert r["ripple"]["glitches"] == [
        {"signal": "DEC", "t_start_ns": 83.5, "t_end_ns": 85.5, "count_seen": 2}
    ]
    # the legit pulse (1 -> 2, no intermediate) is not a glitch
    assert [t["from"] for t in r["ripple"]["transients"] if t["dec_glitches"]] == [3]
    assert r["sync"]["transients"] == [] and r["sync"]["glitches"] == []
    assert r["unchecked"] is False and r["checks"][0]["ok"]


def test_ripple_decode_4_glitches_on_5_and_7_not_on_3() -> None:
    r = sq.analyze_counter(_counter(3, decode=4))
    assert [t["from"] for t in r["ripple"]["transients"] if t["dec_glitches"]] == [5, 7]


def test_fmax_formulas() -> None:
    r = sq.analyze_counter(_counter(3))
    assert r["ripple"]["settle_ns"] == 6 and r["sync"]["settle_ns"] == 2
    assert r["ripple"]["min_period_ns"] == pytest.approx(8.5)  # 3*2 + 1.5 + 1
    assert r["ripple"]["fmax_mhz"] == 117.6
    assert r["sync"]["min_period_ns"] == pytest.approx(4.5)  # 2 + 1*1.5 + 1
    assert r["sync"]["fmax_mhz"] == 222.2
    r4 = sq.analyze_counter(_counter(4, decode=8, period=11.0))
    assert r4["ripple"]["min_period_ns"] == pytest.approx(10.5)  # 4*2 + 1.5 + 1
    assert r4["sync"]["min_period_ns"] == pytest.approx(6.0)  # 2 + 2*1.5 + 1
    assert not r4["ripple"]["fails"] and not r4["sync"]["fails"]
    assert "= 6" in r4["sync"]["formula"]


def test_fast_clock_flags_failure_but_model_checks_pass() -> None:
    r = sq.analyze_counter(_counter(3, period=6.0))  # sync ok (>=4.5), ripple not (<8.5)
    assert r["ripple"]["fails"] and r["ripple"]["reason"]
    assert not r["sync"]["fails"] and r["sync"]["reason"] is None
    assert r["unchecked"] is False
    assert sq.analyze_counter(_counter(3, period=3.0))["sync"]["fails"]


def test_counts_sequence_and_bounds() -> None:
    r = sq.analyze_counter(_counter(2, decode=1, period=40.0), cycles=5)
    tl = [c for _, _, c in r["sync"]["count_timeline"]]
    assert tl == [0, 1, 2, 3, 0, 1]
    for bad in ({"bits": 1}, {"bits": 6}, {"decode": 99}):
        with pytest.raises(StudioError):
            sq.parse_seq({**_counter(), **bad})
    with pytest.raises(StudioError):
        sq.analyze(_counter(), cycles=0)


# ----------------------------------------------------------------- FSM slack


def test_fsm_slack_sequence_detector_101_by_hand() -> None:
    d = GOLDENS["sequence_detector_101"]()  # Moore, D1 = Q0 x' + Q1 Q0' x, D0 = x, z = Q1 Q0
    r = sq.fsm_slack(d, {"f_clk_mhz": 100})
    assert r["unchecked"] is False and r["period_ns"] == 10 and r["assumptions"]
    by = {p["target"]: p for p in r["paths"]}
    assert set(by) == {"D1", "D0"}  # Moore output z is not a register-to-register path
    # D1: NOT 0.5 + AND 1.2 + OR 1.2 = 2.9 ; arrival 1 + 2.9 = 3.9 ; required 10 - 0.8 = 9.2 ; slack 5.3
    assert by["D1"]["levels"] == ["NOT", "AND", "OR"]
    assert by["D1"]["logic_ns"] == pytest.approx(2.9) and by["D1"]["arrival_ns"] == pytest.approx(3.9)
    assert by["D1"]["required_ns"] == pytest.approx(9.2) and by["D1"]["slack_ns"] == pytest.approx(5.3)
    assert by["D1"]["critical"] and by["D1"]["source"] == "x' (NOT) -> AND -> OR -> D1"
    # D0 = x: no gates, arrival tcq = 1, slack 9.2 - 1 = 8.2
    assert by["D0"]["levels"] == [] and by["D0"]["slack_ns"] == pytest.approx(8.2)
    assert r["worst"] == {"target": "D1", "slack_ns": pytest.approx(5.3)}
    assert r["min_period_ns"] == pytest.approx(4.7) and r["fmax_mhz"] == 212.8  # 1000 / 4.7
    assert r["hold"]["ok"] and r["hold"]["slack_ns"] == pytest.approx(0.6)  # D0: 1 + 0 - 0.4


def test_fsm_slack_goes_negative_when_clock_pushed() -> None:
    d = GOLDENS["sequence_detector_101"]()
    r = sq.fsm_slack(d, {"f_clk_mhz": 250})  # 4 ns: 4 - 0.8 - 3.9 = -0.7
    assert r["worst"]["slack_ns"] == pytest.approx(-0.7) and r["worst"]["target"] == "D1"
    with pytest.raises(StudioError):
        sq.fsm_slack(d, {"f_clk_mhz": 0})


def test_fsm_slack_mealy_includes_output_path_and_unchecked_without_equations() -> None:
    r = sq.fsm_slack(GOLDENS["sequence_detector_101_mealy"]())
    assert any(p["kind"] == "output" for p in r["paths"]) and not r["unchecked"]
    broken = GOLDENS["sequence_detector_101"]()
    for st in broken["fsm"]["states"]:
        st["output"] = None  # outputs undefined -> no equations
    r = sq.fsm_slack(broken)
    assert r["unchecked"] is True and r["paths"] == [] and r["worst"] is None


# ------------------------------------------------------------- routes and MCP


@pytest.fixture()
def client(tmp_path) -> TestClient:
    return TestClient(create_app(tmp_path))


def test_seq_routes(client: TestClient) -> None:
    r = client.post("/api/digital-studio/seq/analyze", json={"seq": _path(), "cycles": 3})
    assert r.status_code == 200
    body = r.json()
    assert body["schema"] == "arc.digital_seq.v1" and body["setup"]["slack_ns"] == pytest.approx(4.2)
    r = client.post("/api/digital-studio/seq/analyze", json={"seq": _counter(3)})
    assert r.json()["ripple"]["transients"] and r.json()["unchecked"] is False
    assert client.post("/api/digital-studio/seq/analyze", json={"seq": {"kind": "x"}}).status_code == 400
    assert client.post("/api/digital-studio/seq/analyze", json={}).status_code == 400

    sid = client.post(
        "/api/digital-studio/sessions", json={"golden": "sequence_detector_101"}
    ).json()["session_id"]
    r = client.post(f"/api/digital-studio/sessions/{sid}/fsm-timing", json={"f_clk_mhz": 100})
    assert r.status_code == 200 and r.json()["worst"]["slack_ns"] == pytest.approx(5.3)
    r = client.post(f"/api/digital-studio/sessions/{sid}/fsm-timing")
    assert r.status_code == 200 and r.json()["f_clk_mhz"] == 100
    r = client.post(f"/api/digital-studio/sessions/{sid}/fsm-timing", json={"f_clk_mhz": -1})
    assert r.status_code == 400

    seq_sid = client.post(
        "/api/digital-studio/sessions", json={"golden": "hold_violation_skew"}
    ).json()
    assert seq_sid["diagram"]["meta"]["active_view"] == "seq" and seq_sid["diagram"]["seq"]
    templates = client.get("/api/digital-studio/palette").json()["templates"]
    assert sum(1 for t in templates if t["view"] == "seq") == 6


def test_seq_mcp_tools(tmp_path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    names = {t["name"] for t in mcp_tools.TOOL_DEFS}
    assert {"digital_studio_seq_analyze", "digital_studio_fsm_timing"} <= names
    out = mcp_tools.handle_tool("digital_studio_seq_analyze", {"seq": _path(skew=2.5)})
    assert out["hold"]["ok"] is False and out["waits"] is False
    assert "error" in mcp_tools.handle_tool("digital_studio_seq_analyze", {})
    made = mcp_tools.handle_tool("digital_studio_create", {"golden": "sequence_detector_101"})
    sid = made["session_id"]
    out = mcp_tools.handle_tool("digital_studio_fsm_timing", {"session_id": sid, "f_clk_mhz": 250})
    assert out["worst"]["slack_ns"] == pytest.approx(-0.7)
    made = mcp_tools.handle_tool("digital_studio_create", {"golden": "ripple_vs_sync_3bit"})
    out = mcp_tools.handle_tool("digital_studio_seq_analyze", {"session_id": made["session_id"]})
    assert out["kind"] == "counter"
