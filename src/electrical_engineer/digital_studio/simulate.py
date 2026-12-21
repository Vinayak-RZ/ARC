"""FSM sequence simulation and combinational evaluate."""

from __future__ import annotations

from typing import Any

from electrical_engineer.digital_studio.schema import MAX_SIM_LEN, StudioError, parse_diagram
from electrical_engineer.digital_studio.validate import validate


def _lookup_transition(
    transitions: list[dict[str, Any]], state: str, inp: str
) -> dict[str, Any] | None:
    hits = [t for t in transitions if t["from"] == state and t["input"] == inp]
    if not hits:
        return None
    if len({t["to"] for t in hits}) > 1:
        raise StudioError(f"nondeterministic at {state}/{inp}")
    return hits[0]


def simulate_sequence(diagram: dict[str, Any], input_string: str) -> dict[str, Any]:
    d = parse_diagram(diagram)
    check = validate(d)
    if not check["ok"]:
        return {
            "ok": False,
            "errors": check["errors"],
            "warnings": check["warnings"],
            "trace": [],
            "waveform": {},
            "final_state": None,
            "output_string": "",
        }
    if not d["fsm"]["states"]:
        return {
            "ok": False,
            "errors": ["no FSM to simulate"],
            "warnings": [],
            "trace": [],
            "waveform": {},
            "final_state": None,
            "output_string": "",
        }
    raw = str(input_string or "").strip()
    if len(raw) > MAX_SIM_LEN:
        raise StudioError(f"input_string longer than {MAX_SIM_LEN}")
    n_bits = max(1, len(d["inputs"]))
    # Single-bit: string of 0/1. Multi-bit: space-separated tokens.
    if n_bits == 1:
        tokens = list(raw) if raw else []
        if any(c not in "01" for c in tokens):
            raise StudioError("single-bit input_string must be 0/1 characters")
    else:
        tokens = raw.split() if raw else []
        for tok in tokens:
            if len(tok) != n_bits or any(c not in "01" for c in tok):
                raise StudioError(f"each token must be {n_bits}-bit 0/1")

    initial = next(s for s in d["fsm"]["states"] if s.get("initial"))
    by_id = {s["id"]: s for s in d["fsm"]["states"]}
    machine = d["meta"].get("machine_type") or "moore"
    state = initial["id"]
    trace: list[dict[str, Any]] = []
    outputs: list[str] = []
    state_series = [state]
    in_series: list[str] = []
    out_series: list[str] = []

    for t, inp in enumerate(tokens):
        edge = _lookup_transition(d["fsm"]["transitions"], state, inp)
        if edge is None:
            return {
                "ok": False,
                "errors": [f"no transition from {state} on {inp} at t={t}"],
                "warnings": check["warnings"],
                "trace": trace,
                "waveform": {},
                "final_state": state,
                "output_string": "".join(outputs),
            }
        nxt = edge["to"]
        if machine == "mealy":
            out = str(edge.get("output") if edge.get("output") is not None else "0")
        else:
            out = str(by_id[nxt].get("output") if by_id[nxt].get("output") is not None else "0")
        trace.append(
            {"t": t, "state": state, "input": inp, "next": nxt, "output": out, "transition_id": edge["id"]}
        )
        outputs.append(out)
        in_series.append(inp)
        out_series.append(out)
        state = nxt
        state_series.append(state)

    waveform = {
        "states": state_series,
        "inputs": {d["inputs"][0] if n_bits == 1 else "in": in_series},
        "outputs": {d["outputs"][0] if d["outputs"] else "z": out_series},
    }
    return {
        "ok": True,
        "errors": [],
        "warnings": check["warnings"],
        "trace": trace,
        "waveform": waveform,
        "final_state": state,
        "output_string": "".join(outputs),
    }


def evaluate_combinational(diagram: dict[str, Any], *, sop: str | None = None) -> dict[str, Any]:
    """Evaluate SOP (or minterm cover) against all 2^n rows; return mismatches."""
    from electrical_engineer.digital_studio.minimize import minimize_diagram

    d = parse_diagram(diagram)
    n = int(d["combinational"]["n_vars"])
    mt = {int(x) for x in d["combinational"]["minterms"]}
    dc = {int(x) for x in d["combinational"]["dont_cares"]}
    var_names = list(d["combinational"]["var_names"])
    if sop is None:
        var_names = list("ABCDEF"[:n])  # kmap_minimize always names variables A..F
        minimized = minimize_diagram(d)
        if not minimized.get("ok"):
            return minimized
        sop = str(minimized.get("sop") or "")
    terms = _parse_sop_terms(sop, var_names)
    mismatches: list[dict[str, Any]] = []
    for i in range(2**n):
        if i in dc:
            continue
        expected = 1 if i in mt else 0
        bits = {v: (i >> (n - 1 - k)) & 1 for k, v in enumerate(var_names)}
        got = 1 if any(all(bits[v] == pol for v, pol in t) for t in terms) else 0
        if got != expected:
            mismatches.append({"index": i, "expected": expected, "got": got})
    return {
        "ok": True,
        "sop": sop,
        "mismatches": mismatches,
        "n_rows": 2**n,
    }


def _parse_sop_terms(sop: str, var_names: list[str]) -> list[list[tuple[str, int]]]:
    """Parse "AB' + C" into [[(A,1),(B,0)],[(C,1)]]; "0" is no terms, "1" is one empty term."""
    text = sop.strip()
    if text in ("", "0"):
        return []
    names = sorted(var_names, key=lambda v: (-len(v), v))
    terms: list[list[tuple[str, int]]] = []
    for raw in text.replace("·", "").replace("*", "").split("+"):
        t = raw.replace(" ", "")
        lits: list[tuple[str, int]] = []
        pos = 0
        while pos < len(t) and t != "1":
            name = next((v for v in names if t.startswith(v, pos)), None)
            if name is None:
                raise StudioError(f"cannot parse SOP term {raw.strip()!r}")
            pos += len(name)
            pol = 1
            while pos < len(t) and t[pos] in "'!":
                pol ^= 1
                pos += 1
            lits.append((name, pol))
        terms.append(lits)
    return terms
