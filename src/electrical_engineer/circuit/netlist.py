"""Compile an allowlisted circuit graph to a SPICE netlist. Does not simulate."""

from __future__ import annotations

from typing import Any

from electrical_engineer.engines.spice_input import SpiceInputError, check_part


class CompileError(ValueError):
    pass


def compile_netlist(graph: dict[str, Any], *, step_sources: bool = False) -> str:
    nodes = list(graph.get("nodes") or [])
    edges = list(graph.get("edges") or [])
    if not any(n.get("type") == "ground" for n in nodes):
        raise CompileError("missing ground")
    parent: dict[str, str] = {}

    def find(x: str) -> str:
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: str, b: str) -> None:
        ra, rb = find(a), find(b)
        parent[ra] = rb

    for edge in edges:
        union(str(edge["from"]), str(edge["to"]))
    for node in nodes:
        if node.get("type") == "junction":
            jid = str(node["id"])
            ports = [f"{jid}.{p}" for p in ("n", "e", "s", "w")]
            for other in ports[1:]:
                union(ports[0], other)

    ground_roots = set()
    for node in nodes:
        if node.get("type") == "ground":
            ground_roots.add(find(f"{node['id']}.n1"))

    spice_of: dict[str, int] = {}
    next_id = 1

    def spice(port: str) -> int:
        nonlocal next_id
        root = find(port)
        if root in ground_roots:
            return 0
        if root not in spice_of:
            spice_of[root] = next_id
            next_id += 1
        return spice_of[root]

    lines = ["* arc.circuit.v1"]
    diode = False
    for node in nodes:
        kind = node.get("type")
        if kind in {"ground", "junction"}:
            continue
        try:
            node = check_part(node)
        except SpiceInputError as exc:
            raise CompileError(str(exc)) from exc
        n1 = spice(f"{node['id']}.n1")
        n2 = spice(f"{node['id']}.n2")
        ref = str(node.get("refdes") or node["id"])
        val = node.get("value")
        if val is None and kind not in {"diode", "opamp", "mutual"}:
            raise CompileError(f"missing value for {ref}")
        if kind == "source_v":
            if step_sources:
                v = float(val)
                # PULSE(V1 V2 TD TR TF PW) — PW must outlast the tran window or the
                # step collapses to ~0 and waveforms look empty.
                lines.append(f"{ref} {n1} {n2} PULSE(0 {v} 0 1n 1n 1)")
            else:
                lines.append(f"{ref} {n1} {n2} DC {val}")
        elif kind == "source_i":
            lines.append(f"{ref} {n1} {n2} DC {val}")
        elif kind == "switch":
            closed = float(val) >= 0.5
            lines.append(f"R{ref} {n1} {n2} {1e-3 if closed else 1e9}")
        elif kind == "diode":
            lines.append(f"D{ref} {n1} {n2} DMOD")
            diode = True
        elif kind in {"vcvs", "opamp"}:
            gain = 1e5 if kind == "opamp" else float(val)
            cp = spice(str(node.get("ctrl_p") or f"{node['id']}.n1"))
            cn = spice(str(node.get("ctrl_n") or f"{node['id']}.n2"))
            lines.append(f"E{ref} {n1} {n2} {cp} {cn} {gain}")
        elif kind == "mutual":
            pair = str(node.get("pair") or "L1 L2")
            lines.append(f"K{ref} {pair} {val if val is not None else 0.9}")
        elif kind in {"resistor", "capacitor", "inductor"}:
            lines.append(f"{ref} {n1} {n2} {val}")
        else:
            raise CompileError(f"unknown type {kind}")
    if diode:
        lines.append(".model DMOD D(Is=1e-14 N=1)")
    lines.append(".end")
    return "\n".join(lines) + "\n"
