"""Reference diagrams for Digital Studio.

Three groups, each ordered from the recommended starting point onwards:

* Moore machines   (view "fsm",   machine_type "moore")
* Mealy machines   (view "fsm",   machine_type "mealy")
* Logic & timing   (view "logic")
* Sequential timing (view "seq")
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

SCHEMA_ID = "arc.digital_studio.v1"
COL_GAP = 180  # px between gate columns
ROW_GAP = 100  # px between nodes in a column

# --------------------------------------------------------------------------- FSM helpers

_COMB_STUB = {"n_vars": 3, "var_names": ["A", "B", "C"], "minterms": [], "dont_cares": [], "truth_rows": []}


def _fsm_diagram(
    gid: str,
    title: str,
    *,
    inputs: list[str],
    outputs: list[str],
    machine: str,
    states: list[tuple[str, str, float, float, str | None]],
    transitions: list[tuple[str, str, str, str | None]],
    sim_example: str,
    sim_expected_output: str,
) -> dict[str, Any]:
    """states: (id, label, x, y, moore_output); the first state is initial.

    transitions: (from, to, input_bits, mealy_output).
    """
    return {
        "schema": SCHEMA_ID,
        "id": gid,
        "title": title,
        "inputs": inputs,
        "outputs": outputs,
        "fsm": {
            "states": [
                {
                    "id": sid,
                    "x": x,
                    "y": y,
                    "label": label,
                    "output": out if machine == "moore" else None,
                    "initial": k == 0,
                }
                for k, (sid, label, x, y, out) in enumerate(states)
            ],
            "transitions": [
                {
                    "id": f"t{n}",
                    "from": fr,
                    "to": to,
                    "input": inp,
                    "output": out if machine == "mealy" else None,
                }
                for n, (fr, to, inp, out) in enumerate(transitions, start=1)
            ],
        },
        "transition_table": {"rows": []},
        "combinational": dict(_COMB_STUB),
        "meta": {
            "machine_type": machine,
            "sync": "from_fsm",
            "active_panel": "fsm",
            "active_view": "fsm",
            "sim_example": sim_example,
            "sim_expected_output": sim_expected_output,
        },
    }


# ---------------------------------------------------------------------------- Moore (6)


def sequence_detector_101() -> dict[str, Any]:
    """Moore machine that asserts z=1 in state S3 after seeing input pattern 101 (overlapping)."""
    return {
        "schema": SCHEMA_ID,
        "id": "golden-seq-101",
        "title": "Sequence detector 101",
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {
            "states": [
                {"id": "S0", "x": 100, "y": 160, "label": "S0", "output": "0", "initial": True},
                {"id": "S1", "x": 360, "y": 160, "label": "S1", "output": "0", "initial": False},
                {"id": "S2", "x": 620, "y": 160, "label": "S2", "output": "0", "initial": False},
                {"id": "S3", "x": 880, "y": 160, "label": "S3", "output": "1", "initial": False},
            ],
            "transitions": [
                {"id": "t01", "from": "S0", "to": "S0", "input": "0", "output": None},
                {"id": "t02", "from": "S0", "to": "S1", "input": "1", "output": None},
                {"id": "t11", "from": "S1", "to": "S1", "input": "1", "output": None},
                {"id": "t12", "from": "S1", "to": "S2", "input": "0", "output": None},
                {"id": "t20", "from": "S2", "to": "S0", "input": "0", "output": None},
                {"id": "t23", "from": "S2", "to": "S3", "input": "1", "output": None},
                {"id": "t32", "from": "S3", "to": "S2", "input": "0", "output": None},
                {"id": "t31", "from": "S3", "to": "S1", "input": "1", "output": None},
            ],
        },
        "transition_table": {"rows": []},
        "combinational": dict(_COMB_STUB),
        "meta": {
            "machine_type": "moore",
            "sync": "from_fsm",
            "active_panel": "fsm",
            "active_view": "fsm",
            "sim_example": "1011",
            "sim_expected_output": "0010",
            "sim_expected_final": "S1",
        },
    }


def traffic_light() -> dict[str, Any]:
    """Four-phase intersection controller. Input t=1 means the phase timer expired."""
    return _fsm_diagram(
        "golden-traffic",
        "Traffic light controller",
        inputs=["t"],
        outputs=["phase"],
        machine="moore",
        states=[
            ("NSG", "NS-G", 120, 120, "00"),
            ("NSY", "NS-Y", 440, 120, "01"),
            ("EWG", "EW-G", 440, 380, "10"),
            ("EWY", "EW-Y", 120, 380, "11"),
        ],
        transitions=[
            ("NSG", "NSG", "0", None),
            ("NSG", "NSY", "1", None),
            ("NSY", "NSY", "0", None),
            ("NSY", "EWG", "1", None),
            ("EWG", "EWG", "0", None),
            ("EWG", "EWY", "1", None),
            ("EWY", "EWY", "0", None),
            ("EWY", "NSG", "1", None),
        ],
        sim_example="0110111",
        sim_expected_output="00" "01" "10" "10" "11" "00" "01",
    )


def parity_checker() -> dict[str, Any]:
    """z=1 while the number of 1s received so far is even."""
    return _fsm_diagram(
        "golden-parity",
        "Even-parity checker",
        inputs=["x"],
        outputs=["z"],
        machine="moore",
        states=[("EVEN", "Even", 120, 160, "1"), ("ODD", "Odd", 440, 160, "0")],
        transitions=[
            ("EVEN", "EVEN", "0", None),
            ("EVEN", "ODD", "1", None),
            ("ODD", "ODD", "0", None),
            ("ODD", "EVEN", "1", None),
        ],
        sim_example="10110",
        sim_expected_output="00100",
    )


def mod3_checker() -> dict[str, Any]:
    """Serial binary number, MSB first. z=1 while the value received so far is divisible by 3."""
    return _fsm_diagram(
        "golden-mod3",
        "Divisible-by-3 checker",
        inputs=["x"],
        outputs=["z"],
        machine="moore",
        states=[
            ("R0", "R0", 100, 320, "1"),
            ("R1", "R1", 400, 100, "0"),
            ("R2", "R2", 700, 320, "0"),
        ],
        transitions=[
            ("R0", "R0", "0", None),
            ("R0", "R1", "1", None),
            ("R1", "R2", "0", None),
            ("R1", "R0", "1", None),
            ("R2", "R1", "0", None),
            ("R2", "R2", "1", None),
        ],
        sim_example="10010",
        sim_expected_output="00011",
    )


def rising_edge_moore() -> dict[str, Any]:
    """z=1 for one clock after the input goes 0 -> 1 (needs a dedicated EDGE state)."""
    return _fsm_diagram(
        "golden-edge-moore",
        "Rising-edge detector (Moore)",
        inputs=["x"],
        outputs=["z"],
        machine="moore",
        states=[
            ("LOW", "Low", 100, 120, "0"),
            ("EDGE", "Edge", 400, 120, "1"),
            ("HIGH", "High", 400, 380, "0"),
        ],
        transitions=[
            ("LOW", "LOW", "0", None),
            ("LOW", "EDGE", "1", None),
            ("EDGE", "LOW", "0", None),
            ("EDGE", "HIGH", "1", None),
            ("HIGH", "LOW", "0", None),
            ("HIGH", "HIGH", "1", None),
        ],
        sim_example="0011011",
        sim_expected_output="0010010",
    )


def counter_2bit() -> dict[str, Any]:
    """Counts 0,1,2,3,0... on each clock where en=1; holds when en=0. Output is the count."""
    return _fsm_diagram(
        "golden-counter",
        "2-bit up counter with enable",
        inputs=["en"],
        outputs=["q"],
        machine="moore",
        states=[
            ("C0", "00", 120, 120, "00"),
            ("C1", "01", 440, 120, "01"),
            ("C2", "10", 440, 380, "10"),
            ("C3", "11", 120, 380, "11"),
        ],
        transitions=[
            ("C0", "C0", "0", None),
            ("C0", "C1", "1", None),
            ("C1", "C1", "0", None),
            ("C1", "C2", "1", None),
            ("C2", "C2", "0", None),
            ("C2", "C3", "1", None),
            ("C3", "C3", "0", None),
            ("C3", "C0", "1", None),
        ],
        sim_example="1101110",
        sim_expected_output="01" "10" "10" "11" "00" "01" "01",
    )


# ---------------------------------------------------------------------------- Mealy (6)


def sequence_detector_101_mealy() -> dict[str, Any]:
    """z=1 on the clock edge where the last three inputs are 1,0,1 (overlapping)."""
    return _fsm_diagram(
        "golden-seq-101-mealy",
        "Sequence detector 101 (Mealy)",
        inputs=["x"],
        outputs=["z"],
        machine="mealy",
        states=[("S0", "S0", 100, 320, None), ("S1", "S1", 400, 100, None), ("S2", "S2", 700, 320, None)],
        transitions=[
            ("S0", "S0", "0", "0"),
            ("S0", "S1", "1", "0"),
            ("S1", "S1", "1", "0"),
            ("S1", "S2", "0", "0"),
            ("S2", "S0", "0", "0"),
            ("S2", "S1", "1", "1"),
        ],
        sim_example="1101011",
        sim_expected_output="0001010",
    )


def sequence_detector_1011_mealy() -> dict[str, Any]:
    """z=1 when the last four inputs are 1,0,1,1 (overlapping)."""
    return _fsm_diagram(
        "golden-seq-1011-mealy",
        "Sequence detector 1011 (Mealy)",
        inputs=["x"],
        outputs=["z"],
        machine="mealy",
        states=[
            ("A", "A", 120, 120, None),
            ("B", "B", 440, 120, None),
            ("C", "C", 440, 380, None),
            ("D", "D", 120, 380, None),
        ],
        transitions=[
            ("A", "A", "0", "0"),
            ("A", "B", "1", "0"),
            ("B", "B", "1", "0"),
            ("B", "C", "0", "0"),
            ("C", "A", "0", "0"),
            ("C", "D", "1", "0"),
            ("D", "C", "0", "0"),
            ("D", "B", "1", "1"),
        ],
        sim_example="1011011",
        sim_expected_output="0001001",
    )


def rising_edge_mealy() -> dict[str, Any]:
    """Two states remember the previous input; z=1 on the clock where x goes 0 -> 1."""
    return _fsm_diagram(
        "golden-edge-mealy",
        "Rising-edge detector (Mealy)",
        inputs=["x"],
        outputs=["z"],
        machine="mealy",
        states=[("P0", "Prev 0", 120, 160, None), ("P1", "Prev 1", 440, 160, None)],
        transitions=[
            ("P0", "P0", "0", "0"),
            ("P0", "P1", "1", "1"),
            ("P1", "P0", "0", "0"),
            ("P1", "P1", "1", "0"),
        ],
        sim_example="0011011",
        sim_expected_output="0010010",
    )


def twos_complementer() -> dict[str, Any]:
    """Serial two's complement, LSB first: copy bits up to and including the first 1, invert the rest."""
    return _fsm_diagram(
        "golden-twos-comp",
        "Serial two's complementer",
        inputs=["x"],
        outputs=["z"],
        machine="mealy",
        states=[("COPY", "Copy", 120, 160, None), ("INV", "Invert", 440, 160, None)],
        transitions=[
            ("COPY", "COPY", "0", "0"),
            ("COPY", "INV", "1", "1"),
            ("INV", "INV", "0", "1"),
            ("INV", "INV", "1", "0"),
        ],
        sim_example="01100",
        sim_expected_output="01011",
    )


