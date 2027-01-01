"""Reduce studio diagrams to LTI models via python-control (BSD)."""

from __future__ import annotations

from functools import cache
from typing import Any

import numpy as np

from electrical_engineer.control_studio.library import (
    dc_motor_tf,
    first_order_tf,
    num_param,
    pid_tf,
)
from electrical_engineer.control_studio.schema import SOURCE_TYPES, StudioError, parse_diagram
from electrical_engineer.engines.block_diagram import _parse_tf, compose_plant, plant_problem_dict

_KIND_NAMES = {
    "transfer_function": "G(s)",
    "plant_first_order": "Plant",
    "plant_dc_motor": "DC motor",
    "plant_agc_area": "AGC area",
    "pid": "PID",
    "lead_lag": "Lead-lag",
}


def _names(diagram: dict[str, Any]) -> dict[str, str]:
    """{block id: the name drawn on the block} (blockTitle in the page), with the id added when two share one."""
    names = {}
    for b in diagram["blocks"]:
        label, kind = str(b.get("label") or "").strip(), b["type"]
        own = label and label != kind and "_" not in label
        names[b["id"]] = label if own else _KIND_NAMES.get(kind, kind.replace("_", " ").capitalize())
    drawn = list(names.values())
    return {bid: f"{n} ({bid})" if drawn.count(n) > 1 else n for bid, n in names.items()}


def _block_tf(block: dict[str, Any], name: str = ""):
    import control

    btype = block["type"]
    p = block.get("params") or {}
    if btype in ("scope", "sum", "saturation"):  # saturation: gain 1 between its limits, see reduce_diagram
        return control.tf([1.0], [1.0])
    if btype == "gain":
        k = num_param(p, "k", "gain", default=1.0)
        return control.tf([k], [1.0])
    if btype == "transfer_function":
        return _parse_tf({"tf": p.get("tf"), "num": p.get("num"), "den": p.get("den")})
    if btype == "plant_first_order":
        return first_order_tf(p)
    if btype == "plant_dc_motor":
        return dc_motor_tf(p)
    if btype == "pid":
        return pid_tf(p)
    if btype == "lead":
        alpha = num_param(p, "alpha", default=2.0)
        tau = num_param(p, "tau", default=0.1)
        return control.tf([alpha * tau, 1.0], [tau, 1.0])
    if btype == "lag":
        beta = num_param(p, "beta", default=5.0)
        tau = num_param(p, "tau", default=1.0)
        return control.tf([tau, 1.0], [beta * tau, 1.0])
    if btype == "lead_lag":
        alpha = num_param(p, "alpha", default=2.0)
        beta = num_param(p, "beta", default=5.0)
        tau_lead = num_param(p, "tau", default=0.1)
        tau_lag = num_param(p, "tau_lag", default=1.0)
        lead = control.tf([alpha * tau_lead, 1.0], [tau_lead, 1.0])
        lag = control.tf([tau_lag, 1.0], [beta * tau_lag, 1.0])
        return control.series(lead, lag)
    if btype == "integrator":
        return control.tf([1.0], [1.0, 0.0])
    if btype == "derivative":
        return control.tf([1.0, 0.0], [1.0])
    if btype == "delay":
        tau = num_param(p, "tau_s", "tau", default=0.1)
        order = max(1, int(p.get("order") or 1))
        num, den = control.pade(tau, order)
        return control.tf(num, den)
    if btype == "state_space" and "A" in p and "B" in p and "C" in p and "D" in p:
        return control.tf(control.ss(p["A"], p["B"], p["C"], p["D"]))
    error = StudioError(f"block {name or block['id']} ({btype}) has no linear model, so this diagram cannot be reduced")
    error.plain = f"Arc has no linear model for {name or block['id']}"  # what the page says: no type names
    raise error


