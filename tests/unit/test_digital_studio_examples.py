"""Digital Studio examples: every golden is valid and behaves as its spec says.

Expected behaviour is written here from each machine's specification (reference
functions), not copied from simulator output.
"""

from __future__ import annotations

import itertools
from collections.abc import Callable

import pytest

from electrical_engineer.digital_studio import timing
from electrical_engineer.digital_studio.goldens import GOLDEN_TEMPLATES, GOLDENS
from electrical_engineer.digital_studio.schema import parse_diagram
from electrical_engineer.digital_studio.simulate import simulate_sequence
from electrical_engineer.digital_studio.validate import validate

FSM_IDS = [t["id"] for t in GOLDEN_TEMPLATES if t["view"] == "fsm"]
LOGIC_IDS = [t["id"] for t in GOLDEN_TEMPLATES if t["view"] == "logic"]


# ------------------------------------------------------------------ reference models
def ref_seq(pattern: str) -> Callable[[list[str]], list[str]]:
    def run(bits: list[str]) -> list[str]:
        s = "".join(bits)
        return ["1" if s[max(0, i - len(pattern) + 1) : i + 1] == pattern else "0" for i in range(len(s))]

    return run


def ref_parity(bits: list[str]) -> list[str]:
    out, ones = [], 0
    for b in bits:
        ones += int(b)
        out.append("1" if ones % 2 == 0 else "0")
    return out


def ref_mod3(bits: list[str]) -> list[str]:
    out, v = [], 0
    for b in bits:
        v = v * 2 + int(b)
        out.append("1" if v % 3 == 0 else "0")
    return out


def ref_edge(bits: list[str]) -> list[str]:
    prev, out = "0", []
    for b in bits:
        out.append("1" if prev == "0" and b == "1" else "0")
        prev = b
    return out


def ref_twos(bits: list[str]) -> list[str]:
    out, seen = [], False
    for b in bits:
        out.append(("1" if b == "0" else "0") if seen else b)
        seen = seen or b == "1"
    return out


def ref_counter(bits: list[str]) -> list[str]:
    n, out = 0, []
    for b in bits:
        n = (n + int(b)) % 4
        out.append(format(n, "02b"))
    return out


def ref_traffic(bits: list[str]) -> list[str]:
    n, out = 0, []
    for b in bits:
        n = (n + int(b)) % 4
        out.append(format(n, "02b"))  # NS-G=00, NS-Y=01, EW-G=10, EW-Y=11
    return out


def ref_vending(tokens: list[str]) -> list[str]:
    total, out = 0, []
    for tok in tokens:
        total += {"00": 0, "10": 5, "01": 10, "11": 0}[tok]
        if total >= 15:
            out.append("1")
            total = 0
        else:
            out.append("0")
    return out


def ref_serial_add(tokens: list[str]) -> list[str]:
    carry, out = 0, []
    for tok in tokens:
        s = int(tok[0]) + int(tok[1]) + carry
        out.append(str(s % 2))
        carry = s // 2
    return out


REFS: dict[str, Callable[[list[str]], list[str]]] = {
    "sequence_detector_101": ref_seq("101"),
    "traffic_light": ref_traffic,
    "parity_checker": ref_parity,
    "mod3_checker": ref_mod3,
    "rising_edge_moore": ref_edge,
    "counter_2bit": ref_counter,
    "sequence_detector_101_mealy": ref_seq("101"),
    "sequence_detector_1011_mealy": ref_seq("1011"),
    "rising_edge_mealy": ref_edge,
    "twos_complementer": ref_twos,
    "vending_machine": ref_vending,
    "serial_adder": ref_serial_add,
}


def _strings(n_bits: int, max_len: int) -> list[str]:
    toks = ["".join(p) for p in itertools.product("01", repeat=n_bits)]
    out = []
    for ln in range(1, max_len + 1):
        for combo in itertools.product(toks, repeat=ln):
            out.append(" ".join(combo) if n_bits > 1 else "".join(combo))
    return out


def _run(d: dict, text: str) -> list[str]:
    r = simulate_sequence(d, text)
    assert r["ok"], r["errors"]
    return [t["output"] for t in r["trace"]]


