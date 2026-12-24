"""Place imported parts and wires as an ``arc.circuit.v1`` graph.

Both importers end here. An LTspice drawing brings its own pin positions and wires; a netlist has
none, so ``auto_place`` makes some up on a grid first. ``build_graph`` then turns pins and wires into
Arc parts, junctions and edges, keeping to the lab's rule of one wire per part port.
"""

from __future__ import annotations

import itertools
from dataclasses import dataclass
from typing import Any

from electrical_engineer.circuit.graph import MAX_EDGES, MAX_NODES, SCHEMA

Point = tuple[int, int]
Wire = tuple[Point, Point]

SCALE = 1.5  # drawing units to canvas pixels: leaves room for a wire and a label at each end
# Part box before rotation, as drawn by ui/src/slots/canvas/nodes.jsx (GLYPH_SIZE).
_BOX = {"resistor": (80, 28), "inductor": (80, 28), "capacitor": (68, 32), "diode": (56, 28)}
_SOURCE_BOX = (64, 44)
_SIDES = {"e": (1, 0), "s": (0, 1), "w": (-1, 0), "n": (0, -1)}


@dataclass
class Part:
    """One two-ended part. ``nodes`` are lower-case net names, ``"0"`` being ground."""

    name: str
    kind: str
    unit: str
    nodes: tuple[str, str]
    value: float | None
    line: int
    pins: tuple[Point, Point] | None = None
    id: str = ""


def _on_segment(p: Point, a: Point, b: Point) -> bool:
    return (
        min(a[0], b[0]) <= p[0] <= max(a[0], b[0])
        and min(a[1], b[1]) <= p[1] <= max(a[1], b[1])
        and (b[0] - a[0]) * (p[1] - a[1]) == (b[1] - a[1]) * (p[0] - a[0])
    )


def segments(points: set[Point], wires: list[Wire]) -> list[Wire]:
    """Cut every wire at each point that lies on it.

    A pin, a flag or another wire's end touching a wire is a connection. Two wires that merely cross
    share no point, so they stay apart, as in LTspice.
    """
    rows: dict[int, list[Point]] = {}
    columns: dict[int, list[Point]] = {}
    for p in sorted(points):
        columns.setdefault(p[0], []).append(p)
        rows.setdefault(p[1], []).append(p)
    out: list[Wire] = []
    for a, b in wires:
        near = columns[a[0]] if a[0] == b[0] else rows[a[1]] if a[1] == b[1] else sorted(points)
        on = [p for p in near if _on_segment(p, a, b)]
        out.extend(itertools.pairwise(on))
    return out


class UnionFind:
    def __init__(self) -> None:
        self._parent: dict[Any, Any] = {}

    def find(self, x: Any) -> Any:
        self._parent.setdefault(x, x)
        while self._parent[x] != x:
            self._parent[x] = self._parent[self._parent[x]]
            x = self._parent[x]
        return x

    def union(self, a: Any, b: Any) -> bool:
        """Join two groups. False when they were already one."""
        ra, rb = self.find(a), self.find(b)
        self._parent[ra] = rb
        return ra != rb


def _node(part: Part, level_ground: bool) -> dict[str, Any]:
    (x1, y1), (x2, y2) = part.pins  # type: ignore[misc]
    if abs(x2 - x1) >= abs(y2 - y1):
        rot = 0 if x2 >= x1 else 180
    else:
        rot = 90 if y2 >= y1 else 270
    w, h = _BOX.get(part.kind, _SOURCE_BOX)
    if rot in (90, 270):
        w, h = h, w
    top = (y1 + y2) / 2 * SCALE - h / 2
    if level_ground and rot in (90, 270) and "0" in part.nodes:
        top = max(y1, y2) * SCALE - 20 - h  # parts differ in height; equal feet give one ground line
    node: dict[str, Any] = {
        "id": part.id,
        "type": part.kind,
        "refdes": part.name,
        "unit": part.unit,
        "x": (x1 + x2) / 2 * SCALE - w / 2,
        "y": top,
        "rot": rot,
    }
    # No value rather than a made-up one: compile_netlist() then refuses with "missing value for ...".
    if part.value is not None:
        node["value"] = part.value
    return node


def _plain(kind: str, node_id: str, x: float, y: float) -> dict[str, Any]:
    ref = "Gnd" if kind == "ground" else ""
    return {"id": node_id, "type": kind, "refdes": ref, "value": 0, "unit": "", "x": x, "y": y, "rot": 0}


