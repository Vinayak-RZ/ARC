"""Importing SPICE netlists and LTspice schematics. All sample circuits here were written for Arc."""

from __future__ import annotations

import random
import time
from pathlib import Path

import pytest

from electrical_engineer.circuit.graph import graph_port_errors, parse_graph
from electrical_engineer.circuit.import_layout import Part, auto_place, build_graph, matches
from electrical_engineer.circuit.netlist import CompileError, compile_netlist
from electrical_engineer.circuit.spice_import import (
    MAX_BYTES,
    CircuitImportError,
    import_circuit,
    parse_value,
)
from electrical_engineer.engines.circuit_mna import Netlist

SAMPLES = Path(__file__).resolve().parents[1] / "fixtures" / "spice_import"


def _load(name: str) -> dict:
    return import_circuit((SAMPLES / name).read_bytes(), name)


def _same_circuit(cir: str, expected: list[tuple[str, str, str, float | None]]) -> None:
    """The compiled netlist has these parts, joined the same way, whatever its nodes are called."""
    got = {}
    for line in Netlist.parse(cir).lines:
        name, a, b, *rest = line.split()
        got[name.lower()] = (a, b, None if rest[0] == "DMOD" else float(rest[-1]))
    assert set(got) == {row[0] for row in expected}
    rename = {"0": "0"}
    for name, a, b, value in expected:
        ga, gb, gv = got[name]
        assert rename.setdefault(a, ga) == ga and rename.setdefault(b, gb) == gb, name
        assert gv == value, name
    assert len(set(rename.values())) == len(rename), "two nets were joined"


EXPECTED = {
    "rlc.cir": [("v1", "in", "0", 10), ("r1", "in", "a", 10), ("l1", "a", "out", 0.01), ("c1", "out", "0", 1e-4)],
    "divider.net": [("v1", "in", "0", 12), ("r1", "in", "out", 4700), ("r2", "out", "0", 1e6), ("r3", "out", "0", 4700)],
    "rectifier.sp": [("v1", "in", "0", 5), ("d1", "in", "out", None), ("r1", "out", "0", 1000), ("c1", "out", "0", 1e-5)],
    "rc.asc": [("v1", "in", "0", 5), ("r1", "out", "in", 4700), ("c1", "out", "0", 1e-6)],
}


@pytest.mark.parametrize("name", EXPECTED)
def test_sample_imports_as_the_same_circuit(name: str) -> None:
    out = _load(name)
    assert out["complete"] and out["runnable"] and out["issues"] == []
    assert graph_port_errors(out["graph"]) == [], "Circuit Studio refuses to run a graph with port errors"
    _same_circuit(compile_netlist(parse_graph(out["graph"])), EXPECTED[name])
    # The cleaned original is the same circuit too, so importing it again changes nothing.
    again = import_circuit(out["netlist"].encode(), "again.cir")
    _same_circuit(compile_netlist(again["graph"]), EXPECTED[name])


@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig", "latin-1", "utf-16", "utf-16-le", "utf-16-be"])
def test_schematic_encodings(encoding: str) -> None:
    text = (SAMPLES / "rc.asc").read_text(encoding="utf-8")
    assert "µ" in text
    out = import_circuit(text.encode(encoding), "rc.asc")
    _same_circuit(compile_netlist(out["graph"]), EXPECTED["rc.asc"])


def test_schematic_keeps_its_layout() -> None:
    out = _load("rc.asc")
    at = {n["id"]: n for n in out["graph"]["nodes"]}
    assert out["layout"] == "drawing"
    assert at["v1"]["x"] < at["r1"]["x"] < at["c1"]["x"] and at["r1"]["y"] < at["c1"]["y"]
    assert (at["v1"]["rot"], at["c1"]["rot"]) == (90, 90)
    assert at["r1"]["rot"] == 180, "R90 puts a resistor's first pin on the right"
    assert at["gnd1"]["y"] == at["gnd2"]["y"] > at["c1"]["y"]


