"""Read a drawing: its parts, its nets, and what is wrong with it, named in the student's own labels.

``arc.circuit.v2`` is ``v1`` with more part types, a ``params`` object and a ``model`` on each part, and
``parameters`` and ``models`` on the circuit. A v1 circuit is upgraded on reading and stays as it was
on disk.
"""

from __future__ import annotations

import re
from collections import deque
from dataclasses import dataclass, field
from typing import Any

from electrical_engineer.circuit.engine import formula
from electrical_engineer.circuit.engine.parts import KINDS, MODEL_TYPES, Kind, Setting, library_model
from electrical_engineer.circuit.values import ValueText, parse_value
from electrical_engineer.engines.spice_input import SpiceInputError, clean_deck

SCHEMA = "arc.circuit.v2"
MAX_PARTS, MAX_NODES, MAX_WIRES = 150, 600, 1000
MAX_MODEL_TEXT = 60_000
MAX_EXPANDED = 3_000  # lines, after every pasted sub-circuit is opened up
MAX_POINTS = 2_000


@dataclass
class Problem:
    code: str
    message: str
    fix: str = ""
    parts: list[str] = field(default_factory=list)  # part ids
    nets: list[str] = field(default_factory=list)
    level: str = "error"  # or "warning", "note"

    def as_dict(self) -> dict[str, Any]:
        return dict(vars(self))


class CircuitError(ValueError):
    def __init__(self, *problems: Problem) -> None:
        super().__init__(problems[0].message)
        self.problems = list(problems)


def _fail(code: str, message: str, fix: str = "", parts: list[str] | None = None, nets: list[str] | None = None) -> CircuitError:
    return CircuitError(Problem(code, message, fix, parts or [], nets or []))


@dataclass
class Part:
    id: str
    kind: Kind
    label: str  # the student's, made unique
    given: dict[str, Any]  # settings as typed; "value" among them
    model: str = ""

    @property
    def type(self) -> str:
        return self.kind.name


@dataclass
class Schematic:
    parts: list[Part]  # those that go into the netlist, in drawing order
    net_of: dict[str, str]  # "r1.n2" -> net name
    members: dict[str, list[str]]  # net name -> ports, as "R1.n2"
    parameters: dict[str, str]
    pasted: dict[str, Pasted]
    notes: list[Problem]
    data: dict[str, Any]  # the circuit as v2

    def pins(self, part: Part) -> tuple[str, ...]:
        return self.pasted[part.model.lower()].pins if part.type == "subcircuit" else part.kind.pins

    def net(self, part: Part, pin: str) -> str:
        return self.net_of[f"{part.id}.{pin}"]

    def opened(self, part: Part) -> set[str]:
        """Pins with nothing wired to them."""
        return {p for p in self.pins(part) if len(self.members[self.net(part, p)]) == 1 and self.net(part, p) != "0"}


@dataclass
class Pasted:
    """A ``.model`` or ``.subckt`` the student pasted, cleaned."""

    name: str
    type: str  # "d", "npn", ... or "subckt"
    text: str
    pins: tuple[str, ...] = ()
    size: int = 1