def _input_sign(block: dict[str, Any], port: str, name: str) -> float:
    """Sign a block gives the signal at ``port``: position n of ``signs`` belongs to input n of a sum."""
    if block["type"] != "sum":
        return 1.0
    raw = str((block.get("params") or {}).get("signs") or "+-")
    signs = "++" if raw == "trap_plus_plus" else [c for c in raw if c in "+-"]
    names = {"in": 0, "ref": 0, "pos": 0, "feedback": 1, "fb": 1, "neg": 1}
    idx = int(port[2:]) - 1 if port[:2] == "in" and port[2:].isdigit() else names.get(port, -1)
    if not 0 <= idx < len(signs):
        raise StudioError(f"sum {name} has no sign for input '{port}': use in1, in2 (or feedback)")
    return -1.0 if signs[idx] == "-" else 1.0


def _reach(starts: list[str], edges: dict[str, list[str]]) -> dict[str, str | None]:
    """Breadth-first from ``starts``: {block: the block it was reached from}, nearest first."""
    parent: dict[str, str | None] = dict.fromkeys(starts)
    queue = list(parent)
    for cur in queue:
        for nxt in edges.get(cur, []):
            if nxt not in parent:
                parent[nxt] = cur
                queue.append(nxt)
    return parent


def _setpoint_sources(
    sources: list[str],
    by_id: dict[str, dict[str, Any]],
    succ: dict[str, list[str]],
    inputs: dict[str, list[tuple[str, str]]],
) -> list[str]:
    """The sources that enter the loop at a sum where a signal from the loop is subtracted.

    A disturbance is added further round the loop, so it does not; block order plays no part.
    """
    looped = {b for b in by_id if b in _reach(succ.get(b, []), succ)}
    outside = {b: after for b, after in succ.items() if b not in looped}  # stop where the loop starts

    def closes(bid: str) -> bool:
        try:
            return by_id[bid]["type"] == "sum" and any(
                src in looped and _input_sign(by_id[bid], port, bid) < 0 for port, src in inputs.get(bid, [])
            )
        except StudioError:  # a wire on a port with no sign: the reduction reports it
            return False

    return [s for s in sources if any(b in looped and closes(b) for b in _reach([s], outside))]


def _det(rows: list[dict[int, Any]]):
    """Determinant of a sparse polynomial matrix, rows as {column: coefficients, highest power first}.

    Row expansion with shared minors. Taking next the row that leaves the fewest columns half used
    keeps the number of distinct minors small, even for deeply nested loops.
    """
    left = set(range(len(rows)))
    order: list[int] = []
    seen: set[int] = set()
    while left:
        best = min(left, key=lambda r: (len(seen | set(rows[r])), r))
        order.append(best)
        left.remove(best)
        seen |= set(rows[best])
        seen -= {c for c in seen if not any(c in rows[r] for r in left)}
    # The same permutation on rows and columns leaves the determinant unchanged.
    place = {r: i for i, r in enumerate(order)}
    grid = [{place[c]: poly for c, poly in rows[r].items()} for r in order]
    last = {c: i for i, row in enumerate(grid) for c in row}

    @cache
    def minor(i: int, used: frozenset[int]):
        if i == len(grid):
            return np.array([1.0])
        total = np.array([0.0])
        free = [c for c in grid[i] if c not in used]
        due = [c for c in free if last[c] == i]  # no later row can cover these
        for col in due or free:
            if len(due) > 1:
                break
            term = np.polymul(grid[i][col], minor(i + 1, used | {col}))
            odd = (col - sum(u < col for u in used)) % 2
            total = np.polysub(total, term) if odd else np.polyadd(total, term)
        return total

    return minor(0, frozenset())


