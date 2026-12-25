"""Compile an allowlisted circuit graph to a SPICE netlist. Does not simulate."""

from __future__ import annotations

import math
import re
from typing import Any


class CompileError(ValueError):
    pass


# SPICE reads a part's type from the first letter of its name, so the type alone decides that letter.
_LETTER = {
    "resistor": "R",
    "capacitor": "C",
    "inductor": "L",
    "source_v": "V",
    "source_i": "I",
    "switch": "R",
    "diode": "D",
    "vcvs": "E",
    "opamp": "E",
    "mutual": "K",
}


def element_names(graph: dict[str, Any]) -> dict[str, str]:
    """SPICE name of every part, by part id: its type's letter and its cleaned id, never the student's label."""
    names: dict[str, str] = {}
    taken: set[str] = set()
    for node in graph.get("nodes") or []:
        letter = _LETTER.get(str(node.get("type")))
        if letter is None:
            continue
        nid = re.sub(r"[^A-Za-z0-9_]", "", str(node["id"]))[:24] or "x"
        # "r1" is already a resistor's name. A switch s1 becomes RS1.
        base = letter + (nid[1:] if nid[0].upper() == letter and len(nid) > 1 else nid[0].upper() + nid[1:])
        name, n = base, 2
        while name.lower() in taken:
            name, n = f"{base}_{n}", n + 1
        taken.add(name.lower())
        names[str(node["id"])] = name
    return names


def port_nodes(graph: dict[str, Any]) -> dict[str, int]:
    """SPICE node number of every port (``"r1.n2"``). Ground is 0; the rest count up in drawing order."""
    parent: dict[str, str] = {}

    def find(x: str) -> str:
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    nodes = list(graph.get("nodes") or [])
    for edge in graph.get("edges") or []:
        parent[find(str(edge["from"]))] = find(str(edge["to"]))
    ports: list[str] = []
    junction_ports: list[str] = []
    ground_roots = set()
    for node in nodes:
        nid, kind = str(node["id"]), node.get("type")
        if kind == "junction":
            arms = [f"{nid}.{p}" for p in ("n", "e", "s", "w")]
            for other in arms[1:]:
                parent[find(arms[0])] = find(other)
            junction_ports += arms
        elif kind == "ground":
            junction_ports.append(f"{nid}.n1")
        else:
            ports += [f"{nid}.n1", f"{nid}.n2"]
            ports += [str(node[k]) for k in ("ctrl_p", "ctrl_n") if node.get(k)]
    for node in nodes:
        if node.get("type") == "ground":
            ground_roots.add(find(f"{node['id']}.n1"))
    numbers: dict[str, int] = dict.fromkeys(ground_roots, 0)
    out: dict[str, int] = {}
    for port in ports + junction_ports:
        root = find(port)
        if root not in numbers:
            numbers[root] = max(numbers.values(), default=0) + 1
        out[port] = numbers[root]
    return out


_VALUE = re.compile(
    r"([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([Mm][Ee][Gg]|[TGkKmunp\u00b5\u03bcf])?(?:ohms?|[\u03a9\u2126FHVA])?",
)
_SCALE = {"T": 1e12, "G": 1e9, "meg": 1e6, "Meg": 1e6, "MEG": 1e6, "k": 1e3, "K": 1e3, "m": 1e-3, "n": 1e-9, "p": 1e-12, "f": 1e-15}
_SCALE |= dict.fromkeys("u\u00b5\u03bc", 1e-6)


def part_value(node: dict[str, Any]) -> float | int:
    """A part's value as a plain number. Accepts ``4.7k`` or ``100uF``; anything else is an error."""
    val, ref = node.get("value"), _label(node)
    if val is None or val == "":
        raise CompileError(f"missing value for {ref}")
    if isinstance(val, str):
        m = _VALUE.fullmatch(val.strip())
        if not m:
            raise CompileError(f"the value of {ref} is not a number")
        suf = m[2] or ""
        scale = 1e6 if suf.lower() == "meg" else _SCALE.get(suf, 1.0)
        val = float(m[1]) * scale
    if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
        raise CompileError(f"the value of {ref} is not a number")
    return val


def _label(node: dict[str, Any]) -> str:
    """The student's label, safe to show on one line."""
    return re.sub(r"[^\w .()/-]", "", str(node.get("refdes") or node["id"]).replace("\n", " "))[:40].strip()


def compile_netlist(graph: dict[str, Any], *, step_sources: bool = False, ac_sources: bool = False) -> str:
    """The drawing as a netlist. ``step_sources``: they switch on at t = 0. ``ac_sources``: they have an AC size."""
    nodes = list(graph.get("nodes") or [])
    if not any(n.get("type") == "ground" for n in nodes):
        raise CompileError("missing ground")
    numbers = port_nodes(graph)
    names = element_names(graph)
    # A mutual inductance names two inductors by label or id.
    inductors = {
        str(key).lower(): names[str(n["id"])]
        for n in nodes
        if n.get("type") == "inductor"
        for key in (n["id"], n.get("refdes") or n["id"])
    }

    lines = ["* arc.circuit.v1"]
    diode = False
    for node in nodes:
        kind = node.get("type")
        if kind in {"ground", "junction"}:
            continue
        nid = str(node["id"])
        if nid not in names:
            raise CompileError(f"unknown type {kind}")
        name, label = names[nid], _label(node)
        n1, n2 = numbers[f"{nid}.n1"], numbers[f"{nid}.n2"]
        if label and label.lower() != name.lower():
            lines.append(f"* {name} is {label}")
        if kind in {"source_v", "source_i"}:
            val = part_value(node)
            if step_sources:
                # On at t = 0, with a width no run outlasts.
                lines.append(f"{name} {n1} {n2} PULSE(0 {float(val)} 0 1n 1n 1e9)")
            else:
                lines.append(f"{name} {n1} {n2} DC {val}" + (f" AC {val}" if ac_sources else ""))
        elif kind == "switch":
            lines.append(f"{name} {n1} {n2} {1e-3 if part_value(node) >= 0.5 else 1e9}")
        elif kind == "diode":
            lines.append(f"{name} {n1} {n2} DMOD")
            diode = True
        elif kind in {"vcvs", "opamp"}:
            gain = 1e5 if kind == "opamp" else float(part_value(node))
            cp = numbers[str(node.get("ctrl_p") or f"{nid}.n1")]
            cn = numbers[str(node.get("ctrl_n") or f"{nid}.n2")]
            lines.append(f"{name} {n1} {n2} {cp} {cn} {gain}")
        elif kind == "mutual":
            pair = [inductors.get(w.lower()) for w in str(node.get("pair") or "L1 L2").split()]
            if len(pair) != 2 or None in pair:
                raise CompileError(f"{label} needs the names of two inductors")
            k = part_value(node) if node.get("value") is not None else 0.9
            lines.append(f"{name} {pair[0]} {pair[1]} {k}")
        else:
            lines.append(f"{name} {n1} {n2} {part_value(node)}")
    if diode:
        lines.append(".model DMOD D(Is=1e-14 N=1)")
    lines.append(".end")
    return "\n".join(lines) + "\n"