def vending_machine() -> dict[str, Any]:
    """Item costs 15c. Inputs n d: 10 = nickel, 01 = dime, 00 = idle, 11 = ignored. No change given."""
    ts: list[tuple[str, str, str, str | None]] = []
    nxt = {
        "S0": {"10": ("S5", "0"), "01": ("S10", "0")},
        "S5": {"10": ("S10", "0"), "01": ("S0", "1")},
        "S10": {"10": ("S0", "1"), "01": ("S0", "1")},
    }
    for s, moves in nxt.items():
        for inp in ("00", "10", "01", "11"):
            to, out = moves.get(inp, (s, "0"))
            ts.append((s, to, inp, out))
    return _fsm_diagram(
        "golden-vending",
        "Vending machine (15c)",
        inputs=["n", "d"],
        outputs=["dispense"],
        machine="mealy",
        states=[("S0", "0c", 100, 360, None), ("S5", "5c", 440, 100, None), ("S10", "10c", 780, 360, None)],
        transitions=ts,
        sim_example="10 10 10 00 01 01",
        sim_expected_output="001001",
    )


def serial_adder() -> dict[str, Any]:
    """Adds two numbers LSB first, one bit pair per clock. The carry lives in the state."""
    return _fsm_diagram(
        "golden-serial-adder",
        "Serial adder",
        inputs=["a", "b"],
        outputs=["sum"],
        machine="mealy",
        states=[("C0", "Carry 0", 120, 160, None), ("C1", "Carry 1", 480, 160, None)],
        transitions=[
            ("C0", "C0", "00", "0"),
            ("C0", "C0", "01", "1"),
            ("C0", "C0", "10", "1"),
            ("C0", "C1", "11", "0"),
            ("C1", "C0", "00", "1"),
            ("C1", "C1", "01", "0"),
            ("C1", "C1", "10", "0"),
            ("C1", "C1", "11", "1"),
        ],
        sim_example="11 11 10 00",
        sim_expected_output="0101",
    )