def reduce_diagram(diagram: dict[str, Any], source: str | None = None) -> dict[str, Any]:
    """Solve the wired block graph.

    Every block obeys den*y = num*(signed sum of its inputs), a linear system in polynomials of s.
    Its determinant is the characteristic polynomial of the whole diagram (every inner loop, no
    cancellation), and Cramer's rule gives the output. The answer does not depend on wire order.

    The answer is for one source with every other source at zero: ``source``, or else the setpoint
    (the first drawn if the wiring does not single one out).
    """
    diagram = parse_diagram(diagram)
    by_id = {b["id"]: b for b in diagram["blocks"]}
    succ: dict[str, list[str]] = {}
    pred: dict[str, list[str]] = {}
    inputs: dict[str, list[tuple[str, str]]] = {}
    for w in diagram["wires"]:
        src = w["from"].split(":", 1)[0]
        dst, port = w["to"].split(":", 1)
        inputs.setdefault(dst, []).append((port, src))
        succ.setdefault(src, []).append(dst)
        pred.setdefault(dst, []).append(src)

    # The output is the signal a scope shows. A scope may also overlay the reference or the error.
    shown = [s for b in diagram["blocks"] if b["type"] == "scope" for _, s in inputs.get(b["id"], [])]
    shown.sort(key=lambda s: by_id[s]["type"] in ("sum", *SOURCE_TYPES))
    if not shown:
        raise StudioError("wire a scope to the output signal")
    output = shown[0]
    upstream = _reach([output], pred)
    sources = [b["id"] for b in diagram["blocks"] if b["type"] in SOURCE_TYPES and b["id"] in upstream]
    setpoints = sources
    if len(sources) > 1:
        setpoints = _setpoint_sources(sources, by_id, succ, inputs)
        sources = setpoints + [s for s in sources if s not in setpoints]
    entry = [source] if source else sources[:1]
    names = _names(diagram)
    if not any(b["type"] in SOURCE_TYPES for b in diagram["blocks"]):
        # No source drawn at all: the reference is a unit step into the first sum.
        entry = [b["id"] for b in diagram["blocks"] if b["type"] == "sum" and b["id"] in upstream][:1]
    if not entry or output in sources:
        raise StudioError("no block between a source and the scope")
    keep = [bid for bid in _reach(entry, succ) if bid in upstream and bid not in sources]
    col = {bid: i for i, bid in enumerate(keep)}

    reasons = []
    rows, drive = [], []
    for bid in keep:
        block = by_id[bid]
        if block["type"] == "saturation":
            reasons.append(f"{names[bid]} is treated as gain 1: valid only while its input stays inside the limits")
        try:
            sys = _block_tf(block, names[bid])
        except StudioError:
            raise
        except (ValueError, TypeError) as exc:
            if source is None:
                raise
            raise StudioError(f"{names[bid]} has a value Arc cannot read") from exc
        num, den = sys.num[0][0], sys.den[0][0]
        row = {col[bid]: den}
        ref = np.array([0.0]) if sources else num * float(bid == entry[0])
        wired = inputs.get(bid, [])
        if len({port for port, _ in wired} if block["type"] == "sum" else wired[:1]) < len(wired):
            raise StudioError(f"block {names[bid]} has two wires on one input: join them with a sum block")
        for port, src in wired:
            signed = num * _input_sign(block, port, names[bid])
            if src == entry[0] and sources:
                ref = np.polyadd(ref, signed)
            elif src in col:
                row[col[src]] = np.polysub(row.get(col[src], [0.0]), signed)
        rows.append(row)
        drive.append(ref)

    den = _det(rows)
    if not np.any(den):
        raise StudioError("algebraic loop with gain 1 has no solution")
    out = col[output]
    num = _det([{**row, out: ref} for row, ref in zip(rows, drive)])

    # Loop gain: cut the loop at the output of the first sum the reference meets. The determinant is
    # linear in that sum's row, so 1 + L = (own term + fed-back terms) / own term.
    loop, sum_id = None, None
    for i, bid in enumerate(keep):
        if by_id[bid]["type"] == "sum":
            fed_back = _det([*rows[:i], {c: p for c, p in rows[i].items() if c != i}, *rows[i + 1 :]])
            if np.any(fed_back):
                loop, sum_id = (fed_back, _det([*rows[:i], {i: rows[i][i]}, *rows[i + 1 :]])), bid
                break
    chain: list[str] = []
    feedback = None
    if sum_id:
        parent = _reach([sum_id], succ)
        feedback = next((s for _, s in inputs[sum_id] if s in parent), None)
    else:
        parent = _reach(entry, succ)
    cur: str | None = output
    while cur:
        if by_id[cur]["type"] not in ("sum", "scope", *SOURCE_TYPES):
            chain.insert(0, cur)
        cur = parent[cur]
    return {
        "num": num,
        "den": den,
        "loop": loop,
        "forward_chain": chain,
        "feedback": feedback,
        "source": by_id[entry[0]] if sources else None,
        "sources": sources,
        "has_setpoint": len(setpoints) == 1,
        "output": output,
        "unchecked_reasons": reasons,
    }


