"""Build named sandbox traces from ngspice vectors + circuit graph."""

from __future__ import annotations

from typing import Any

from electrical_engineer.circuit.netlist import CompileError, element_names, part_value, port_nodes


def _vec(vectors: dict[str, list], key: str) -> list[list[float]]:
    return list(vectors.get(key.lower()) or vectors.get(key) or [])


def _diff_series(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    by_t = {t: v for t, v in b}
    out: list[list[float]] = []
    for t, va in a:
        if t in by_t:
            out.append([t, va - by_t[t]])
    return out


def extract_sandbox_traces(
    parsed: dict[str, Any],
    vectors: dict[str, Any],
    *,
    cap_probe: str | None,
) -> list[dict[str, Any]]:
    """Named traces for the Circuit Studio dock."""
    at = port_nodes(parsed)
    names = element_names(parsed)
    times = next(iter(vectors.values()), [])
    traces: list[dict[str, Any]] = []

    def across(nid: str) -> list[list[float]]:
        """Voltage from the part's first end to its second."""
        a, b = (
            _vec(vectors, f"v({n})") if n else [[t, 0.0] for t, _ in times]
            for n in (at[f"{nid}.n1"], at[f"{nid}.n2"])
        )
        return _diff_series(a, b)

    def add(trace_id: str, label: str, points: list[list[float]], *, unit: str = "V", shown: bool = False) -> None:
        if points:
            kind = "voltage" if unit == "V" else "current"
            traces.append(
                {
                    "id": trace_id,
                    "label": label,
                    "kind": kind,
                    "unit": unit,
                    "defaultVisible": shown,
                    "points": points,
                }
            )

    cap = next((n for n in parsed.get("nodes") or [] if n.get("type") == "capacitor"), None)
    if cap:
        nid = str(cap["id"])
        points = across(nid)
        if at[f"{nid}.n1"] == 0:
            points = [[t, -v] for t, v in points]  # read from the grounded end, as the probe is
        add("vc", "V(c)", points, shown=True)
    elif cap_probe:
        add("probe", cap_probe.replace("v(", "V("), _vec(vectors, cap_probe.replace(" ", "")), shown=True)
    if cap or cap_probe != "v(1)":
        add("v1", "V(1)", _vec(vectors, "v(1)"))

    for node in parsed.get("nodes") or []:
        nid = str(node["id"])
        label = f"I({str(node.get('refdes') or nid).upper()})"
        if node.get("type") == "resistor":
            try:
                ohms = float(part_value(node))
            except CompileError:
                continue
            if ohms:
                add(f"i_{nid}", label, [[t, v / ohms] for t, v in across(nid)], unit="A")
        elif node.get("type") == "inductor":
            add(f"i_{nid}", label, _vec(vectors, f"{names[nid]}#branch"), unit="A")
    return traces
