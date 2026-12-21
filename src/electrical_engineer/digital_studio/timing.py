"""Gate-level logic, static timing, event simulation and hazard analysis.

Pure functions over a normalised ``logic`` dict (see ``parse_logic``). Everything is
deterministic: ties are broken by sorting on ids.
"""

from __future__ import annotations

import heapq
import itertools
from typing import Any

from electrical_engineer.digital_studio.schema import StudioError

TIMING_SCHEMA = "arc.digital_timing.v1"
GATE_TYPES = ("AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR", "BUF")
MAX_INPUTS = 6
MAX_GATES = 32
MAX_OUTPUTS = 4
DEFAULT_TPD_NS = 2.0
_EPS = 9  # decimals kept on event times


# --------------------------------------------------------------------------- parse


def _num(x: float) -> float | int:
    x = round(float(x), _EPS)
    return int(x) if x == int(x) else x


def _tpd(value: Any, default: float, where: str) -> float:
    if value is None:
        return default
    try:
        v = float(value)
    except (TypeError, ValueError) as exc:
        raise StudioError(f"{where}: tpd_ns must be a number") from exc
    if not 0 < v <= 1000:
        raise StudioError(f"{where}: tpd_ns must be in (0, 1000]")
    return v


def parse_logic(raw: Any, *, draft: bool = False) -> dict[str, Any]:
    """Validate and normalise a ``logic`` dict. Raises StudioError (loops included).

    ``draft`` is for saving work in progress: gates may have fewer inputs than they need, outputs
    may be unwired, the circuit may be empty, and wires to deleted nodes are dropped. Analysis
    always uses the strict form.
    """
    if not isinstance(raw, dict):
        raise StudioError("logic must be an object")
    default = _tpd(raw.get("default_tpd_ns"), DEFAULT_TPD_NS, "logic")
    ins_in, gates_in, outs_in = (raw.get(k) or [] for k in ("inputs", "gates", "outputs"))
    if not all(isinstance(v, list) for v in (ins_in, gates_in, outs_in)):
        raise StudioError("logic.inputs, gates and outputs must be lists")
    if not (0 if draft else 1) <= len(ins_in) <= MAX_INPUTS:
        raise StudioError(f"logic needs 1..{MAX_INPUTS} inputs")
    if len(gates_in) > MAX_GATES:
        raise StudioError(f"at most {MAX_GATES} gates")
    if not (0 if draft else 1) <= len(outs_in) <= MAX_OUTPUTS:
        raise StudioError(f"logic needs 1..{MAX_OUTPUTS} outputs")

    seen: set[str] = set()

    def new_id(item: Any, what: str) -> str:
        if not isinstance(item, dict):
            raise StudioError(f"{what} must be an object")
        nid = str(item.get("id") or "").strip()
        if not nid:
            raise StudioError(f"{what} id required")
        if nid in seen:
            raise StudioError(f"duplicate id {nid!r}")
        seen.add(nid)
        return nid

    inputs = [
        {"id": new_id(i, "input"), "x": float(i.get("x") or 0), "y": float(i.get("y") or 0)}
        for i in ins_in
    ]
    gates: list[dict[str, Any]] = []
    for g in gates_in:
        gid = new_id(g, "gate")
        gtype = str(g.get("type") or "").upper()
        if gtype not in GATE_TYPES:
            raise StudioError(f"gate {gid}: unknown type {gtype!r}")
        srcs = [str(s) for s in (g.get("inputs") or [])]
        lo, hi = (1, 1) if gtype in ("NOT", "BUF") else (2, 4)
        if len(srcs) > hi or (len(srcs) < lo and not draft):
            raise StudioError(f"gate {gid} ({gtype}) needs {lo}..{hi} inputs")
        gates.append(
            {
                "id": gid,
                "type": gtype,
                "inputs": srcs,
                "tpd_ns": _tpd(g.get("tpd_ns"), default, f"gate {gid}"),
                "x": float(g.get("x") or 0),
                "y": float(g.get("y") or 0),
            }
        )
    outputs = [
        {
            "id": new_id(o, "output"),
            "from": str(o.get("from") or ""),
            "x": float(o.get("x") or 0),
            "y": float(o.get("y") or 0),
        }
        for o in outs_in
    ]
    drivers = {i["id"] for i in inputs} | {g["id"] for g in gates}
    if draft:
        for g in gates:
            g["inputs"] = [s for s in g["inputs"] if s in drivers]
        for o in outputs:
            if o["from"] not in drivers:
                o["from"] = ""
    for g in gates:
        for s in g["inputs"]:
            if s not in drivers:
                raise StudioError(f"gate {g['id']} input {s!r} is not an input or gate")
    for o in outputs:
        if o["from"] not in drivers and not (draft and not o["from"]):
            raise StudioError(f"output {o['id']} source {o['from']!r} is not an input or gate")
    logic = {
        "inputs": inputs,
        "gates": gates,
        "outputs": outputs,
        "default_tpd_ns": default,
    }
    levelize(logic)  # rejects loops
    return logic