@pytest.mark.parametrize(
    ("token", "value"),
    [
        ("1M", 1e-3), ("1m", 1e-3), ("1MEG", 1e6), ("2.2Meg", 2.2e6), ("1MegOhm", 1e6), ("10k", 1e4), ("4k7", 4700.0),
        ("4K7", 4700.0), ("2u2", 2.2e-6), ("4R7", 4.7), ("1Meg5", 1.5e6), ("1µ", 1e-6), ("1μF", 1e-6), ("100nF", 1e-7),
        ("10Ω", 10.0), ("10kΩ", 1e4), ("100ohm", 100.0), ("5V", 5.0), ("1e3", 1000.0), ("1.5E-3k", 1.5), (".5", 0.5),
        ("-3", -3.0), ("1T", 1e12), ("2G", 2e9), ("1f", 1e-15), ("3mil", 76.2e-6), ("10Hz", 10.0),
        ("5A", None), ("abc", None), ("", None), ("1k*2", None), ("1e999", None), ("--1", None), ("9" * 50, None),
    ],
)  # fmt: skip
def test_values(token: str, value: float | None) -> None:
    assert parse_value(token) == value


# Pin positions worked out by hand for a symbol at (100, 100). Resistor pins sit at (16,16) and (16,96)
# when upright; a voltage source's at (0,16) and (0,96).
@pytest.mark.parametrize(
    ("turn", "res", "src"),
    [
        ("R0", ((116, 116), (116, 196)), ((100, 116), (100, 196))),
        ("R90", ((84, 116), (4, 116)), ((84, 100), (4, 100))),
        ("R180", ((84, 84), (84, 4)), ((100, 84), (100, 4))),
        ("R270", ((116, 84), (196, 84)), ((116, 100), (196, 100))),
        ("M0", ((84, 116), (84, 196)), ((100, 116), (100, 196))),
        ("M90", ((116, 116), (196, 116)), ((116, 100), (196, 100))),
        ("M180", ((116, 84), (116, 4)), ((100, 84), (100, 4))),
        ("M270", ((84, 84), (4, 84)), ((84, 100), (4, 100))),
    ],
)
def test_turned_and_mirrored_symbols(turn: str, res, src) -> None:
    rows = ["Version 4", "SHEET 1 880 680"]
    # Two copies far apart, joined only by the labels placed on their pins.
    for (x, y), label in ((res[0], "top"), (res[1], "0")):
        rows.append(f"FLAG {x} {y} {label}")
    for (x, y), label in ((src[0], "top"), (src[1], "0")):
        rows.append(f"FLAG {x + 1000} {y} {label}")
    rows += [f"SYMBOL res 100 100 {turn}", "SYMATTR InstName R1", "SYMATTR Value 50"]
    rows += [f"SYMBOL voltage 1100 100 {turn}", "SYMATTR InstName V1", "SYMATTR Value 3"]
    out = import_circuit("\n".join(rows).encode(), "turn.asc")
    assert out["complete"], out["issues"]
    _same_circuit(compile_netlist(out["graph"]), [("r1", "top", "0", 50), ("v1", "top", "0", 3)])


def test_wires_join_at_ends_and_tees_but_not_where_they_cross() -> None:
    rows = [
        "Version 4",
        "WIRE 0 0 200 0",  # top rail; R1's top pin lands in its middle
        "WIRE 100 -50 100 -20",  # stops short of the rail
        "WIRE 150 -50 150 50",  # crosses the rail
        "FLAG 100 -50 loose", "FLAG 150 50 other",
        "FLAG 0 80 0", "FLAG 50 80 0", "FLAG 150 200 0",
        "SYMBOL voltage 0 -16 R0", "SYMATTR InstName V1", "SYMATTR Value 9",
        "SYMBOL res 34 -16 R0", "SYMATTR InstName R1", "SYMATTR Value 1k",
        "SYMBOL current 150 50 R0", "SYMATTR InstName I1", "SYMATTR Value 2m",
        "SYMBOL res 134 104 R0", "SYMATTR InstName R2", "SYMATTR Value 1k",
    ]  # fmt: skip
    out = import_circuit("\n".join(rows).encode(), "tee.asc")
    # I1 hangs from "other", which only crosses the rail; its lower end meets no symbol but R2's.
    assert "One end of I1" in " ".join(i["message"] for i in out["issues"])
    nets = {line.split()[0]: line.split()[1:3] for line in out["netlist"].splitlines() if line[0] in "VRI"}
    assert nets["V1"][0] == nets["R1"][0] != nets["I1"][0]
    assert nets["I1"][0] == "other"