def read_pasted(text: Any) -> dict[str, Pasted]:
    """Models and sub-circuits out of pasted text. The text is untrusted: see ``spice_input``."""
    text = str(text or "")
    if not text.strip():
        return {}
    if len(text) > MAX_MODEL_TEXT:
        raise _fail("models_too_long", f"The pasted models are longer than {MAX_MODEL_TEXT} characters.", "Keep only the parts you use.")
    try:
        lines = clean_deck(text).splitlines()
    except SpiceInputError as exc:
        raise _fail("bad_model_text", str(exc).replace("the netlist", "the pasted models"), "Take that line out.") from exc
    out: dict[str, Pasted] = {}
    block: list[str] = []
    for line in lines:
        words = line.split()
        low = words[0].lower()
        if low == ".subckt" and not block:
            block = [line]
            continue
        if block:
            block.append(line)
            if low == ".subckt":
                raise _fail("bad_model_text", "A .subckt inside another .subckt cannot be read.", "Put them one after the other.")
            if low not in {".ends", ".model", ".param", ".params"} and low.startswith("."):
                raise _fail("bad_model_text", f"{low} cannot stand inside a .subckt.", "Take that line out.")
            if low == ".ends":
                head = re.split(r"\s+(?:params:|\w+\s*=)", block[0], maxsplit=1, flags=re.IGNORECASE)[0].split()
                if len(head) < 3:
                    raise _fail("bad_model_text", "A .subckt line needs a name and its pins.")
                pins = tuple(p.lower() for p in head[2:])
                out[head[1].lower()] = Pasted(head[1], "subckt", "\n".join([*block[:-1], ".ends"]), pins)
                block = []
        elif low == ".model":
            name, kind = words[1], re.split(r"[( ]", words[2])[0].lower()
            out[name.lower()] = Pasted(name, kind, line)
        elif low != ".end":
            raise _fail("bad_model_text", f"{line[:50]!r} is not a .model or .subckt.", "Paste only models and sub-circuits here.")
    if block:
        raise _fail("bad_model_text", f"{block[0][:50]!r} has no .ends line.", "Paste the whole sub-circuit.")

    def grown(name: str, above: tuple[str, ...]) -> int:
        """Lines after opening every sub-circuit inside, so a short text cannot grow without end."""
        total = 0
        for line in out[name].text.splitlines():
            total += 1
            if line[0].lower() == "x":
                inside = next((w.lower() for w in reversed(line.split()) if "=" not in w and w.lower() != "params:"), "")
                if inside in above or inside == name:
                    raise _fail("bad_model_text", f"The sub-circuit {name} contains itself.")
                if inside not in out:
                    raise _fail("unknown_model", f"The sub-circuit {name} uses {inside}, which is not pasted.", f"Paste {inside} too.")
                total += grown(inside, (*above, name))
            if total > MAX_EXPANDED:
                raise _fail("circuit_too_large", f"The sub-circuit {name} is larger than Arc runs.")
        return total

    for name, item in out.items():
        if item.type == "subckt":
            item.size = grown(name, ())
    return out


def _upgrade(data: dict[str, Any]) -> dict[str, Any]:
    """A v1 circuit as v2. Only the op-amp and the controlled source changed their pins."""
    nodes, edges = [], list(data.get("edges") or [])
    joined = {str(e.get(k)) for e in edges if isinstance(e, dict) for k in ("from", "to")}
    for raw in data.get("nodes") or []:
        if not isinstance(raw, dict):
            nodes.append(raw)
            continue
        node = {k: v for k, v in raw.items() if k not in {"ctrl_p", "ctrl_n", "pair"}}
        kind, nid = node.get("type"), str(node.get("id"))
        if kind in {"opamp", "vcvs"}:
            node["type"] = "vcvs"
            if kind == "opamp":
                node["value"] = 1e5
            for pin, key, own in (("cp", "ctrl_p", "n1"), ("cn", "ctrl_n", "n2")):
                wanted = str(raw.get(key) or f"{nid}.{own}")
                if f"{nid}.{pin}" not in joined:
                    edges.append({"id": f"{nid}_{pin}", "from": f"{nid}.{pin}", "to": wanted})
        elif kind == "mutual":
            node["params"] = {"pair": str(raw.get("pair") or "L1 L2")}
            if node.get("value") is None:
                node["value"] = 0.9
        nodes.append(node)
    return {"schema": SCHEMA, "nodes": nodes, "edges": edges}


def _number(setting: Setting, typed: Any, label: str, part_id: str, parameters: Any) -> float | None:
    if typed is None or typed == "":
        typed = setting.default
        if typed is None:
            return None
    name = setting.label.lower()
    try:
        m = re.fullmatch(r"\s*\{(.*)\}\s*", typed) if isinstance(typed, str) else None
        value = formula.number(m[1], parameters) if m else parse_value(typed)
    except (ValueText, formula.FormulaError) as exc:
        raise _fail("bad_value", f"{label}, {name}: {exc}", parts=[part_id]) from exc
    low, high = setting.low, setting.high
    if setting.above_zero and value <= 0:
        raise _fail("bad_value", f"{label}, {name}: this must be greater than zero.", parts=[part_id])
    if (low is not None and value < low) or (high is not None and value > high):
        said = f"at least {low:g}" if high is None or value < (low or 0) else f"no more than {high:g}"
        raise _fail("bad_value", f"{label}, {name}: this must be {said}{' ' + setting.unit if setting.unit else ''}.", parts=[part_id])
    return value


