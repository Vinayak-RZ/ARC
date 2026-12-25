"""Which netlists, values and probes Arc accepts; every netlist Arc ships passes."""

from __future__ import annotations

from pathlib import Path

import pytest

from electrical_engineer.circuit.graph import divider_graph
from electrical_engineer.circuit.netlist import CompileError, compile_netlist
from electrical_engineer.engines import spice_runner
from electrical_engineer.engines.spice_input import (
    SpiceInputError,
    check_probe,
    clean_deck,
    parse_value,
)

ROOT = Path(__file__).resolve().parents[2]
OK = "* t\nV1 1 0 DC 5\nR1 1 2 1k\nR2 2 0 1k\n"


@pytest.mark.parametrize(
    "line",
    [
        ".control\nop\n.endc",
        ".CONTROL",
        " .control",
        ".include x.lib",
        ".inc x.lib",
        ".lib 'x' tt",
        ".exec x",
        "shell echo canary",
        "Shell a b c d",
        "source a b c",
        "R3 1 2 1k$x",
        "R3 1 2 1k ; x\n.control",
        ".control ; x",
        "R3 1 2 `x`",
        'V3 3 0 PWL(FILE="x")',
        "V3 3 0 PWL file=x",
        ".model m filesource(file=x)",
        "A1 1 2 m",
        "N1 1 2 m",
        "* a\r.control",
        "* a\x0b.control",
        "* a\u2028.control",
        "R3 1 2 1k\x00",
        "+ .control\n.control",
        "D1 1 0 M\n.model M numd\n+ output rootf=x",
        ".mod\n+el M numd",
        ".model\n+ M D(is=1\n+ x=2)",
        ".model M D(is={1})",
        ".model M D(is=1) output",
        ".model M D(is=//host/x)",
        "R3 1 2 //host/x\n.control",
        "V3 3 0 PWL(0 a//b)",
        ".options sourcepath=x",
        ".func f(x) {x}",
        "B1 3 0 V=v(1)>1 ? 1 : 0",
        ".probe x wavefile=y",
    ],
)
def test_deck_refuses(line: str, tmp_path: Path, monkeypatch) -> None:
    with pytest.raises(SpiceInputError):
        clean_deck(OK + line + "\n.end\n")
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: pytest.fail("reached ngspice"))
    out = spice_runner.run_spice_netlist(OK + line + "\n.end\n", tmp_path, {"probe": "v(2)"})
    assert out["ok"] is False and out["unchecked"] is True and "netlist" in out["error"]
    assert not list(tmp_path.iterdir())


def test_decks_students_write_pass() -> None:
    clean_deck(
        OK + "Q1 c b e QN\n.model QN NPN(BF=100 IS=1e-14)\nV2 3 0 SIN(0 1 1k) AC 1\nB1 4 0 V=V(1)*2\n"
        "+ + 1\nE1 5 0 1 2 1e5\n.param r={2*3}\n.tran 1u 1m uic\n.ic v(2)=0\n.meas tran p max v(2)\n"
        "* µ and ; are fine in a comment\n.op\n.end\n"
    )


def test_every_shipped_netlist_passes() -> None:
    decks = [p for d in ("eval", "artifacts", "tests", "skills") for p in (ROOT / d).rglob("*.cir")]
    assert len(decks) > 20
    for p in decks:
        text = p.read_text(encoding="utf-8")
        kept = [line.split(";")[0] for line in text.splitlines() if line.strip() and not line.startswith("*")]
        joined = " ".join(line.removeprefix("+") for line in kept)  # Arc also drops end-of-line comments
        assert clean_deck(text).split() == joined.split(), p


def test_comments_are_stripped_and_the_rest_is_still_checked() -> None:
    assert clean_deck(
        "* title µ\n*#shell echo x\n* # shell\n*ng_script\n*\x07\n; all comment\n$ too\n// too\n"
        "R1 1 2 1k ; load: 5 %, \"file\" .control\nR2 2 0 1k $ x\nR3 2 0 1k // x\n+ ; more\nB1 3 0 V=v(1)/2;x\n.end;x\n"
    ) == "R1 1 2 1k\nR2 2 0 1k\nR3 2 0 1k\nB1 3 0 V=v(1)/2\n.end\n"