def test_unsupported_parts_are_named_and_the_original_still_runs() -> None:
    out = _load("amplifier.cir")
    said = {i["name"]: i for i in out["issues"]}
    assert said["Q1"]["line"] == 9 and "bipolar transistor" in said["Q1"]["message"]
    assert said["VIN"]["line"] == 3 and "SINE(0 10m 1k)" in said["VIN"]["message"]
    assert not out["complete"] and out["runnable"]
    assert "Q1 c b e QN" in out["netlist"] and ".model QN NPN" in out["netlist"]
    assert ".tran 5e-06 0.005" in out["netlist"], "ngspice has no one-number .tran"
    vin = next(n for n in out["graph"]["nodes"] if n["refdes"] == "VIN")
    assert "value" not in vin, "a value Arc cannot hold is left empty, not made up"
    with pytest.raises(CompileError, match="missing value for VIN"):
        compile_netlist(parse_graph(out["graph"]))


@pytest.mark.parametrize(
    ("line", "name", "words"),
    [
        ("X1 a 0 opamp", "X1", "subcircuit"),
        ("B1 a 0 V=2*V(b)", "B1", "formula"),
        ("M1 a b 0 0 NMOS", "M1", "MOSFET"),
        ("E1 a 0 b 0 2", "E1", "voltage-controlled"),
        ("K1 L1 L2 0.9", "K1", "coupling"),
        ("S1 a 0 b 0 SW", "S1", "switch"),
        ("R1 a 0 {2*x}", "R1", "{2*x}"),
        ("R1 a 0 {missing}", "R1", "{missing}"),
        ("R1 a 0", "R1", "no value"),
        ("I1 a 0 5A", "I1", "disagree"),
        ("C1 a 0 1u Rser=2 ic=1", "C1", "Rser=2 ic=1"),
        ("V1 a 0 PWL(0 0 1m 5)", "V1", "changing source"),
        ("V1 a 0 AC 1", "V1", "AC setting"),
        ("V1 a 0 AC {x}", "V1", "AC setting"),
        ("D1 a 0 1N4148", "D1", "1N4148"),
        ("Y1 a 0 thing", "Y1", "does not know"),
    ],
)
def test_each_unsupported_line_is_reported(line: str, name: str, words: str) -> None:
    out = import_circuit(f"t\nRa a 0 1k\nRb b 0 1k\nRc a b 1k\n{line}\n.end\n".encode(), "x.cir")
    hits = [i for i in out["issues"] if i["name"] == name and i["line"] == 5]
    assert any(words in i["message"] for i in hits), out["issues"]
    assert not out["complete"]


def test_params_that_are_not_plain_numbers_are_not_guessed() -> None:
    text = "t\n.param a=2 * 3 b=1k\n.param c=5\n.param c=6\nR1 x 0 {a}\nR2 x 0 {b}\nR3 x 0 {c}\nR4 x 0 {B}\n"
    out = import_circuit(text.encode(), "p.cir")
    values = {n["refdes"]: n.get("value") for n in out["graph"]["nodes"] if n["type"] == "resistor"}
    assert values == {"R1": None, "R2": None, "R3": None, "R4": None}, "b shares a line Arc could not read fully"
    ok = import_circuit(b"t\n.param b = 1k, d={2k}\nR2 x 0 {b}\nR4 x 0 {D}\nV1 x 0 1\n", "p.cir")
    assert ok["complete"] and [n["value"] for n in ok["graph"]["nodes"][:2]] == [1000.0, 2000.0]