# ------------------------------------------------------------------------- metadata
def test_templates_cover_all_goldens_with_metadata() -> None:
    assert {t["id"] for t in GOLDEN_TEMPLATES} == set(GOLDENS)
    assert len(FSM_IDS) == 12 and len(LOGIC_IDS) >= 6
    for t in GOLDEN_TEMPLATES:
        assert t["title"] and len(t["summary"]) > 20
        assert t["view"] in ("fsm", "logic", "seq")
        if t["view"] == "fsm":
            assert t["machine_type"] in ("moore", "mealy")
        else:
            assert "machine_type" not in t
    for mt in ("moore", "mealy"):
        assert sum(1 for t in GOLDEN_TEMPLATES if t.get("machine_type") == mt) == 6
    for legacy in ("sequence_detector_101", "traffic_light", "kmap_three_var", "hazard_static1",
                   "full_adder_carry", "ripple_carry_2bit"):
        assert legacy in GOLDENS


def test_first_template_per_group_is_valid_default() -> None:
    for key in (("fsm", "moore"), ("fsm", "mealy"), ("logic", None)):
        first = next(t for t in GOLDEN_TEMPLATES if (t["view"], t.get("machine_type")) == key)
        d = parse_diagram(GOLDENS[first["id"]]())
        assert validate(d)["ok"]


@pytest.mark.parametrize("gid", list(GOLDENS))
def test_every_golden_parses_and_validates(gid: str) -> None:
    d = parse_diagram(GOLDENS[gid]())
    assert validate(d)["ok"], validate(d)


# -------------------------------------------------------------------------------- FSM
@pytest.mark.parametrize("gid", FSM_IDS)
def test_fsm_structure(gid: str) -> None:
    tmpl = next(t for t in GOLDEN_TEMPLATES if t["id"] == gid)
    d = parse_diagram(GOLDENS[gid]())
    assert d["meta"]["machine_type"] == tmpl["machine_type"]
    states = d["fsm"]["states"]
    assert sum(1 for s in states if s["initial"]) == 1
    assert not d["fsm"].get("logic")
    res = validate(d)
    assert res["warnings"] == [], res["warnings"]  # complete, reachable, no flag mix-ups
    for a, b in itertools.combinations(states, 2):
        assert ((a["x"] - b["x"]) ** 2 + (a["y"] - b["y"]) ** 2) ** 0.5 >= 200
    for t in d["fsm"]["transitions"]:
        if tmpl["machine_type"] == "mealy":
            assert t["output"] in ("0", "1")
        else:
            assert t["output"] is None


@pytest.mark.parametrize("gid", FSM_IDS)
def test_fsm_sim_example_matches_expected(gid: str) -> None:
    d = parse_diagram(GOLDENS[gid]())
    text = d["meta"]["sim_example"]
    got = _run(d, text)
    tokens = text.split() if len(d["inputs"]) > 1 else list(text)
    assert got == REFS[gid](tokens)
    assert "".join(got) == d["meta"]["sim_expected_output"]


@pytest.mark.parametrize("gid", FSM_IDS)
def test_fsm_matches_reference_on_all_short_inputs(gid: str) -> None:
    d = parse_diagram(GOLDENS[gid]())
    n_bits = len(d["inputs"])
    for text in _strings(n_bits, 6 if n_bits == 1 else 3):
        tokens = text.split() if n_bits > 1 else list(text)
        assert _run(d, text) == REFS[gid](tokens), text


def test_moore_needs_more_states_than_mealy() -> None:
    moore = parse_diagram(GOLDENS["sequence_detector_101"]())
    mealy = parse_diagram(GOLDENS["sequence_detector_101_mealy"]())
    assert len(moore["fsm"]["states"]) == 4 and len(mealy["fsm"]["states"]) == 3


def test_twos_complement_is_arithmetic_negation() -> None:
    d = parse_diagram(GOLDENS["twos_complementer"]())
    for n in range(1, 7):
        for v in range(2**n):
            lsb_first = "".join(str((v >> k) & 1) for k in range(n))
            out = "".join(_run(d, lsb_first))
            assert int(out[::-1], 2) == (-v) % 2**n


def test_serial_adder_adds_numbers() -> None:
    d = parse_diagram(GOLDENS["serial_adder"]())
    for a, b in itertools.product(range(16), repeat=2):
        toks = " ".join(f"{(a >> k) & 1}{(b >> k) & 1}" for k in range(5))
        out = "".join(_run(d, toks))
        assert int(out[::-1], 2) == a + b