def levelize(logic: dict[str, Any]) -> list[str]:
    """Topological order of gate ids (Kahn, ties by id). Raises on a combinational loop."""
    gates = {g["id"]: g for g in logic["gates"]}
    indeg = {gid: sum(1 for s in g["inputs"] if s in gates) for gid, g in gates.items()}
    fan: dict[str, list[str]] = {gid: [] for gid in gates}
    for gid, g in gates.items():
        for s in g["inputs"]:
            if s in gates:
                fan[s].append(gid)
    ready = sorted(g for g, d in indeg.items() if d == 0)
    order: list[str] = []
    while ready:
        gid = ready.pop(0)
        order.append(gid)
        for nxt in sorted(fan[gid]):
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                ready.append(nxt)
        ready.sort()
    if len(order) != len(gates):
        raise StudioError("combinational loop: " + _find_loop(gates, set(gates) - set(order)))
    return order


def _find_loop(gates: dict[str, dict[str, Any]], stuck: set[str]) -> str:
    # every stuck gate has a stuck predecessor; walk back until a repeat
    cur = min(stuck)
    path = [cur]
    while True:
        cur = min(s for s in gates[cur]["inputs"] if s in stuck)
        if cur in path:
            loop = path[path.index(cur):] + [cur]
            return " -> ".join(reversed(loop))
        path.append(cur)


# ----------------------------------------------------------------------- evaluation


def eval_gate(gtype: str, vals: list[int]) -> int:
    if gtype == "AND":
        return int(all(vals))
    if gtype == "NAND":
        return int(not all(vals))
    if gtype == "OR":
        return int(any(vals))
    if gtype == "NOR":
        return int(not any(vals))
    if gtype == "XOR":
        return sum(vals) % 2
    if gtype == "XNOR":
        return 1 - sum(vals) % 2
    if gtype == "NOT":
        return 1 - vals[0]
    return vals[0]  # BUF


def evaluate(logic: dict[str, Any], assign: dict[str, int]) -> dict[str, int]:
    """Settled boolean value of every node (inputs, gates, outputs) for an input assignment."""
    order = levelize(logic)
    gates = {g["id"]: g for g in logic["gates"]}
    vals = {i["id"]: int(assign.get(i["id"], 0)) for i in logic["inputs"]}
    for gid in order:
        g = gates[gid]
        vals[gid] = eval_gate(g["type"], [vals[s] for s in g["inputs"]])
    for o in logic["outputs"]:
        vals[o["id"]] = vals[o["from"]]
    return vals


# ------------------------------------------------------------------- static timing