def _points(typed: Any, label: str, part_id: str) -> list[tuple[float, float]]:
    """``[[0, 0], [1e-3, 5]]`` or ``"0 0, 1m 5"``."""
    try:
        rows = [r.split() for r in re.split(r"[,;\n]", typed) if r.strip()] if isinstance(typed, str) else [list(r) for r in typed]
        pairs = [(parse_value(t), parse_value(v)) for t, v in rows]
    except (ValueText, TypeError, ValueError) as exc:
        raise _fail("bad_value", f"{label}: write the points as time and value pairs, for example 0 0, 1m 5.", parts=[part_id]) from exc
    if not 2 <= len(pairs) <= MAX_POINTS:
        raise _fail("bad_value", f"{label} needs between 2 and {MAX_POINTS} points.", parts=[part_id])
    if pairs[0][0] < 0 or any(b[0] <= a[0] for a, b in zip(pairs, pairs[1:], strict=False)):
        raise _fail("bad_value", f"{label}: each point must come later than the one before.", parts=[part_id])
    return pairs


def numbers(part: Part, parameters: Any) -> dict[str, Any]:
    """Every setting of a part worked out, or a ``CircuitError`` naming the part and the setting."""
    out: dict[str, Any] = {}
    for s in part.kind.settings:
        typed = part.given.get(s.name)
        if s.kind == "choice":
            choice = str(typed or s.default).lower()
            if choice not in s.choices:
                raise _fail("bad_value", f"{part.label}, {s.label.lower()}: choose one of {', '.join(s.choices)}.", parts=[part.id])
            out[s.name] = choice
        elif s.kind == "text":
            out[s.name] = str(s.default if typed in (None, "") else typed)
        elif s.kind == "points":
            used = out.get(s.when[0]) in s.when[1] if s.when else True
            out[s.name] = _points(s.default if typed in (None, "") else typed, part.label, part.id) if used else None
        else:
            # A setting that belongs to another waveform is left alone, so old numbers cannot stop a run.
            used = out.get(s.when[0], s.when[1][0]) in s.when[1] if s.when else True
            out[s.name] = _number(s, typed if used else None, part.label, part.id, parameters)
    return out


class Parameters:
    """Named values such as ``R = 1k`` or ``C = {1/(2*pi*f*R)}``, worked out when asked for."""

    def __init__(self, given: dict[str, str]) -> None:
        self.given = {k.lower(): v for k, v in given.items()}
        self._open: set[str] = set()

    def __call__(self, name: str) -> float:
        low = name.lower()
        if low not in self.given:
            raise formula.FormulaError(f"There is no parameter called {name[:20]}.")
        if low in self._open:
            raise formula.FormulaError(f"The parameter {name[:20]} depends on itself.")
        typed = self.given[low]
        self._open.add(low)
        try:
            m = re.fullmatch(r"\s*\{(.*)\}\s*", typed) if isinstance(typed, str) else None
            return formula.number(m[1], self) if m else parse_value(typed)
        except ValueText as exc:
            raise formula.FormulaError(f"{name}: {exc}") from exc
        finally:
            self._open.discard(low)


class _Groups:
    def __init__(self) -> None:
        self.parent: dict[str, str] = {}

    def find(self, x: str) -> str:
        self.parent.setdefault(x, x)
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def join(self, a: str, b: str) -> bool:
        ra, rb = self.find(a), self.find(b)
        self.parent[ra] = rb
        return ra != rb


_RESERVED = {"time", "frequency", "temper", "temp", "all", "pi", "e", "hertz"}