# ------------------------------------------------------------------- logic & timing helpers


def _gate(gid: str, gtype: str, inputs: list[str], tpd: float, x: float = 0, y: float = 0) -> dict[str, Any]:
    return {"id": gid, "type": gtype, "inputs": inputs, "tpd_ns": tpd, "x": x, "y": y}


def _set_delays(logic: dict[str, Any], by_type: dict[str, float]) -> dict[str, Any]:
    for g in logic["gates"]:
        if g["type"] in by_type:
            g["tpd_ns"] = by_type[g["type"]]
    return logic


def layout_logic(raw: dict[str, Any]) -> dict[str, Any]:
    """Columns by logic level (inputs left, outputs right), >= COL_GAP between columns, >= ROW_GAP in one."""
    from electrical_engineer.digital_studio.timing import levelize, parse_logic

    logic = parse_logic(raw)
    gates = {g["id"]: g for g in logic["gates"]}
    order = levelize(logic)
    asap: dict[str, int] = {}
    for gid in order:
        asap[gid] = 1 + max((asap.get(s, 0) for s in gates[gid]["inputs"]), default=0)
    top = max(asap.values(), default=0)
    consumers: dict[str, list[str]] = {gid: [] for gid in gates}
    for g in logic["gates"]:
        for s in g["inputs"]:
            if s in consumers:
                consumers[s].append(g["id"])
    level: dict[str, int] = {}
    for gid in reversed(order):
        cons = consumers[gid]
        level[gid] = top if not cons else min(level[c] for c in cons) - 1
    y: dict[str, float] = {}
    for k, i in enumerate(logic["inputs"]):
        i["x"] = 0
        y[i["id"]] = k * ROW_GAP

    def place(ids: list[str], src_of: Callable[[str], list[str]]) -> None:
        def bary(n: str) -> float:
            ys = [y[s] for s in src_of(n)]
            return sum(ys) / len(ys) if ys else 0.0

        prev = -1e9
        for n in sorted(ids, key=lambda n: (bary(n), n)):
            y[n] = max(bary(n), prev + ROW_GAP)
            prev = y[n]

    for lv in range(1, top + 1):
        place([g for g in gates if level[g] == lv], lambda n: gates[n]["inputs"])
        for gid, gate in gates.items():
            if level[gid] == lv:
                gate["x"] = lv * COL_GAP
    out_src = {o["id"]: o["from"] for o in logic["outputs"]}
    place(list(out_src), lambda n: [out_src[n]])
    for o in logic["outputs"]:
        o["x"] = (top + 1) * COL_GAP
    shift = min(y.values())
    for i in logic["inputs"]:
        i["y"] = y[i["id"]] - shift
    for g in logic["gates"]:
        g["y"] = y[g["id"]] - shift
    for o in logic["outputs"]:
        o["y"] = y[o["id"]] - shift
    return logic