def compose_closed_loop(diagram: dict[str, Any]):
    """Return (lti_sys, summary dict). A non-empty ``unchecked_reasons`` means the result is not checked."""
    import control

    diagram = parse_diagram(diagram)
    try:
        r = reduce_diagram(diagram)
        mode = "wired_unity" if r["loop"] else "wired_open"
        keys = ("forward_chain", "feedback", "source", "output", "unchecked_reasons")
        return control.tf(r["num"], r["den"]), {"mode": mode, **{k: r[k] for k in keys}}
    except StudioError as exc:
        # A model stated in meta still answers, but nothing ties it to the blocks on the canvas.
        why = getattr(exc, "plain", exc)
        saved = f"{why}, so the numbers come from the model saved with this diagram, not from the blocks"
        reasons = [saved] if diagram["blocks"] else []
        meta = diagram["meta"]
        source = next((b for b in diagram["blocks"] if b["type"] in SOURCE_TYPES), None)
        drawn = [b["id"] for b in diagram["blocks"] if b["type"] in SOURCE_TYPES]
        if len(drawn) > 1:
            reasons.append(only_first_source(diagram, drawn, "the model saved with this diagram has one input"))
        if isinstance(meta.get("unity_feedback"), dict):
            legacy = meta["unity_feedback"]
            sys, meta_c = compose_plant(legacy)
            return sys, {
                "mode": "unity_feedback_meta",
                **meta_c,
                **plant_problem_dict(legacy),
                "source": source,
                "unchecked_reasons": reasons,
            }
        if isinstance(meta.get("num"), list) and isinstance(meta.get("den"), list):
            return control.tf(meta["num"], meta["den"]), {
                "mode": "explicit_tf",
                "num": meta["num"],
                "den": meta["den"],
                "source": source,
                "unchecked_reasons": reasons,
            }
        raise StudioError(f"cannot compose diagram: {exc}") from exc


def other_source_responses(diagram: dict[str, Any]) -> tuple[list[tuple[dict[str, Any], str, Any]], list[str]]:
    """[(source block, its name, T(s) from it to the output)] for each source after the first.

    The system is linear, so the response to all sources together is the sum of the response to each.
    """
    import control

    diagram = parse_diagram(diagram)
    names = _names(diagram)
    responses, reasons = [], []
    for sid in reduce_diagram(diagram)["sources"][1:]:
        r = reduce_diagram(diagram, sid)
        responses.append((r["source"], names[sid], control.tf(r["num"], r["den"])))
        reasons += r["unchecked_reasons"]
    return responses, reasons


def only_first_source(diagram: dict[str, Any], sources: list[str], why: str) -> str:
    """The reason shown when the response to the other sources cannot be added to the first one's."""
    names = _names(parse_diagram(diagram))
    first, *rest = [names[s] for s in sources]
    return f"only the response to {first} is shown, not {', '.join(rest)}: {why}"


def open_loop_with_controller(diagram: dict[str, Any]):
    """Loop gain L(s) = C(s)G(s)H(s) around the outer loop, cut at the sum output."""
    import control

    r = reduce_diagram(diagram)
    if not r["loop"]:
        raise StudioError("no feedback loop to break")
    return control.tf(*r["loop"]), {"mode": "open_loop_cg", "forward_chain": r["forward_chain"]}
