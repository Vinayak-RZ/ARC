"""Validate Digital Studio diagrams."""

from __future__ import annotations

from typing import Any

from electrical_engineer.digital_studio.schema import parse_diagram
from electrical_engineer.digital_studio.sync import input_combinations, table_from_fsm


def validate(diagram: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    errors: list[str] = []
    warnings: list[str] = []
    states = d["fsm"]["states"]
    transitions = d["fsm"]["transitions"]
    if not states and d.get("seq"):
        return {"ok": True, "errors": [], "warnings": ["no FSM states (sequential timing mode)"]}
    if not states and d.get("logic"):
        return {"ok": True, "errors": [], "warnings": ["no FSM states (logic & timing mode)"]}
    if not states:
        # Combinational-only sessions are allowed
        if d["meta"].get("active_panel") in ("kmap", "truth") or d["combinational"]["minterms"]:
            return {"ok": True, "errors": [], "warnings": ["no FSM states (combinational mode)"]}
        errors.append("add at least one state")
        return {"ok": False, "errors": errors, "warnings": warnings}

    initials = [s for s in states if s.get("initial")]
    if len(initials) != 1:
        errors.append("exactly one initial state required")

    machine = d["meta"].get("machine_type") or "moore"
    n_bits = max(1, len(d["inputs"]))
    combos = set(input_combinations(n_bits))

    key_map: dict[tuple[str, str], list[str]] = {}
    for t in transitions:
        if t["input"] not in combos and len(t["input"]) != n_bits:
            warnings.append(f"transition {t['id']} input {t['input']!r} not in {n_bits}-bit combos")
        if machine == "moore" and t.get("output") not in (None, ""):
            warnings.append(f"Moore transition {t['id']} should not carry output (use state output)")
        if machine == "mealy" and t.get("output") in (None, ""):
            warnings.append(f"Mealy transition {t['id']} missing output")
        key_map.setdefault((t["from"], t["input"]), []).append(t["to"])

    for (st, inp), targets in key_map.items():
        if len(set(targets)) > 1:
            errors.append(f"nondeterministic: state {st} input {inp} → {targets}")

    for s in states:
        for inp in combos:
            if (s["id"], inp) not in key_map:
                warnings.append(f"incomplete: no transition from {s['id']} on {inp}")

    # Reachability from initial
    if initials:
        start = initials[0]["id"]
        seen = {start}
        stack = [start]
        adj: dict[str, list[str]] = {s["id"]: [] for s in states}
        for t in transitions:
            adj[t["from"]].append(t["to"])
        while stack:
            cur = stack.pop()
            for nxt in adj.get(cur, []):
                if nxt not in seen:
                    seen.add(nxt)
                    stack.append(nxt)
        for s in states:
            if s["id"] not in seen:
                warnings.append(f"unreachable state {s['id']}")

    # Table vs graph when both populated
    derived = table_from_fsm(d)
    derived_rows = {
        (r["state"], r["input"]): (r["next"], r.get("output"))
        for r in derived["transition_table"]["rows"]
        if r.get("next")
    }
    for r in d["transition_table"]["rows"]:
        if not r.get("next"):
            continue
        key = (r["state"], r["input"])
        if key not in derived_rows:
            errors.append(f"table row {key} missing from FSM graph")
        elif derived_rows[key][0] != r["next"]:
            errors.append(
                f"table≠graph at {key}: table→{r['next']} graph→{derived_rows[key][0]}"
            )

    return {"ok": not errors, "errors": errors, "warnings": warnings}