def build_graph(
    parts: list[Part],
    wires: list[Wire],
    grounds: list[Point],
    labels: dict[str, list[Point]],
    *,
    star_ground: Point | None = None,
) -> dict[str, Any]:
    """Pins and wires to a graph. ``star_ground`` wires every ground pin straight to one symbol."""
    terminals: dict[Point, list[str]] = {}  # point -> the part or ground ports sitting on it
    centre: dict[str, tuple[float, float]] = {}
    ground_ports: list[str] = []
    for part in parts:
        (x1, y1), (x2, y2) = part.pins  # type: ignore[misc]
        for i, pin in enumerate(part.pins or ()):
            port = f"{part.id}.n{i + 1}"
            centre[port] = ((x1 + x2) / 2, (y1 + y2) / 2)
            if star_ground and part.nodes[i] == "0":
                ground_ports.append(port)
            else:
                terminals.setdefault(pin, []).append(port)

    points = {p for w in wires for p in w} | set(terminals) | set(grounds)
    points |= {p for places in labels.values() for p in places}
    links = segments(points, wires)
    links += [(a, b) for places in labels.values() for a, b in itertools.pairwise(places)]
    # A tree per net: a loop of wire adds nothing electrically and would cost extra junctions.
    near: dict[Point, list[Point]] = {p: [] for p in points}
    nets = UnionFind()
    for a, b in links:
        if nets.union(a, b):
            near[a].append(b)
            near[b].append(a)

    nodes = [_node(p, star_ground is not None) for p in parts]
    used = {nets.find(p) for p in terminals}
    ground_at: list[tuple[str, Point]] = []
    for p in dict.fromkeys(grounds):
        if nets.find(p) in used:  # a ground symbol wired to no part is left off
            gid = f"gnd{len(ground_at) + 1}"
            ground_at.append((gid, p))
            terminals.setdefault(p, []).append(f"{gid}.n1")
            centre[f"{gid}.n1"] = (p[0], p[1] + 1)

    stubs = [p for p in points if len(near[p]) <= 1 and p not in terminals]
    while stubs:  # trim wire ends and labels that lead nowhere
        p = stubs.pop()
        for q in near[p]:
            near[q].remove(p)
            if len(near[q]) <= 1 and q not in terminals:
                stubs.append(q)
        near[p] = []

    def degree(p: Point) -> int:
        return len(near[p]) + len(terminals.get(p, ()))

    def walk(prev: Point, cur: Point) -> tuple[str | Point, Point]:
        """Follow a wire round its corners to the next port or junction."""
        while degree(cur) == 2:
            if cur in terminals:
                return terminals[cur][0], prev
            prev, cur = cur, next(q for q in near[cur] if q != prev)
        return cur, prev

    # Each link: (end, end). At a junction, ``ports`` remembers which way the wire leaves.
    pairs: list[tuple[str | Point, str | Point]] = []
    leaving: dict[Point, list[tuple[int, tuple[float, float]]]] = {}
    seen: set[Any] = set()

    def join(a: str | Point, b: str | Point, dir_a: Any, dir_b: Any) -> None:
        for end, toward in ((a, dir_a), (b, dir_b)):
            if not isinstance(end, str):
                leaving.setdefault(end, []).append((len(pairs), (toward[0] - end[0], toward[1] - end[1])))
        pairs.append((a, b))

    for p in sorted(points):
        ports = terminals.get(p, [])
        if degree(p) >= 3:
            for port in ports:
                join(p, port, centre[port], None)
            for q in near[p]:
                end, before = walk(p, q)
                if isinstance(end, str):
                    join(p, end, q, None)
                elif (end, before) not in seen:
                    seen.add((p, q))
                    join(p, end, q, before)
        elif len(ports) == 2:
            join(ports[0], ports[1], None, None)
        elif ports and near[p]:
            end, _ = walk(p, near[p][0])
            if isinstance(end, str) and end not in seen:
                seen.add(ports[0])
                join(ports[0], end, None, None)

    ends: list[list[str]] = [["", ""] for _ in pairs]
    chained: list[tuple[str, str]] = []
    count = 0
    for p, outs in leaving.items():
        # A junction has four sides, so a busier point becomes a short row of junctions.
        groups, rest = [], outs
        if len(rest) > 4:
            groups, rest = [rest[:3]], rest[3:]
            while len(rest) > 3:
                groups.append(rest[:2])
                rest = rest[2:]
        groups.append(rest)
        last = ""
        for k, group in enumerate(groups):
            count += 1
            jid = f"j{count}"
            free = dict(_SIDES)
            if last:
                free.pop("w")
                chained.append((last, f"{jid}.w"))
            if k < len(groups) - 1:
                free.pop("e")
                last = f"{jid}.e"
            for index, (dx, dy) in sorted(group, key=lambda g: -max(abs(g[1][0]), abs(g[1][1]))):
                side = max(free, key=lambda s: free[s][0] * dx + free[s][1] * dy)
                free.pop(side)
                slot = 0 if pairs[index][0] == p and not ends[index][0] else 1
                ends[index][slot] = f"{jid}.{side}"
            nodes.append(_plain("junction", jid, p[0] * SCALE - 5 + 24 * k, p[1] * SCALE - 5))
    for (a, b), pair in zip(pairs, ends, strict=True):
        pair[0] = pair[0] or str(a)
        pair[1] = pair[1] or str(b)

    if star_ground and ground_ports:
        ground_at = [("gnd1", star_ground)]
        ends += [[port, "gnd1.n1"] for port in ground_ports]
    nodes += [_plain("ground", gid, x * SCALE - 18, y * SCALE) for gid, (x, y) in ground_at]
    ends += [list(c) for c in chained]

    left = min((n["x"] for n in nodes), default=0) - 40
    top = min((n["y"] for n in nodes), default=0) - 40
    for n in nodes:
        n["x"], n["y"] = round(n["x"] - left, 1), round(n["y"] - top, 1)
    edges = [{"id": f"e{i + 1}", "from": a, "to": b} for i, (a, b) in enumerate(ends)]
    return {"schema": SCHEMA, "nodes": nodes, "edges": edges}