def static_timing(logic: dict[str, Any]) -> dict[str, Any]:
    order = levelize(logic)
    gates = {g["id"]: g for g in logic["gates"]}
    arrival: dict[str, float] = {i["id"]: 0.0 for i in logic["inputs"]}
    pred: dict[str, str | None] = {i["id"]: None for i in logic["inputs"]}
    for gid in order:
        g = gates[gid]
        # latest-arriving driver; ties resolved by id for determinism
        src = min(g["inputs"], key=lambda s: (-arrival[s], s))
        arrival[gid] = round(arrival[src] + g["tpd_ns"], _EPS)
        pred[gid] = src
    for o in logic["outputs"]:
        arrival[o["id"]] = arrival[o["from"]]
        pred[o["id"]] = o["from"]

    def path_to(node: str) -> list[str]:
        out: list[str] = []
        cur: str | None = node
        while cur is not None:
            out.append(cur)
            cur = pred[cur]
        return out[::-1]

    per_output = [
        {"output": o["id"], "delay_ns": _num(arrival[o["id"]]), "path": path_to(o["id"])}
        for o in logic["outputs"]
    ]
    best = min(per_output, key=lambda p: (-p["delay_ns"], p["output"]))
    crit = float(best["delay_ns"])
    return {
        "critical_path": {"nodes": best["path"], "delay_ns": _num(crit), "output": best["output"]},
        "arrival_ns": {k: _num(v) for k, v in arrival.items()},
        "depth": sum(1 for n in best["path"] if n in gates),
        "fmax_mhz": round(1000.0 / crit, 2) if crit > 0 else None,
        "per_output": per_output,
    }


# --------------------------------------------------------------------- event sim


def simulate_events(
    logic: dict[str, Any],
    initial: dict[str, int],
    changes: list[tuple[float, str, int]],
) -> dict[str, list[list[float]]]:
    """Transport-delay event simulation.

    ``initial`` is settled first. ``changes`` are (time_ns, input_id, value). Returns the
    value history ``{node: [[t, v], ...]}`` for inputs, gates and outputs (first event t=0).
    """
    gates = {g["id"]: g for g in logic["gates"]}
    vals = evaluate(logic, initial)
    fan: dict[str, list[str]] = {}
    for gid in sorted(gates):
        for s in gates[gid]["inputs"]:
            fan.setdefault(s, [])
            if gid not in fan[s]:
                fan[s].append(gid)
    nodes = [i["id"] for i in logic["inputs"]] + [g["id"] for g in logic["gates"]]
    hist: dict[str, list[list[float]]] = {n: [[0, vals[n]]] for n in nodes}
    cur = {n: vals[n] for n in nodes}
    heap: list[tuple[float, int, str, int]] = []
    seq = itertools.count()
    for t, nid, v in sorted(changes, key=lambda c: (c[0], c[1])):
        heapq.heappush(heap, (round(t, _EPS), next(seq), nid, int(v)))
    guard = 0
    while heap:
        t = heap[0][0]
        changed: list[str] = []
        while heap and heap[0][0] == t:
            _, _, nid, v = heapq.heappop(heap)
            if cur[nid] != v:
                cur[nid] = v
                hist[nid].append([t, v])
                changed.append(nid)
        woken = sorted({g for n in changed for g in fan.get(n, [])})
        for gid in woken:
            g = gates[gid]
            new = eval_gate(g["type"], [cur[s] for s in g["inputs"]])
            heapq.heappush(heap, (round(t + g["tpd_ns"], _EPS), next(seq), gid, new))
        guard += 1
        if guard > 100000:
            raise StudioError("event simulation did not settle")
    for o in logic["outputs"]:
        hist[o["id"]] = [list(e) for e in hist[o["from"]]]
    return hist


def _clean_events(events: list[list[float]], t_end: float | None = None) -> list[list[float | int]]:
    return [[_num(t), v] for t, v in events if t_end is None or t <= t_end]


