"""Derive transition table from FSM graph and the reverse."""

from __future__ import annotations

from typing import Any

from electrical_engineer.digital_studio.schema import StudioError, parse_diagram


def input_combinations(n_bits: int) -> list[str]:
    if n_bits < 1:
        return ["0"]
    return [format(i, f"0{n_bits}b") for i in range(2**n_bits)]


def table_from_fsm(diagram: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    n_bits = max(1, len(d["inputs"]))
    combos = input_combinations(n_bits)
    by_key: dict[tuple[str, str], dict[str, Any]] = {}
    for t in d["fsm"]["transitions"]:
        key = (t["from"], t["input"])
        by_key[key] = {
            "state": t["from"],
            "input": t["input"],
            "next": t["to"],
            "output": t.get("output"),
        }
    machine = d["meta"].get("machine_type") or "moore"
    rows: list[dict[str, Any]] = []
    for s in d["fsm"]["states"]:
        for inp in combos:
            hit = by_key.get((s["id"], inp))
            if hit:
                out = hit["output"]
                if machine == "moore":
                    # Moore row output is next-state output when known
                    next_st = next((x for x in d["fsm"]["states"] if x["id"] == hit["next"]), None)
                    out = (next_st or {}).get("output")
                rows.append(
                    {
                        "state": s["id"],
                        "input": inp,
                        "next": hit["next"],
                        "output": out,
                    }
                )
            else:
                rows.append({"state": s["id"], "input": inp, "next": "", "output": None})
    d["transition_table"] = {"rows": rows}
    d["meta"]["sync"] = "from_fsm"
    return d


def fsm_from_table(diagram: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    states = {s["id"]: s for s in d["fsm"]["states"]}
    transitions: list[dict[str, Any]] = []
    n = 0
    for row in d["transition_table"]["rows"]:
        st = row["state"]
        nxt = row["next"]
        if not st or not nxt or st not in states or nxt not in states:
            continue
        n += 1
        transitions.append(
            {
                "id": f"t{n}",
                "from": st,
                "to": nxt,
                "input": row["input"],
                "output": row.get("output"),
            }
        )
    if len(transitions) > 32:
        raise StudioError("at most 32 transitions")
    # Preserve state geometry
    d["fsm"]["transitions"] = transitions
    d["meta"]["sync"] = "from_table"
    return d
