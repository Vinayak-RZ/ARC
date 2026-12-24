"""From a drawing to a netlist: names, values, node numbers, and which circuits are one loop."""

from __future__ import annotations

import copy

import pytest

from electrical_engineer.circuit.graph import (
    divider_graph,
    graph_port_errors,
    parse_graph,
    probe_for_capacitor,
    rc_lowpass_graph,
    series_rlc_graph,
    series_rlc_params_from_graph,
)
from electrical_engineer.circuit.netlist import (
    CompileError,
    compile_netlist,
    element_names,
    port_nodes,
)


def part_lines(cir: str) -> list[str]:
    return [ln for ln in cir.splitlines() if ln and ln[0] not in "*."]


def edited(graph: dict, node_id: str, **changes) -> dict:
    out = copy.deepcopy(graph)
    next(n for n in out["nodes"] if n["id"] == node_id).update(changes)
    return parse_graph(out)


@pytest.mark.parametrize("label", ["Load", "C1", "Vout", "10k", "", "R 2"])
def test_a_label_never_changes_what_the_part_is(label) -> None:
    cir = compile_netlist(edited(divider_graph(), "r2", refdes=label))
    assert part_lines(cir) == ["Vin 1 0 DC 10", "R1 1 2 1000", "R2 2 0 1000"]


def test_the_label_is_kept_for_the_reader() -> None:
    assert "* R2 is Load" in compile_netlist(edited(divider_graph(), "r2", refdes="Load"))


def test_changing_the_type_changes_the_line() -> None:
    cir = compile_netlist(edited(divider_graph(), "r1", type="capacitor", value=1e-6))
    assert "CR1 1 2 1e-06" in part_lines(cir)
    assert not any(ln.startswith("R1 ") for ln in part_lines(cir))


def test_a_label_or_id_stays_on_its_own_line() -> None:
    graph = edited(divider_graph(), "r2", refdes="Load\nR9 2 0 1", id="r2\nR8 2 0 1")
    graph["edges"] = [
        {**e, **{k: e[k].replace("r2.", "r2\nR8 2 0 1.") for k in ("from", "to")}} for e in graph["edges"]
    ]
    cir = compile_netlist(graph)
    assert len(part_lines(cir)) == 3
    assert len(cir.splitlines()) == len(compile_netlist(edited(divider_graph(), "r2", refdes="Load")).splitlines())


def test_ids_that_clean_to_the_same_name_stay_apart() -> None:
    nodes = [{"id": i, "type": "resistor", "value": 1} for i in ("a-b", "ab", "A.B")]
    assert len({n.lower() for n in element_names({"nodes": nodes}).values()}) == 3


@pytest.mark.parametrize("value", ["1k\nR9 1 0 1", "abc", "1M", float("nan"), float("inf"), True, None, ""])
def test_a_value_must_be_one_number(value) -> None:
    with pytest.raises(CompileError, match="R1"):
        compile_netlist(edited(divider_graph(), "r1", value=value))


@pytest.mark.parametrize(("value", "written"), [("4.7k", 4700.0), ("1meg", 1e6), ("47 ohm", 47.0), (330, 330)])
def test_values_with_units_are_read(value, written) -> None:
    assert f"R1 1 2 {written}" in part_lines(compile_netlist(edited(divider_graph(), "r1", value=value)))


def test_mutual_inductance_follows_the_inductors_names() -> None:
    graph = divider_graph()
    graph["nodes"][1] |= {"type": "inductor", "refdes": "Primary"}
    graph["nodes"][2] |= {"type": "inductor", "refdes": "Secondary"}
    graph["nodes"].append({"id": "k1", "type": "mutual", "value": 0.5, "pair": "Primary Secondary"})
    assert "K1 LR1 LR2 0.5" in part_lines(compile_netlist(parse_graph(graph)))
    graph["nodes"][-1]["pair"] = "Primary L9"
    with pytest.raises(CompileError, match="two inductors"):
        compile_netlist(parse_graph(graph))


def test_probe_and_netlist_number_nodes_the_same_way() -> None:
    """A junction drawn before the parts must not shift the probe onto another node."""
    graph = rc_lowpass_graph()
    graph["nodes"].insert(0, {"id": "j1", "type": "junction"})
    graph["edges"][1:2] = [
        {"id": "e2", "from": "r1.n2", "to": "j1.w"},
        {"id": "e9", "from": "j1.e", "to": "c1.n1"},
    ]
    parsed = parse_graph(graph)
    assert "C1 2 0 1e-06" in part_lines(compile_netlist(parsed))
    assert probe_for_capacitor(parsed) == "v(2)" == f"v({port_nodes(parsed)['j1.n']})"


def test_capacitor_voltage_is_across_the_capacitor() -> None:
    high_pass = rc_lowpass_graph()
    for e in high_pass["edges"]:
        for k in ("from", "to"):
            e[k] = {"r1.": "c1.", "c1.": "r1."}.get(e[k][:3], e[k][:3]) + e[k][3:]
    assert probe_for_capacitor(high_pass) == "v(1,2)"
    turned = rc_lowpass_graph()
    for e in turned["edges"]:
        for k in ("from", "to"):
            e[k] = {"c1.n1": "c1.n2", "c1.n2": "c1.n1"}.get(e[k], e[k])
    assert probe_for_capacitor(turned) == "v(2)"