def _glitches(logic: dict[str, Any], hist: dict[str, list[list[float]]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for o in logic["outputs"]:
        ev = hist[o["id"]]
        v0, vf = ev[0][1], ev[-1][1]
        trans = ev[1:]
        if v0 == vf:
            for a, b in zip(trans[0::2], trans[1::2]):
                out.append(
                    {
                        "signal": o["id"],
                        "kind": f"static-{v0}",
                        "t_start_ns": _num(a[0]),
                        "t_end_ns": _num(b[0]),
                    }
                )
        elif len(trans) > 1:
            out.append(
                {
                    "signal": o["id"],
                    "kind": "dynamic",
                    "t_start_ns": _num(trans[0][0]),
                    "t_end_ns": _num(trans[-1][0]),
                }
            )
    return out


# ------------------------------------------------------------- truth + expression


def _row_assign(vars_: list[str], idx: int) -> dict[str, int]:
    n = len(vars_)
    return {v: (idx >> (n - 1 - k)) & 1 for k, v in enumerate(vars_)}


def truth_table(logic: dict[str, Any]) -> dict[str, Any]:
    vars_ = [i["id"] for i in logic["inputs"]]
    mins: dict[str, list[int]] = {o["id"]: [] for o in logic["outputs"]}
    for idx in range(2 ** len(vars_)):
        vals = evaluate(logic, _row_assign(vars_, idx))
        for o in logic["outputs"]:
            if vals[o["id"]]:
                mins[o["id"]].append(idx)
    return {
        "vars": vars_,
        "outputs": mins,
        "expr": {k: _sop_expr(vars_, v) for k, v in mins.items()},
    }


def _sop_expr(vars_: list[str], minterms: list[int]) -> str:
    n = len(vars_)
    if not minterms:
        return "0"
    if len(minterms) == 2**n:
        return "1"
    if n == 1:
        return vars_[0]  # only minterm 1 is possible here
    from electrical_engineer.engines.solvers.electronics import kmap_minimize

    sop = kmap_minimize(float(n), minterms, [])["sop"]
    sep = "" if all(len(v) == 1 for v in vars_) else "·"
    names = {"ABCDEF"[k]: v for k, v in enumerate(vars_)}
    terms = []
    for term in sop.split(" + "):
        lits: list[str] = []
        for ch in term:
            if ch == "'":
                lits[-1] += "'"
            else:
                lits.append(names.get(ch, ch))
        terms.append(sep.join(lits))
    return " + ".join(terms)


# ------------------------------------------------------------- SOP recognition


def _literal(logic_gates: dict[str, dict[str, Any]], inputs: set[str], node: str) -> tuple[str, bool] | None:
    if node in inputs:
        return node, True
    g = logic_gates.get(node)
    if g and g["type"] == "NOT" and g["inputs"][0] in inputs:
        return g["inputs"][0], False
    return None


def sop_terms(logic: dict[str, Any], output_id: str) -> list[dict[str, bool]] | None:
    """Product terms {var: polarity} if the output is a two-level SOP, else None."""
    gates = {g["id"]: g for g in logic["gates"]}
    inputs = {i["id"] for i in logic["inputs"]}
    out = next((o for o in logic["outputs"] if o["id"] == output_id), None)
    if out is None:
        return None

    def term_of(node: str) -> dict[str, bool] | None:
        lit = _literal(gates, inputs, node)
        if lit:
            return {lit[0]: lit[1]}
        g = gates.get(node)
        if not g or g["type"] != "AND":
            return None
        term: dict[str, bool] = {}
        for s in g["inputs"]:
            l2 = _literal(gates, inputs, s)
            if l2 is None or term.get(l2[0], l2[1]) != l2[1]:
                return None
            term[l2[0]] = l2[1]
        return term

    src = gates.get(out["from"])
    if src and src["type"] == "OR":
        terms = [term_of(s) for s in src["inputs"]]
        return None if any(t is None for t in terms) else [t for t in terms if t is not None]
    one = term_of(out["from"])
    return None if one is None else [one]


def _term_str(vars_: list[str], term: dict[str, bool]) -> str:
    sep = "" if all(len(v) == 1 for v in vars_) else "·"
    return sep.join(v if term[v] else v + "'" for v in vars_ if v in term)


def _consensus(logic: dict[str, Any], hazard: dict[str, Any]) -> dict[str, bool] | None:
    if hazard.get("kind") != "static-1":
        return None
    terms = sop_terms(logic, str(hazard.get("output")))
    if terms is None:
        return None
    changing = str(hazard.get("changing"))
    fixed = {str(k): int(v) for k, v in (hazard.get("fixed") or {}).items()}

    def covers(t: dict[str, bool], x: int) -> bool:
        a = {**fixed, changing: x}
        return all(a.get(v) == int(p) for v, p in t.items())

    t0 = next((t for t in terms if covers(t, 0)), None)
    t1 = next((t for t in terms if covers(t, 1)), None)
    if t0 is None or t1 is None or t0 is t1:
        return None
    merged = {v: p for v, p in {**t0, **t1}.items() if v != changing}
    for v in merged:  # conflicting literal -> no consensus term
        if v in t0 and v in t1 and t0[v] != t1[v]:
            return None
    return merged


# ---------------------------------------------------------------------- hazards


def scan_hazards(logic: dict[str, Any]) -> list[dict[str, Any]]:
    """Exhaustive single-input-change scan; deterministic order."""
    vars_ = [i["id"] for i in logic["inputs"]]
    n = len(vars_)
    found: dict[tuple, dict[str, Any]] = {}
    for idx in range(2**n):
        row = _row_assign(vars_, idx)
        for ch in vars_:
            hist = simulate_events(logic, row, [(0.0, ch, 1 - row[ch])])
            for o in logic["outputs"]:
                ev = hist[o["id"]]
                v0, vf, trans = ev[0][1], ev[-1][1], len(ev) - 1
                if v0 == vf and trans > 0:
                    kind = f"static-{v0}"
                elif v0 != vf and trans > 1:
                    kind = "dynamic"
                else:
                    continue
                fixed = {v: row[v] for v in vars_ if v != ch}
                key = (o["id"], kind, ch, tuple(sorted(fixed.items())))
                if key in found:
                    continue
                lo = dict(row, **{ch: 0})
                hi = dict(row, **{ch: 1})
                m = sorted(int("".join(str(a[v]) for v in vars_), 2) for a in (lo, hi))
                hz = {
                    "output": o["id"],
                    "kind": kind,
                    "changing": ch,
                    "fixed": fixed,
                    "minterms": m,
                    "fix_term": None,
                    "fixable": False,
                    "direction": f"{row[ch]}->{1 - row[ch]}",
                    "initial": dict(row),
                }
                cons = _consensus(logic, hz)
                if cons is not None:
                    hz["fix_term"] = _term_str(vars_, cons)
                    hz["fixable"] = True
                found[key] = hz
    return sorted(
        found.values(),
        key=lambda h: (h["output"], h["kind"], h["changing"], h["minterms"]),
    )


def fix_hazard(logic_raw: dict[str, Any], hazard: dict[str, Any]) -> tuple[dict[str, Any], str | None]:
    """Add the consensus term to the output's OR gate. Returns (new_logic, added_gate)."""
    logic = parse_logic(logic_raw)
    cons = _consensus(logic, hazard)
    if cons is None:
        raise StudioError("hazard is not fixable: needs a static-1 hazard on a two-level SOP output")
    out = next(o for o in logic["outputs"] if o["id"] == hazard["output"])
    gates = {g["id"]: g for g in logic["gates"]}
    src = gates.get(out["from"])
    if src is None or src["type"] != "OR":
        raise StudioError("output is not driven by an OR gate")
    if len(src["inputs"]) >= 4:
        raise StudioError(f"OR gate {src['id']} already has 4 inputs")
    in_pos = {i["id"]: i for i in logic["inputs"]}
    ands = [gates[s] for s in src["inputs"] if s in gates and gates[s]["type"] == "AND"]

    def next_id(prefix: str) -> str:
        used = {g["id"] for g in logic["gates"]} | set(in_pos) | {o["id"] for o in logic["outputs"]}
        k = 1
        while f"{prefix}{k}" in used:
            k += 1
        return f"{prefix}{k}"

    # keep "g<N>" numbering moving forward (g7 after g6) rather than refilling gaps
    nums = [int(g["id"][1:]) for g in logic["gates"] if g["id"][:1] == "g" and g["id"][1:].isdigit()]
    new_gid = f"g{max(nums) + 1}" if nums else next_id("g")
    base_x = sum(g["x"] for g in ands) / len(ands) if ands else src["x"] - 160
    base_y = max((g["y"] for g in ands), default=src["y"]) + 80

    new_gates: list[dict[str, Any]] = []
    wires: list[str] = []
    for var in [i["id"] for i in logic["inputs"] if i["id"] in cons]:
        if cons[var]:
            wires.append(var)
            continue
        existing = next(
            (g["id"] for g in logic["gates"] if g["type"] == "NOT" and g["inputs"] == [var]), None
        )
        if existing:
            wires.append(existing)
            continue
        nid = next_id("n")
        used_new = {g["id"] for g in new_gates}
        while nid in used_new:
            nid = nid + "x"
        new_gates.append(
            {"id": nid, "type": "NOT", "inputs": [var], "tpd_ns": logic["default_tpd_ns"],
             "x": in_pos[var]["x"] + 80, "y": base_y}
        )
        wires.append(nid)
    if len(wires) > 4:
        raise StudioError("consensus term has more than 4 literals")
    if len(wires) == 1:
        added = wires[0] if new_gates else None
        feed = wires[0]
        new_list = new_gates
    else:
        new_list = new_gates + [
            {"id": new_gid, "type": "AND", "inputs": wires, "tpd_ns": logic["default_tpd_ns"],
             "x": base_x, "y": base_y}
        ]
        added = new_gid
        feed = new_gid
    if len(logic["gates"]) + len(new_list) > MAX_GATES:
        raise StudioError(f"at most {MAX_GATES} gates")
    src["inputs"] = src["inputs"] + [feed]
    logic["gates"] = logic["gates"] + new_list
    return parse_logic(logic), added


# ------------------------------------------------------------------ SOP -> netlist


def _parse_sop(expr: str, vars_: list[str]) -> list[dict[str, bool]]:
    names = sorted(vars_, key=lambda v: (-len(v), v))
    terms: list[dict[str, bool]] = []
    for raw in str(expr).replace("·", "").replace("*", "").split("+"):
        text = raw.replace(" ", "")
        if not text:
            raise StudioError(f"empty term in {expr!r}")
        if text in ("0", "1"):
            raise StudioError("constant outputs are not supported")
        term: dict[str, bool] = {}
        pos = 0
        while pos < len(text):
            name = next((v for v in names if text.startswith(v, pos)), None)
            if name is None:
                raise StudioError(f"unknown variable at {text[pos:]!r} in {expr!r}")
            pos += len(name)
            pol = True
            while pos < len(text) and text[pos] in "'!":
                pol = not pol
                pos += 1
            if term.get(name, pol) != pol:
                term = {}
                break
            term[name] = pol
        if term:
            terms.append(term)
    if not terms:
        raise StudioError(f"expression {expr!r} is identically 0")
    return terms


def from_sop(vars_in: list[str], outputs: dict[str, str], tpd_ns: float = DEFAULT_TPD_NS) -> dict[str, Any]:
    """Build a two-level (NOT -> AND -> OR) netlist from SOP strings."""
    vars_ = [str(v) for v in vars_in]
    if not 1 <= len(vars_) <= MAX_INPUTS or len(set(vars_)) != len(vars_):
        raise StudioError(f"vars must be 1..{MAX_INPUTS} unique names")
    if not 1 <= len(outputs) <= MAX_OUTPUTS:
        raise StudioError(f"need 1..{MAX_OUTPUTS} outputs")
    tpd = _tpd(tpd_ns, DEFAULT_TPD_NS, "from_sop")
    parsed = {name: _parse_sop(expr, vars_) for name, expr in outputs.items()}
    inputs = [{"id": v, "x": 0, "y": k * 80} for k, v in enumerate(vars_)]
    gates: list[dict[str, Any]] = []
    nots: dict[str, str] = {}
    counters = {"n": 0, "g": 0}

    def add(prefix: str, gtype: str, srcs: list[str], x: int, y: float) -> str:
        counters[prefix] += 1
        gid = f"{prefix}{counters[prefix]}"
        gates.append({"id": gid, "type": gtype, "inputs": srcs, "tpd_ns": tpd, "x": x, "y": y})
        return gid

    def reduce(gtype: str, nodes: list[str], x: int, y: float) -> str:
        while len(nodes) > 1:
            nodes = [
                add("g", gtype, nodes[k:k + 4], x, y + k * 20) if len(nodes[k:k + 4]) > 1 else nodes[k]
                for k in range(0, len(nodes), 4)
            ]
        return nodes[0]

    ands: dict[tuple, str] = {}
    out_src: dict[str, str] = {}
    all_terms = [t for ts in parsed.values() for t in ts]
    for v in vars_:  # NOT column first so ids are n1.. in input order
        if any(t.get(v) is False for t in all_terms):
            nots[v] = add("n", "NOT", [v], 160, vars_.index(v) * 80 + 40)
    for oname, terms in parsed.items():
        feeds: list[str] = []
        for term in terms:
            key = tuple(sorted(term.items()))
            if key not in ands:
                lits = [(nots[v] if not term[v] else v) for v in vars_ if v in term]
                ands[key] = lits[0] if len(lits) == 1 else reduce("AND", lits, 320, len(ands) * 100)
            feeds.append(ands[key])
        feeds = list(dict.fromkeys(feeds))
        out_src[oname] = reduce("OR", feeds, 480, len(out_src) * 100 + 20)
    outputs_l = [
        {"id": name, "from": out_src[name], "x": 640, "y": k * 100 + 20}
        for k, name in enumerate(outputs)
    ]
    return parse_logic(
        {"inputs": inputs, "gates": gates, "outputs": outputs_l, "default_tpd_ns": tpd}
    )


# ------------------------------------------------------------------------ analyze


def _stimulus(logic: dict[str, Any], stim: Any, crit: float) -> tuple[dict[str, int], str, float, float]:
    ids = [i["id"] for i in logic["inputs"]]
    stim = stim if isinstance(stim, dict) else {}
    init_in = stim.get("initial") if isinstance(stim.get("initial"), dict) else {}
    initial = {i: 0 for i in ids}
    for k, v in init_in.items():
        if k not in initial:
            raise StudioError(f"stimulus.initial names unknown input {k!r}")
        if int(v) not in (0, 1):
            raise StudioError("stimulus values must be 0 or 1")
        initial[k] = int(v)
    toggle = str(stim.get("toggle") or ids[0])
    if toggle not in initial:
        raise StudioError(f"stimulus.toggle {toggle!r} is not an input")
    at = float(stim.get("at_ns") if stim.get("at_ns") is not None else 10.0)
    if at < 0:
        raise StudioError("stimulus.at_ns must be >= 0")
    t_end = float(stim.get("t_end_ns") if stim.get("t_end_ns") is not None else at + 2 * crit + 10)
    return initial, toggle, at, t_end


def analyze(logic_raw: dict[str, Any], stimulus: dict[str, Any] | None = None) -> dict[str, Any]:
    logic = parse_logic(logic_raw)
    st = static_timing(logic)
    crit = float(st["critical_path"]["delay_ns"])
    initial, toggle, at, t_end = _stimulus(logic, stimulus, crit)
    hist = simulate_events(logic, initial, [(at, toggle, 1 - initial[toggle])])
    signals = []
    for i in logic["inputs"]:
        signals.append({"id": i["id"], "kind": "input", "events": _clean_events(hist[i["id"]], t_end)})
    for gid in levelize(logic):
        signals.append({"id": gid, "kind": "gate", "events": _clean_events(hist[gid], t_end)})
    for o in logic["outputs"]:
        signals.append({"id": o["id"], "kind": "output", "events": _clean_events(hist[o["id"]], t_end)})
    truth = truth_table(logic)

    # steady state: from all-zero, slam every input to each row at once and let it settle
    vars_ = truth["vars"]
    bad: list[int] = []
    for idx in range(2 ** len(vars_)):
        row = _row_assign(vars_, idx)
        h = simulate_events(logic, {v: 0 for v in vars_}, [(0.0, v, 1) for v in vars_ if row[v]])
        want = evaluate(logic, row)
        if any(h[o["id"]][-1][1] != want[o["id"]] for o in logic["outputs"]):
            bad.append(idx)
    n_rows = 2 ** len(vars_)
    checks = [
        {
            "id": "steady_state_matches_truth",
            "ok": not bad,
            "detail": (
                f"event sim settles to the boolean value for all {n_rows} input rows"
                if not bad
                else f"event sim disagrees with boolean evaluation at rows {bad}"
            ),
        },
        {"id": "no_combinational_loop", "ok": True},
    ]
    return {
        "ok": True,
        "unchecked": not all(c["ok"] for c in checks),
        "schema": TIMING_SCHEMA,
        "static": st,
        "truth": truth,
        "waveforms": {"t_end_ns": _num(t_end), "signals": signals},
        "glitches": _glitches(logic, hist),
        "hazards": scan_hazards(logic),
        "checks": checks,
    }