def read(data: Any) -> Schematic:
    """Check the shape of a circuit and work out its nets. Raises ``CircuitError`` with what to change."""
    if not isinstance(data, dict):
        raise _fail("bad_circuit", "The circuit must be an object with nodes and edges.")
    if data.get("schema") != SCHEMA:
        data = _upgrade(data)
    nodes, edges = data.get("nodes") or [], data.get("edges") or []
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise _fail("bad_circuit", "nodes and edges must be lists.")
    real = [n for n in nodes if isinstance(n, dict) and n.get("type") not in {"ground", "junction", "label"}]
    if len(real) > MAX_PARTS:
        raise _fail("circuit_too_large", f"This circuit has {len(real)} parts. Arc runs up to {MAX_PARTS}.", "Simulate one section at a time.")
    if len(nodes) > MAX_NODES or len(edges) > MAX_WIRES:
        raise _fail("circuit_too_large", f"Arc draws up to {MAX_NODES} symbols and {MAX_WIRES} wires.", "Remove some joints or split the circuit.")
    pasted = read_pasted(data.get("models"))
    given = data.get("parameters") or {}
    if not isinstance(given, dict) or len(given) > 200 or not all(re.fullmatch(r"[A-Za-z_]\w{0,30}", str(k)) for k in given):
        raise _fail("bad_parameter", "A parameter needs a name of letters and digits, for example Rload.")

    parts: list[Part] = []
    marks: list[tuple[str, str, str]] = []  # (id, kind, name) of grounds, joints and labels
    pins: dict[str, tuple[str, ...]] = {}
    labels: dict[str, str] = {}
    notes: list[Problem] = []
    for raw in nodes:
        if not isinstance(raw, dict):
            raise _fail("bad_circuit", "Every node must be an object.")
        nid, kind = str(raw.get("id") or ""), KINDS.get(str(raw.get("type") or ""))
        if not nid or "." in nid or len(nid) > 80 or nid in pins:
            raise _fail("bad_circuit", f"Every part needs its own id, without a dot. This one is {nid[:20]!r}.", parts=[nid])
        if kind is None:
            raise _fail("unknown_part", f"Arc has no part of the type {str(raw.get('type'))[:30]!r}.", parts=[nid])
        params = raw.get("params") or {}
        if not isinstance(params, dict):
            raise _fail("bad_circuit", "params must be an object.", parts=[nid])
        pins[nid] = kind.pins
        if kind.write is None:
            marks.append((nid, kind.name, str(raw.get("value") or raw.get("refdes") or "").strip()))
            continue
        label = re.sub(r"[^A-Za-z0-9_]", "", str(raw.get("refdes") or nid))[:24] or "X"
        unique, n = label, 2
        while unique.lower() in labels:
            unique, n = f"{label}_{n}", n + 1
        if unique != label:
            notes.append(Problem("same_label", f"Two parts are called {label}. This one is called {unique} in the results.", parts=[nid], level="note"))
        labels[unique.lower()] = nid
        model = str(raw.get("model") or "").strip()
        part = Part(nid, kind, unique, {"value": raw.get("value"), **params}, model)
        if kind.name == "subcircuit":
            found = pasted.get(model.lower())
            if found is None or found.type != "subckt":
                raise _fail("unknown_model", f"{unique} needs a pasted .subckt called {model or '(no name)'}.", "Paste it under models.", [nid])
            pins[nid] = found.pins
        elif model and not _has_model(part, pasted):
            raise _fail("unknown_model", f"{unique}: Arc has no {kind.label.lower()} model called {model[:30]}.",
                        "Choose one from the list, or paste its .model text.", [nid])  # fmt: skip
        parts.append(part)

    groups = _Groups()
    ends: dict[str, int] = {}
    for wire in edges:
        if not isinstance(wire, dict):
            raise _fail("bad_circuit", "Every edge must be an object.")
        for key in ("from", "to"):
            nid, _, pin = str(wire.get(key) or "").partition(".")
            if nid not in pins or pin not in pins[nid]:
                raise _fail("bad_wire", f"A wire ends at {str(wire.get(key))[:40]!r}, which is not a pin.", "Delete that wire and draw it again.")
            ends[f"{nid}.{pin}"] = 1
        groups.join(str(wire["from"]), str(wire["to"]))
    named: dict[str, str] = {}
    grounds = []
    for nid, kind, name in marks:
        first = f"{nid}.{pins[nid][0]}"
        for pin in pins[nid][1:]:
            groups.join(first, f"{nid}.{pin}")
        low = name.lower()
        if kind == "ground" or (kind == "label" and low in {"0", "gnd"}):
            grounds.append(first)
        elif kind == "label" and name:
            if low in named:
                groups.join(named[low], first)
            named[low] = first
    for other in grounds[1:]:
        groups.join(grounds[0], other)
    if not any(p.kind.name for p in parts):
        raise _fail("empty", "There are no parts yet.", "Place a source and a part to start.")
    if not grounds:
        raise _fail("no_ground", "The circuit has no ground, so there is nothing to measure voltages from.",
                    "Add a ground symbol, usually at the negative end of the source.")  # fmt: skip

    names = {groups.find(grounds[0]): "0"}
    for nid, kind, name in marks:
        root = groups.find(f"{nid}.n1") if kind == "label" else ""
        if kind == "label" and name and root not in names:
            clean = re.sub(r"\W", "_", name)[:24]
            clean = f"{clean}_" if clean.lower() in _RESERVED or clean.isdigit() else clean
            taken = {v.lower() for v in names.values()}
            while clean.lower() in taken:
                clean += "_"
            names[root] = clean
    net_of: dict[str, str] = {}
    members: dict[str, list[str]] = {"0": []}
    taken, count = {v.lower() for v in names.values()}, 1
    for part in parts:
        for pin in pins[part.id]:
            port = f"{part.id}.{pin}"
            root = groups.find(port)
            if root not in names:
                while f"n{count}" in taken:
                    count += 1
                names[root] = f"n{count}"
                count += 1
            net_of[port] = names[root]
            members.setdefault(names[root], []).append(f"{part.label}.{pin}")
    for nid, _, _ in marks:
        for pin in pins[nid]:
            net_of[f"{nid}.{pin}"] = names.get(groups.find(f"{nid}.{pin}"), "")
    out = Schematic(parts, net_of, members, {str(k): v for k, v in given.items()}, pasted, notes, data)
    _leave_out_loose(out)
    return out