def test_an_unknown_symbol_is_named_and_blocks_only_what_it_must() -> None:
    text = (SAMPLES / "rc.asc").read_text(encoding="utf-8")
    text += "SYMBOL npn 600 100 M180\nSYMATTR InstName Q1\nSYMATTR Value 2N3904\n"
    out = import_circuit(text.encode(), "bjt.asc")
    assert [i["name"] for i in out["issues"]] == ["Q1"] and "npn" in out["issues"][0]["message"]
    assert out["graph"] and not out["complete"] and not out["runnable"]


def test_arcs_own_netlist_comes_back_whole() -> None:
    first = _load("rlc.cir")["graph"]
    cir = compile_netlist(first, step_sources=True)
    assert "PULSE(0 10.0" in cir
    out = import_circuit(cir.encode(), "download.cir")
    assert out["complete"]
    _same_circuit(compile_netlist(out["graph"]), EXPECTED["rlc.cir"])


def test_a_circuit_too_big_to_draw_keeps_its_netlist() -> None:
    rows = ["ladder", "V1 n0 0 1"] + [f"R{i} n{i} n{i + 1} 1k\nC{i} n{i + 1} 0 1n" for i in range(12)]
    out = import_circuit("\n".join(rows).encode(), "ladder.cir")
    assert out["graph"] is None and out["runnable"] and "16 parts" in out["issues"][0]["message"]


def test_generated_layouts_always_match_the_netlist() -> None:
    """300 random circuits, including parallel, bridging, shorted and floating parts."""
    rng = random.Random(7)
    kinds = [("r", "resistor"), ("c", "capacitor"), ("v", "source_v"), ("d", "diode")]
    for _ in range(300):
        nets = ["0", *"abcdef"[: rng.randint(1, 6)]]
        parts = []
        for i in range(rng.randint(1, 9)):
            letter, kind = rng.choice(kinds)
            nodes = (rng.choice(nets), rng.choice(nets))
            parts.append(Part(f"{letter}{i}", kind, "", nodes, 1.0, i, id=f"{letter}{i}"))
        wires, ground = auto_place(parts)
        graph = build_graph(parts, wires, [], {}, star_ground=ground)
        assert matches(graph, parts), parts
        ends = [e[k] for e in graph["edges"] for k in ("from", "to") if not e[k].startswith("gnd")]
        assert len(ends) == len(set(ends)), "a port may hold one wire"


# --- untrusted files ------------------------------------------------------------------------------


def test_commands_and_file_reads_never_reach_the_netlist(tmp_path: Path) -> None:
    secret = tmp_path / "secret.lib"
    secret.write_text(".model QN NPN(Bf=99)\nRleak a 0 1\n", encoding="utf-8")
    text = f"""title
V1 a 0 5
R1 a 0 1k
.include "{secret}"
.inc /etc/passwd
.lib {secret}
.shell calc.exe
.control
shell touch pwned
.endc
*#shell touch pwned
+ shell touch pwned
.sh
+ ell touch pwned
.exec touch pwned
.model dp d_process(process_file="calc.exe")
A1 [a] [b] dp
V2 b 0 PWL file="/etc/passwd"
V3 b 0 wavefile=C:\\x.wav chan=0
.save all
.options reltol=1e-4
.end
.shell after
"""
    out = import_circuit(text.encode(), "evil.cir")
    body = out["netlist"].lower()
    for word in ("shell", "control", "include", ".lib", "passwd", "secret", "file", "calc", "pwned", "d_process", "rleak", ".sh", "*#"):
        assert word not in body, word
    assert ".options reltol=1e-4" in body
    assert not out["runnable"], "parts were refused, so this is no longer the original circuit"
    named = {n["name"] for n in out["notes"]}
    assert {".include", ".inc", ".lib", ".shell", ".control", ".exec", "A1", "V2", "V3", ".end"} <= named
    assert all(line == "* Imported by Arc from evil.cir" or line[0] in "VR." for line in out["netlist"].splitlines())


