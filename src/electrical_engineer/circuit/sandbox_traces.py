"""Build named sandbox traces from ngspice vectors + circuit graph."""

from __future__ import annotations

from typing import Any


def _spice_node_map(parsed: dict[str, Any]) -> dict[str, int]:
    parent: dict[str, str] = {}

    def find(x: str) -> str:
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: str, b: str) -> None:
        parent[find(a)] = find(b)

    for edge in parsed.get("edges") or []:
        union(str(edge["from"]), str(edge["to"]))
    for node in parsed.get("nodes") or []:
        if node.get("type") == "junction":
            jid = str(node["id"])
            ports = [f"{jid}.{p}" for p in ("n", "e", "s", "w")]
            for other in ports[1:]:
                union(ports[0], other)

    ground_roots: set[str] = set()
    for node in parsed.get("nodes") or []:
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

    port_to_n: dict[str, int] = {}
    for node in parsed.get("nodes") or []:
        nid = str(node["id"])
        kind = node.get("type")
        if kind == "junction":
            for p in "nesw":
                port_to_n[f"{nid}.{p}"] = spice(f"{nid}.{p}")
        else:
            port_to_n[f"{nid}.n1"] = spice(f"{nid}.n1")
            if kind != "ground":
                port_to_n[f"{nid}.n2"] = spice(f"{nid}.n2")
    return port_to_n


def _vec(vectors: dict[str, list], key: str) -> list[list[float]]:
    return list(vectors.get(key.lower()) or vectors.get(key) or [])


def _diff_series(a: list[list[float]], b: list[list[float]], scale: float = 1.0) -> list[list[float]]:
    by_t = {t: v for t, v in b}
    out: list[list[float]] = []
    for t, va in a:
        if t in by_t:
            out.append([t, (va - by_t[t]) * scale])
    return out


def extract_sandbox_traces(
    parsed: dict[str, Any],
    vectors: dict[str, Any],
    *,
    cap_probe: str | None,
) -> list[dict[str, Any]]:
    """Named traces for the Circuit Studio dock."""
    port_map = _spice_node_map(parsed)
    traces: list[dict[str, Any]] = []

    caps = [n for n in parsed.get("nodes") or [] if n.get("type") == "capacitor"]
    if caps:
        c = caps[0]
        n1 = port_map.get(f"{c['id']}.n1", 0)
        n2 = port_map.get(f"{c['id']}.n2", 0)
        if n2 == 0:
            pts = _vec(vectors, f"v({n1})")
        else:
            pts = _diff_series(_vec(vectors, f"v({n1})"), _vec(vectors, f"v({n2})"))
        if not pts and cap_probe:
            pts = _vec(vectors, cap_probe.replace(" ", ""))
        if pts:
            traces.append(
                {
                    "id": "vc",
                    "label": "V(c)",
                    "kind": "voltage",
                    "unit": "V",
                    "defaultVisible": True,
                    "points": pts,
                }
            )

    v1 = _vec(vectors, "v(1)")
    if v1:
        traces.append(
            {
                "id": "v1",
                "label": "V(1)",
                "kind": "voltage",
                "unit": "V",
                "defaultVisible": False,
                "points": v1,
            }
        )

    for node in parsed.get("nodes") or []:
        kind = node.get("type")
        ref = str(node.get("refdes") or node.get("id") or "").upper()
        nid = str(node["id"])
        if kind == "resistor":
            n1 = port_map.get(f"{nid}.n1", 0)
            n2 = port_map.get(f"{nid}.n2", 0)
            r = float(node.get("value") or 1.0) or 1.0
            va = _vec(vectors, f"v({n1})") if n1 else [[t, 0.0] for t, _ in (_vec(vectors, f"v({n2})") or [])]
            vb = _vec(vectors, f"v({n2})") if n2 else [[t, 0.0] for t, _ in va]
            pts = _diff_series(va, vb, scale=1.0 / r)
            if pts:
                traces.append(
                    {
                        "id": f"i_{nid}",
                        "label": f"I({ref})",
                        "kind": "current",
                        "unit": "A",
                        "defaultVisible": False,
                        "points": pts,
                    }
                )
        elif kind == "inductor":
            branch = _vec(vectors, f"{nid}#branch") or _vec(vectors, f"{ref.lower()}#branch")
            if not branch:
                # Single-loop series RLC: inductor current ≈ −source branch
                for src in parsed.get("nodes") or []:
                    if src.get("type") == "source_v":
                        sb = _vec(vectors, f"{src['id']}#branch") or _vec(
                            vectors, f"{str(src.get('refdes') or '').lower()}#branch"
                        )
                        if sb:
                            branch = [[t, -v] for t, v in sb]
                        break
            if branch:
                traces.append(
                    {
                        "id": f"i_{nid}",
                        "label": f"I({ref})",
                        "kind": "current",
                        "unit": "A",
                        "defaultVisible": False,
                        "points": branch,
                    }
                )
    return traces