def _has_model(part: Part, pasted: dict[str, Pasted]) -> bool:
    low = part.model.lower()
    if part.type == "opamp" and low in {"ideal", "custom"}:
        return True
    found = pasted.get(low)
    if found:
        return found.type in MODEL_TYPES.get(part.type, ())
    return library_model(part.type, part.model) is not None


def _leave_out_loose(s: Schematic) -> None:
    """Parts that are not joined to the grounded circuit are left out, so drawing on does not stop it."""
    groups = _Groups()
    for part in s.parts:
        own = [s.net(part, p) for p in s.pins(part)]
        for other in own[1:]:
            groups.join(own[0], other)
    home = groups.find("0")
    loose = [p for p in s.parts if s.pins(p) and groups.find(s.net(p, s.pins(p)[0])) != home]
    if not loose:
        return
    if len(loose) == len([p for p in s.parts if s.pins(p)]):
        raise _fail("no_ground", "The ground is not wired to any part.", "Wire the ground to the circuit, usually at the negative end of the source.")
    gone = {p.id for p in loose}
    names = ", ".join(p.label for p in loose[:6])
    s.notes.append(Problem("not_connected", f"Left out, because it is not wired to the grounded circuit: {names}.",
                           "Wire it in, or give it its own ground.", [p.id for p in loose], level="warning"))  # fmt: skip
    s.parts = [p for p in s.parts if p.id not in gone]
    labels = {p.label for p in loose}
    s.members = {n: kept for n, ports in s.members.items() if (kept := [m for m in ports if m.split(".")[0] not in labels]) or n == "0"}


def _holds(s: Schematic, part: Part, values: dict[str, Any], *, steady: bool) -> list[tuple[str, str]]:
    """Pin pairs whose voltage this part fixes."""
    kind = part.type
    if kind == "resistor":
        return []
    if kind == "inductor":
        # An inductor is a wire once everything is steady, and not before.
        return [("n1", "n2")] if steady and not values["rser"] else []
    if kind == "transformer":
        return list(part.kind.holds) if steady else []
    if kind == "source_v" and values["rser"]:
        return []
    if kind == "opamp":
        return list(part.kind.holds) if part.model.lower() in {"", "ideal"} else []
    return list(part.kind.holds)