def test_long_lines_are_joined_before_they_are_checked() -> None:
    text = (
        "Q1 c b e QN\n* note\n+ area=2 ; big\n.model QN NPN(Bf=200\n+ Is=1e-14 mfg=Acme Vceo=40 type=silicon)\n"
        "C1 1 0 4.7µF\nR9 1 0 1kΩ\nRf profile file 1k\n.options plotwinsize=0 numdgt=7\n.backanno\n.end\n.control\nx\n"
    )
    assert clean_deck(text) == (
        "Q1 c b e QN area=2\n.model QN NPN(Bf=200 Is=1e-14)\n"
        "C1 1 0 4.7uF\nR9 1 0 1k\nRf profile file 1k\n.options plotwinsize=0 numdgt=7\n.end\n"
    )


def test_a_refusal_names_the_line() -> None:
    with pytest.raises(SpiceInputError, match=r"Line 3 .*'\.func f\(x\) \{x\}'.*does not use \.func lines"):
        clean_deck("* t\nR1 1 0 1\n.func f(x) {x}\n")
    with pytest.raises(SpiceInputError, match=r"Line 1 .*cannot read '\?'"):
        clean_deck("B1 3 0 V=v(1)>1 ? 1 : 0\n")


@pytest.mark.parametrize(
    "text,value",
    [("4.7µF", 4.7e-6), ("4.7μF", 4.7e-6), ("4.7uF", 4.7e-6), ("1kΩ", 1e3), ("1k\u2126", 1e3), ("2.2Meg", 2.2e6), ("10mH", 0.01), ("5V", 5), ("-3", -3), ("1M", 1e-3), ("4k7", None), ("", None), ("x", None)],
)
def test_parse_value(text: str, value: float | None) -> None:
    assert parse_value(text) == value


@pytest.mark.parametrize("probe", ["v(1)", "V(out)", "v(1,2)", "i(v1)", "mag(v(2))", "db(v(2))", "vdb(2)", "l1#branch"])
def test_probe_accepts(probe: str) -> None:
    check_probe(probe)


@pytest.mark.parametrize("probe", ["", "v(1)\n", "v(1)\nshell x", "v(1);shell x", "v(1) > f", "shell", "all", "v(`x`)", "v(1) v(2)"])
def test_probe_refuses(probe: str) -> None:
    with pytest.raises(SpiceInputError):
        check_probe(probe)


@pytest.mark.parametrize("value", [1000, 4.7e-6, "1k", "4.7uF", "4.7µF", "1kΩ", "2.2Meg", "1e-6", "100ohm", ".5", "-3"])
def test_part_value_accepts(value) -> None:
    graph = divider_graph()
    graph["nodes"][1]["value"] = value
    number = parse_value(value) if isinstance(value, str) else value
    assert f"R1 1 2 {number}\n" in compile_netlist(graph)


@pytest.mark.parametrize(
    "field,text",
    [
        ("value", "1k\n.control"),
        ("value", "1k ; x"),
        ("value", "x"),
        ("value", "4k7"),
        ("value", float("inf")),
    ],
)
def test_part_refuses(field: str, text) -> None:
    graph = divider_graph()
    graph["nodes"][1][field] = text
    with pytest.raises(CompileError):
        compile_netlist(graph)


@pytest.mark.parametrize(
    "text",
    ["R1 1 2 1k\nR9", ".include", "shell", "*#shell"],
)
def test_part_labels_never_inject_elements(text: str) -> None:
    """Student labels are comments only; SPICE names come from part ids, not refdes text."""
    graph = divider_graph()
    graph["nodes"][1]["refdes"] = text
    deck = compile_netlist(graph)
    body = [line for line in deck.splitlines() if line and not line.startswith("*") and line != ".end"]
    assert body == ["Vin 1 0 DC 10", "R1 1 2 1000", "R2 2 0 1000"]


def test_part_id_and_mutual_pair_refuse() -> None:
    graph = divider_graph()
    graph["nodes"][1] = {"id": "r1\n.control", "type": "resistor", "value": 1}
    deck = compile_netlist(graph)
    assert all(line == ".end" or not line.startswith(".") for line in deck.splitlines())
    graph["nodes"][1] = {"id": "k1", "type": "mutual", "refdes": "1", "pair": "L1 L2\n.control", "value": 0.9}
    with pytest.raises(CompileError):
        compile_netlist(graph)