def _logic_diagram(
    gid: str,
    title: str,
    logic: dict[str, Any],
    *,
    var_names: list[str] | None = None,
    minterms: list[int] | None = None,
    meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    names = var_names or ["A", "B", "C"]
    return {
        "schema": SCHEMA_ID,
        "id": gid,
        "title": title,
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {"states": [], "transitions": []},
        "transition_table": {"rows": []},
        "combinational": {
            "n_vars": len(names),
            "var_names": names,
            "minterms": minterms or [],
            "dont_cares": [],
            "truth_rows": [],
        },
        "logic": layout_logic(logic),
        "meta": {
            "machine_type": "moore",
            "sync": "from_fsm",
            "active_panel": "fsm",
            "active_view": "logic",
            **(meta or {}),
        },
    }


# ------------------------------------------------------------------ logic & timing (8)


def full_adder_carry() -> dict[str, Any]:
    """Cout = AB + BCin + ACin (2 ns gates) and Sum = A xor B xor Cin (3 ns XORs)."""
    from electrical_engineer.digital_studio.timing import from_sop

    base = from_sop(["A", "B", "Cin"], {"Cout": "AB + BCin + ACin"}, 2.0)
    base["gates"] += [_gate("x1", "XOR", ["A", "B"], 3.0), _gate("x2", "XOR", ["x1", "Cin"], 3.0)]
    base["outputs"].append({"id": "Sum", "from": "x2", "x": 0, "y": 0})
    return _logic_diagram("golden-full-adder", "Full adder carry and sum", base, var_names=["A", "B", "Cin"])


def hazard_static1() -> dict[str, Any]:
    """F = AB' + BC with 2 ns gates: static-1 hazard for A=1, C=1 while B falls."""
    from electrical_engineer.digital_studio.timing import from_sop

    logic = from_sop(["A", "B", "C"], {"F": "AB' + BC"}, 2.0)
    return _logic_diagram("golden-hazard-static1", "Static-1 hazard: F = AB' + BC", logic)


def mux_hazard() -> dict[str, Any]:
    """2:1 multiplexer F = S'A + SB. With A=B=1 the output glitches low while S switches."""
    from electrical_engineer.digital_studio.timing import from_sop

    logic = _set_delays(from_sop(["S", "A", "B"], {"F": "S'A + SB"}, 2.0), {"NOT": 1.0})
    return _logic_diagram(
        "golden-mux-hazard", "2:1 mux hazard: F = S'A + SB", logic, var_names=["S", "A", "B"]
    )


def hazard_static0() -> dict[str, Any]:
    """Product-of-sums F = (A+B)(B'+C). With A=0, C=0 the output glitches high when B rises."""
    from electrical_engineer.digital_studio.timing import parse_logic

    logic = parse_logic(
        {
            "inputs": [{"id": "A"}, {"id": "B"}, {"id": "C"}],
            "gates": [
                _gate("n1", "NOT", ["B"], 1.0),
                _gate("o1", "OR", ["A", "B"], 2.0),
                _gate("o2", "OR", ["n1", "C"], 2.0),
                _gate("f1", "AND", ["o1", "o2"], 2.0),
            ],
            "outputs": [{"id": "F", "from": "f1"}],
        }
    )
    return _logic_diagram("golden-hazard-static0", "Static-0 hazard: F = (A+B)(B'+C)", logic)


def ripple_carry_2bit() -> dict[str, Any]:
    """2-bit ripple-carry adder; the critical path runs through the carry chain."""
    ins = ["A0", "B0", "A1", "B1", "Cin"]
    logic = {
        "inputs": [{"id": n} for n in ins],
        "gates": [
            _gate("x0", "XOR", ["A0", "B0"], 3.0),
            _gate("a0", "AND", ["A0", "B0"], 2.0),
            _gate("t0", "AND", ["x0", "Cin"], 2.0),
            _gate("c1", "OR", ["a0", "t0"], 2.0),
            _gate("s0", "XOR", ["x0", "Cin"], 3.0),
            _gate("x1", "XOR", ["A1", "B1"], 3.0),
            _gate("a1", "AND", ["A1", "B1"], 2.0),
            _gate("t1", "AND", ["x1", "c1"], 2.0),
            _gate("c2", "OR", ["a1", "t1"], 2.0),
            _gate("s1", "XOR", ["x1", "c1"], 3.0),
        ],
        "outputs": [
            {"id": "S0", "from": "s0"},
            {"id": "S1", "from": "s1"},
            {"id": "Cout", "from": "c2"},
        ],
        "default_tpd_ns": 2.0,
    }
    return _logic_diagram("golden-ripple-2bit", "2-bit ripple-carry adder", logic, var_names=ins[:3])


def parity_chain_vs_tree() -> dict[str, Any]:
    """Same 4-input parity function built as an XOR chain (3 levels) and an XOR tree (2 levels)."""
    logic = {
        "inputs": [{"id": n} for n in "ABCD"],
        "gates": [
            _gate("c1", "XOR", ["A", "B"], 3.0),
            _gate("c2", "XOR", ["c1", "C"], 3.0),
            _gate("c3", "XOR", ["c2", "D"], 3.0),
            _gate("t1", "XOR", ["A", "B"], 3.0),
            _gate("t2", "XOR", ["C", "D"], 3.0),
            _gate("t3", "XOR", ["t1", "t2"], 3.0),
        ],
        "outputs": [{"id": "Pchain", "from": "c3"}, {"id": "Ptree", "from": "t3"}],
        "default_tpd_ns": 3.0,
    }
    return _logic_diagram(
        "golden-parity-tree", "4-input parity: chain vs tree", logic, var_names=list("ABCD")
    )


def decoder_2to4() -> dict[str, Any]:
    """2-to-4 line decoder: exactly one of Y0..Y3 is high for each input pair."""
    from electrical_engineer.digital_studio.timing import from_sop

    logic = _set_delays(
        from_sop(["A", "B"], {"Y0": "A'B'", "Y1": "A'B", "Y2": "AB'", "Y3": "AB"}, 2.0), {"NOT": 1.0}
    )
    return _logic_diagram("golden-decoder-2to4", "2-to-4 decoder", logic, var_names=["A", "B"])


def kmap_three_var() -> dict[str, Any]:
    """F(A,B,C) = Sigma(1,3,7) = A'C + BC: K-map minimisation plus its two-level gate netlist."""
    from electrical_engineer.digital_studio.timing import from_sop

    logic = _set_delays(from_sop(["A", "B", "C"], {"F": "A'C + BC"}, 2.0), {"NOT": 1.0})
    return _logic_diagram(
        "golden-kmap-3",
        "3-var K-map Σ(1,3,7)",
        logic,
        minterms=[1, 3, 7],
        meta={"active_panel": "kmap", "expected_sop_contains": "C"},
    )


# Backwards-compatible name used by older callers.
traffic_light_stub = traffic_light


# ------------------------------------------------------------- sequential timing (6)


def _seq_diagram(gid: str, title: str, seq: dict[str, Any]) -> dict[str, Any]:
    return {
        "schema": SCHEMA_ID,
        "id": gid,
        "title": title,
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {"states": [], "transitions": []},
        "transition_table": {"rows": []},
        "combinational": dict(_COMB_STUB),
        "seq": seq,
        "meta": {
            "machine_type": "moore",
            "sync": "from_fsm",
            "active_panel": "fsm",
            "active_view": "seq",
            "golden_id": gid,
        },
    }


def _path_seq(
    period: float, skew: float = 0.0, d_offset: float | None = None, tmax: float = 4.0
) -> dict[str, Any]:
    return {
        "kind": "path",
        "ff": {"tcq_ns": 1.0, "tsu_ns": 0.8, "th_ns": 0.5},
        "logic": {"tmin_ns": 1.0, "tmax_ns": tmax},
        "clock": {"period_ns": period, "skew_ns": skew},
        "d_offset_ns": d_offset,
    }


def setup_hold_window() -> dict[str, Any]:
    return _seq_diagram("setup_hold_window", "Setup/hold window: drag D", _path_seq(10.0, d_offset=-0.3))


def register_path_fmax() -> dict[str, Any]:
    return _seq_diagram("register_path_fmax", "Register path and f_max", _path_seq(10.0))


def setup_violation_fast_clock() -> dict[str, Any]:
    return _seq_diagram("setup_violation_fast_clock", "Setup violation: clock too fast", _path_seq(4.0))


def hold_violation_skew() -> dict[str, Any]:
    return _seq_diagram("hold_violation_skew", "Hold violation from clock skew", _path_seq(10.0, skew=2.5))


def _counter_seq(bits: int, decode: int, period: float) -> dict[str, Any]:
    return {
        "kind": "counter",
        "bits": bits,
        "ff": {"tcq_ns": 2.0, "tsu_ns": 1.0, "th_ns": 0.5},
        "gate_tpd_ns": 1.5,
        "clock": {"period_ns": period},
        "decode": decode,
    }


def ripple_vs_sync_3bit() -> dict[str, Any]:
    return _seq_diagram("ripple_vs_sync_3bit", "Ripple vs synchronous 3-bit counter", _counter_seq(3, 2, 20.0))


def ripple_vs_sync_4bit() -> dict[str, Any]:
    return _seq_diagram("ripple_vs_sync_4bit", "Ripple vs synchronous 4-bit counter", _counter_seq(4, 8, 11.0))


GOLDENS: dict[str, Callable[[], dict[str, Any]]] = {
    # Moore
    "sequence_detector_101": sequence_detector_101,
    "traffic_light": traffic_light,
    "parity_checker": parity_checker,
    "mod3_checker": mod3_checker,
    "rising_edge_moore": rising_edge_moore,
    "counter_2bit": counter_2bit,
    # Mealy
    "sequence_detector_101_mealy": sequence_detector_101_mealy,
    "sequence_detector_1011_mealy": sequence_detector_1011_mealy,
    "rising_edge_mealy": rising_edge_mealy,
    "twos_complementer": twos_complementer,
    "vending_machine": vending_machine,
    "serial_adder": serial_adder,
    # Logic & timing
    "full_adder_carry": full_adder_carry,
    "hazard_static1": hazard_static1,
    "mux_hazard": mux_hazard,
    "hazard_static0": hazard_static0,
    "ripple_carry_2bit": ripple_carry_2bit,
    "parity_chain_vs_tree": parity_chain_vs_tree,
    "decoder_2to4": decoder_2to4,
    "kmap_three_var": kmap_three_var,
    # Sequential timing
    "setup_hold_window": setup_hold_window,
    "register_path_fmax": register_path_fmax,
    "setup_violation_fast_clock": setup_violation_fast_clock,
    "hold_violation_skew": hold_violation_skew,
    "ripple_vs_sync_3bit": ripple_vs_sync_3bit,
    "ripple_vs_sync_4bit": ripple_vs_sync_4bit,
}


def _t(gid: str, title: str, summary: str, view: str, machine: str | None = None) -> dict[str, Any]:
    item: dict[str, Any] = {"id": gid, "title": title, "summary": summary, "blurb": summary, "view": view}
    if machine:
        item["machine_type"] = machine
    return item


# Order within each view/machine group is the recommended order; the first is the group default.
GOLDEN_TEMPLATES = [
    _t("sequence_detector_101", "Sequence detector 101",
       "Asserts z in the state reached after the input sequence 101; overlapping matches allowed.",
       "fsm", "moore"),
    _t("traffic_light", "Traffic light controller",
       "Four phases (NS green/yellow, EW green/yellow) that advance when the timer input fires.",
       "fsm", "moore"),
    _t("parity_checker", "Even-parity checker",
       "Two states track whether the number of 1s so far is even; the smallest useful counter.",
       "fsm", "moore"),
    _t("mod3_checker", "Divisible-by-3 checker",
       "Reads a binary number MSB first; the state is the remainder mod 3 and z=1 on remainder 0.",
       "fsm", "moore"),
    _t("rising_edge_moore", "Rising-edge detector",
       "Needs a dedicated EDGE state to pulse z for one clock after x goes 0 to 1.",
       "fsm", "moore"),
    _t("counter_2bit", "2-bit up counter with enable",
       "Counts 00,01,10,11 on each clock where en=1 and holds otherwise; output is the count.",
       "fsm", "moore"),
    _t("sequence_detector_101_mealy", "Sequence detector 101",
       "Same pattern as the Moore version but z rises on the transition, one clock earlier, with 3 states.",
       "fsm", "mealy"),
    _t("sequence_detector_1011_mealy", "Sequence detector 1011",
       "Overlapping 1011 detector; after a match the trailing 1 already counts as the next start.",
       "fsm", "mealy"),
    _t("rising_edge_mealy", "Rising-edge detector",
       "Two states remember the previous input; z=1 on the transition where x goes 0 to 1.",
       "fsm", "mealy"),
    _t("twos_complementer", "Serial two's complementer",
       "LSB first: copy bits up to and including the first 1, then invert every later bit.",
       "fsm", "mealy"),
    _t("vending_machine", "Vending machine (15c)",
       "Two input bits (nickel, dime); dispenses when the total reaches 15c, keeping the sum in the state.",
       "fsm", "mealy"),
    _t("serial_adder", "Serial adder",
       "Adds two numbers LSB first, one bit pair per clock; the carry is the only state.",
       "fsm", "mealy"),
    _t("full_adder_carry", "Full adder carry and sum",
       "Cout and Sum with gate delays; find the critical path and the maximum clock rate.",
       "logic"),
    _t("hazard_static1", "Static-1 hazard",
       "F = AB' + BC glitches low when B falls; add the consensus term AC to remove it.",
       "logic"),
    _t("mux_hazard", "2:1 mux hazard",
       "F = S'A + SB glitches when S switches with A=B=1; the consensus term AB fixes it.",
       "logic"),
    _t("hazard_static0", "Static-0 hazard (POS)",
       "F = (A+B)(B'+C) glitches high when B rises; product-of-sums circuits get static-0 hazards.",
       "logic"),
    _t("ripple_carry_2bit", "2-bit ripple-carry adder",
       "The carry chain sets the critical path and the maximum clock frequency.",
       "logic"),
    _t("parity_chain_vs_tree", "Parity: XOR chain vs tree",
       "Same 4-input parity function, two structures: the tree has a 6 ns path, the chain 9 ns.",
       "logic"),
    _t("decoder_2to4", "2-to-4 decoder",
       "One-hot outputs from two inputs; check the truth table and the NOT-then-AND delay.",
       "logic"),
    _t("kmap_three_var", "3-var K-map",
       "Minimise Σ(1,3,7) with a Gray-code K-map, then see the resulting two-level circuit.",
       "logic"),
    _t("setup_hold_window", "Setup/hold window: drag D",
       "Move D against the clock edge: inside the red window (-0.8 to +0.5 ns) Q2 goes X.",
       "seq"),
    _t("register_path_fmax", "Register path and f_max",
       "FF to logic to FF: setup slack 4.2 ns at 10 ns, so the clock can speed up to about 172 MHz.",
       "seq"),
    _t("setup_violation_fast_clock", "Setup violation: clock too fast",
       "A 4 ns period is shorter than tcq + logic + tsu (5.8 ns): setup slack is negative and Q2 fails.",
       "seq"),
    _t("hold_violation_skew", "Hold violation from clock skew",
       "FF2's clock is 2.5 ns late, so new data races through: hold fails at any period; slowing the clock does not help.",
       "seq"),
    _t("ripple_vs_sync_3bit", "Ripple vs synchronous 3-bit counter",
       "Ripple 3 to 4 passes through 2 and 0, so a decoder for 2 glitches; the synchronous counter is clean and faster.",
       "seq"),
    _t("ripple_vs_sync_4bit", "Ripple vs synchronous 4-bit counter",
       "Four stages ripple for 8 ns; clocked near the ripple limit the decoder for 8 glitches on 9, 11 and 15.",
       "seq"),
]