def auto_place(parts: list[Part]) -> tuple[list[Wire], Point | None]:
    """Give every part pin positions: nets left to right on a top rail, ground below.

    Parts to ground hang from the rail; a part between neighbouring nets sits on the rail; any other
    part bridges over the top on a level of its own. Returns the wires and the ground position.
    """
    order: list[str] = []
    sources = [p for p in parts if p.kind == "source_v"] + parts
    for start in [n for p in sources for n in p.nodes]:
        queue = [start]
        while queue:
            net = queue.pop(0)
            if net == "0" or net in order:
                continue
            order.append(net)
            queue += [n for p in parts if net in p.nodes for n in p.nodes]
    rank = {net: i for i, net in enumerate(order)}

    inline: dict[int, Part] = {}
    shunts: dict[str, list[Part]] = {net: [] for net in order}
    lanes: list[Part] = []
    loose: list[Part] = []
    for p in parts:
        a, b = p.nodes
        if a == b == "0":
            loose.append(p)
        elif "0" in p.nodes:
            shunts[b if a == "0" else a].append(p)
        else:
            lo, hi = sorted((rank[a], rank[b]))
            if hi == lo + 1 and lo not in inline:
                inline[lo] = p
            else:
                lanes.append(p)

    wires: list[Wire] = []
    risers: dict[str, list[int]] = {}
    x = 0
    for i, net in enumerate(order):
        n_risers = sum(p.nodes.count(net) for p in lanes)
        slots = [x + 96 * k for k in range(max(1, len(shunts[net]), n_risers))]
        risers[net] = slots[:n_risers]
        for slot, p in zip(slots, shunts[net], strict=False):
            ends = ((slot, 0), (slot, 80))
            p.pins = ends if p.nodes[1] == "0" else (ends[1], ends[0])
        if slots[-1] != slots[0]:
            wires.append(((slots[0], 0), (slots[-1], 0)))
        x = slots[-1] + 80
        if i in inline:
            ends = ((slots[-1], 0), (x, 0))
            inline[i].pins = ends if inline[i].nodes[0] == net else (ends[1], ends[0])
    taken = {r for row in risers.values() for r in row}
    for level, p in enumerate(lanes, start=1):
        y = -60 * level
        first, second = risers[p.nodes[0]].pop(0), risers[p.nodes[1]].pop(0)
        lo, hi = sorted((first, second))
        mid = (lo + hi) // 2 - 40
        # A pin must not land on another part's riser, or the two would join.
        clear = [m for m in range(lo, hi - 79, 8) if {m, m + 80} & taken <= {lo, hi}]
        mid = min(clear, key=lambda m: abs(m - mid), default=mid)
        ends = ((mid, y), (mid + 80, y))
        p.pins = ends if first == lo else (ends[1], ends[0])
        wires += [((lo, 0), (lo, y)), ((lo, y), ends[0]), (ends[1], (hi, y)), ((hi, y), (hi, 0))]
    for p in loose:
        x += 96
        p.pins = ((x, 0), (x, 80))
    grounded = [pin for p in parts for net, pin in zip(p.nodes, p.pins or (), strict=False) if net == "0"]
    return [w for w in wires if w[0] != w[1]], (min(grounded)[0], 120) if grounded else None


def matches(graph: dict[str, Any], parts: list[Part]) -> bool:
    """True when the graph joins exactly the pins the file joins. Checked on every import."""
    joined = UnionFind()
    for e in graph["edges"]:
        joined.union(e["from"], e["to"])
    for n in graph["nodes"]:
        if n["type"] == "junction":
            for side in "esw":
                joined.union(f"{n['id']}.n", f"{n['id']}.{side}")
        elif n["type"] == "ground":
            joined.union(f"{n['id']}.n1", "0")
    ground = joined.find("0")
    net_of: dict[Any, str] = {ground: "0"}
    group_of: dict[str, Any] = {"0": ground}
    for p in parts:
        for i, net in enumerate(p.nodes):
            group = joined.find(f"{p.id}.n{i + 1}")
            if net_of.setdefault(group, net) != net or group_of.setdefault(net, group) != group:
                return False
    return True


def fits(graph: dict[str, Any]) -> bool:
    return len(graph["nodes"]) <= MAX_NODES and len(graph["edges"]) <= MAX_EDGES