# ------------------------------------------------------------------------------ logic
@pytest.mark.parametrize("gid", LOGIC_IDS)
def test_logic_goldens_analyze_clean(gid: str) -> None:
    d = parse_diagram(GOLDENS[gid]())
    assert d["meta"]["active_view"] == "logic"
    r = timing.analyze(d["logic"])
    assert r["ok"] is True and r["unchecked"] is False


@pytest.mark.parametrize("gid", LOGIC_IDS)
def test_logic_layout_is_readable(gid: str) -> None:
    logic = parse_diagram(GOLDENS[gid]())["logic"]
    nodes = [("i", n) for n in logic["inputs"]] + [("g", n) for n in logic["gates"]] + [
        ("o", n) for n in logic["outputs"]
    ]
    assert len({n["x"] for k, n in nodes if k == "i"}) == 1
    assert len({n["x"] for k, n in nodes if k == "o"}) == 1
    assert min(n["x"] for k, n in nodes if k == "o") > max(n["x"] for k, n in nodes if k != "o")
    for (_, a), (_, b) in itertools.combinations(nodes, 2):
        if a["x"] == b["x"]:
            assert abs(a["y"] - b["y"]) >= 90, (a["id"], b["id"])
        else:
            assert abs(a["x"] - b["x"]) >= 160, (a["id"], b["id"])


def _kinds(logic: dict) -> set[str]:
    return {h["kind"] for h in timing.scan_hazards(logic)}


def test_hazard_examples() -> None:
    s1 = GOLDENS["hazard_static1"]()["logic"]
    assert _kinds(s1) == {"static-1"}
    assert all(h["fixable"] and h["fix_term"] == "AC" for h in timing.scan_hazards(s1))

    mux = GOLDENS["mux_hazard"]()["logic"]
    hz = timing.scan_hazards(mux)
    assert [(h["kind"], h["changing"], h["fix_term"], h["fixable"]) for h in hz] == [
        ("static-1", "S", "AB", True)
    ]
    fixed, _ = timing.fix_hazard(mux, hz[0])
    assert timing.scan_hazards(fixed) == []

    s0 = GOLDENS["hazard_static0"]()["logic"]
    hz0 = timing.scan_hazards(s0)
    assert hz0 and {h["kind"] for h in hz0} == {"static-0"}
    assert not any(h["fixable"] for h in hz0)
    assert timing.truth_table(s0)["outputs"]["F"] == [3, 4, 5, 7]  # same function as AB' + BC


def test_hazard_free_examples() -> None:
    for gid in ("full_adder_carry", "parity_chain_vs_tree", "decoder_2to4", "kmap_three_var"):
        assert timing.scan_hazards(GOLDENS[gid]()["logic"]) == [], gid


def test_parity_chain_vs_tree_delays() -> None:
    logic = GOLDENS["parity_chain_vs_tree"]()["logic"]
    st = timing.static_timing(logic)
    per = {p["output"]: p["delay_ns"] for p in st["per_output"]}
    assert per == {"Pchain": 9, "Ptree": 6}
    truth = timing.truth_table(logic)["outputs"]
    odd = [i for i in range(16) if i.bit_count() % 2]
    assert truth["Pchain"] == odd and truth["Ptree"] == odd


def test_decoder_and_mux_truth() -> None:
    dec = timing.truth_table(GOLDENS["decoder_2to4"]()["logic"])["outputs"]
    assert dec == {"Y0": [0], "Y1": [1], "Y2": [2], "Y3": [3]}
    mux = timing.truth_table(GOLDENS["mux_hazard"]()["logic"])["outputs"]["F"]
    # inputs S,A,B: S=0 selects A, S=1 selects B
    want = [i for i in range(8) if ((i >> 1) & 1 if not (i >> 2) & 1 else i & 1)]
    assert mux == want


def test_kmap_golden_keeps_kmap_and_netlist() -> None:
    d = parse_diagram(GOLDENS["kmap_three_var"]())
    assert d["combinational"]["minterms"] == [1, 3, 7]
    assert timing.truth_table(d["logic"])["outputs"]["F"] == [1, 3, 7]
    assert d["meta"]["active_panel"] == "kmap"