def test_a_schematic_cannot_smuggle_commands() -> None:
    text = (SAMPLES / "rc.asc").read_text(encoding="utf-8").replace("SYMATTR Value 5", "SYMATTR Value 5\\n.shell calc")
    text += "TEXT 0 0 Left 2 !.control\\nshell calc\\n.endc\\n.include C:\\\\secret.lib\n"
    out = import_circuit(text.encode(), "evil.asc")
    assert not any(w in out["netlist"].lower() for w in ("shell", "secret", "control"))
    assert not out["runnable"] and any(i["name"] == "V1" for i in out["issues"])


def test_the_file_name_cannot_add_lines() -> None:
    out = import_circuit(b"t\nV1 a 0 1\nR1 a 0 1\n", "a\n.shell x\n.cir")
    assert out["netlist"].splitlines()[0].startswith("* ") and out["netlist"].splitlines()[1].startswith("V1")


@pytest.mark.parametrize(
    ("data", "name", "words"),
    [
        (b"x" * (MAX_BYTES + 1), "big.cir", "larger than 1 MB"),
        (b"t\n" + b"R1 a 0 1k\n" * 5000, "many.cir", "too many"),
        (b"MZ\x90\x01\x02\x03", "prog.cir", "not a text file"),
        (b"", "empty.cir", "no parts"),
        (b"just a title\n", "title.net", "no parts"),
        (b"hello", "a.asc", "not an LTspice schematic"),
        (b"Version 4\nWIRE 1 2 3 x\n", "a.asc", "Line 2"),
        (b"Version 4\nWIRE 1 2 3 99999999999\n", "a.asc", "Line 2"),
        (b"Version 4\n" + b"WIRE 0 0 1 1\n" * 1001, "a.asc", "too many"),
        (b"x", "a.exe", "Arc imports"),
        (b"x", "", "Arc imports"),
    ],
    # Without short ids pytest names the test after the 1 MB input, which Windows cannot hold in a variable.
    ids=range(11),
)
def test_unusable_files_are_refused_in_plain_words(data: bytes, name: str, words: str) -> None:
    with pytest.raises(CircuitImportError, match=words):
        import_circuit(data, name)


def test_awkward_input_is_quick_and_never_raises_anything_else() -> None:
    rng = random.Random(3)
    alphabet = "RCLVDQXE.+*;$ {}'\"=()\\\n\t0123456789kmuMEGabcparam\u00b5"
    started = time.monotonic()
    texts = ["t\n" + "".join(rng.choice(alphabet) for _ in range(400)) for _ in range(300)]
    texts += ["t\nR1 a 0 " + "9" * 300_000, "t\nV1 a 0 " + "ac " * 100_000, "t\n.param " + "a=" * 200_000]
    texts += ["t\nR1 a 0 1k" + "\n+ x=1" * 50_000, "t\nR1 a 0 " + "{" * 300_000, "t\nV1 a 0 " + " " * 300_000 + "x"]
    for text in texts:
        for name in ("f.cir", "f.asc"):
            body = text if name == "f.cir" else "Version 4\n" + text
            try:
                import_circuit(body.encode(), name)
            except CircuitImportError:
                pass
    assert time.monotonic() - started < 30


def test_a_crowded_schematic_is_quick() -> None:
    rows = ["Version 4"] + [f"WIRE {16 * i} 0 {16 * i + 160} 0" for i in range(1000)]
    rows += [f"SYMBOL res {16 * i} 0 R0\nSYMATTR InstName R{i}\nSYMATTR Value 1k" for i in range(300)]
    started = time.monotonic()
    import_circuit("\n".join(rows).encode(), "crowded.asc")
    assert time.monotonic() - started < 10