def check(s: Schematic, values: dict[str, dict[str, Any]], *, steady: bool) -> list[Problem]:
    """Faults that give no answer in any SPICE, found from the drawing so the part can be named.

    ``steady``: the run begins by solving the steady state, where a capacitor is open and an inductor
    is a wire.
    """
    problems: list[Problem] = []
    by_label = {p.label: p for p in s.parts}

    def node(part: Part, pin: str) -> str:
        return "0" if pin == "0" else s.net(part, pin)

    # Loops of parts that each set a voltage.
    links: dict[str, list[tuple[str, Part]]] = {}
    for part in s.parts:
        for a, b in _holds(s, part, values[part.id], steady=steady):
            na, nb = node(part, a), node(part, b)
            loop = [part] if na == nb else _path(links, na, nb)
            if loop is None:
                links.setdefault(na, []).append((nb, part))
                links.setdefault(nb, []).append((na, part))
                continue
            both = [*loop, part] if na != nb else [part]
            problems.append(_loop_problem(both))

    # Nets with no way for a steady current to reach ground.
    reach = _Groups()
    for part in s.parts:
        if part.type == "subcircuit":
            own = [s.net(part, p) for p in s.pins(part)]
            for other in own:
                reach.join("0", other)  # its inside is the student's own: ngspice will say if it floats
        pairs = list(part.kind.carries)
        if part.model and part.type == "opamp" and part.model.lower() != "ideal":
            pairs += [("inp", "inn"), ("vp", "vn")]
        if not steady and part.type in {"capacitor"}:
            pairs.append(("n1", "n2"))
        for a, b in pairs:
            reach.join(node(part, a), node(part, b))
    floating: dict[str, list[str]] = {}
    for net, ports in s.members.items():
        if net != "0" and ports and reach.find(net) != reach.find("0"):
            floating.setdefault(reach.find(net), []).append(net)
    for nets in floating.values():
        ports = [m for n in nets for m in s.members[n]]
        parts = list(dict.fromkeys(by_label[m.split(".")[0]].id for m in ports))
        touching = {by_label[m.split(".")[0]].type for m in ports}
        windings = [(n, m) for n in nets for m in s.members[n] if by_label[m.split(".")[0]].type == "transformer"]
        if windings:
            # The usual drawing of an isolated winding. The deck ties its lower end to ground through 1 G ohm.
            tied, port = next((w for w in windings if w[1][-1] == "2"), windings[0])
            problems.append(Problem("isolated", f"One side of {port.split('.')[0]} has no ground, so its voltages are measured from {port}.",
                                    "Add a ground there to choose the point yourself.", parts, [tied], "note"))  # fmt: skip
            continue
        shown = nets[0]
        if len(ports) == 1:
            pin = ports[0].split(".")[1]
            message = f"{ports[0].split('.')[0]}: pin {pin} is not connected to anything."
            fix = "Wire it, or remove the part."
        elif touching <= {"source_i", "bsource_i", "vccs", "cccs"} | {"capacitor"} and touching != {"capacitor"}:
            message = f"The current into {shown} has nowhere to go: {_and(_labels(ports))} can only push current there."
            fix = f"Add a resistor from {shown} to ground."
        else:
            message = f"{shown} ({_and(_labels(ports))}) has no path for a steady current to ground, so its voltage is not set."
            fix = f"Add a large resistor, for example 10 Meg, from {shown} to ground."
        problems.append(Problem("floating_node", message, fix, parts, nets))
    for part in s.parts:
        loose = [p for p in s.opened(part) if p not in part.kind.may_float]
        already = any(part.id in q.parts and q.code == "floating_node" for q in problems)
        if loose and not already and part.type not in {"junction"}:
            pins = _and(loose)
            problems.append(Problem("open_pin", f"{part.label}: nothing is wired to {pins}.", "", [part.id], level="note"))
    return problems


def _labels(ports: list[str]) -> list[str]:
    return list(dict.fromkeys(p.split(".")[0] for p in ports))


def _and(names: list[str]) -> str:
    names = [*names[:5], f"{len(names) - 5} more"] if len(names) > 6 else names
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def _path(links: dict[str, list[tuple[str, Part]]], a: str, b: str) -> list[Part] | None:
    """The parts between two nets that are already held together."""
    seen: dict[str, tuple[str, Part] | None] = {a: None}
    queue = deque([a])
    while queue:
        at = queue.popleft()
        if at == b:
            out = []
            while (step := seen[at]) is not None:
                at = step[0]
                out.append(step[1])
            return out[::-1]
        for other, part in links.get(at, []):
            if other not in seen:
                seen[other] = (at, part)
                queue.append(other)
    return None


def _loop_problem(loop: list[Part]) -> Problem:
    ids, names = [p.id for p in loop], [p.label for p in loop]
    if len(loop) == 1:
        return Problem("source_loop", f"Both ends of {names[0]} are on the same net, so it is short-circuited.",
                       "Move one end to another net.", ids)  # fmt: skip
    coils = [p for p in loop if p.type in {"inductor", "transformer"}]
    if len(coils) == len(loop):
        return Problem("source_loop", f"{_and(names)} form a loop with no resistance, so their steady currents are not set.",
                       f"Give {names[0]} a winding resistance, for example 1m.", ids)  # fmt: skip
    if coils:
        return Problem("source_loop", f"{_and([p.label for p in coils])} is straight across {_and([p.label for p in loop if p not in coils])}. In the steady state that is a short circuit.",
                       f"Put a resistor in series, or give {coils[0].label} a winding resistance.", ids)  # fmt: skip
    return Problem("source_loop", f"{_and(names)} are voltage sources joined in a loop, so they fight over the same voltage.",
                   "Remove one, or put a small resistor, for example 0.1 ohm, in series with it.", ids)  # fmt: skip


