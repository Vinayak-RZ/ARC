"""Parse and normalize arc.digital_studio.v1 diagrams."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

_CONTRACT = json.loads(
    Path(__file__).with_name("arc.digital_studio.v1.json").read_text(encoding="utf-8")
)
SCHEMA = str(_CONTRACT["properties"]["schema"]["const"])
MAX_STATES = int(_CONTRACT["properties"]["fsm"]["properties"]["states"]["maxItems"])
MAX_TRANSITIONS = int(_CONTRACT["properties"]["fsm"]["properties"]["transitions"]["maxItems"])
MAX_INPUT_BITS = int(_CONTRACT["properties"]["inputs"]["maxItems"])
MAX_SIM_LEN = 64


class StudioError(ValueError):
    pass


def parse_diagram(data: dict[str, Any] | None) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise StudioError("diagram must be an object")
    if data.get("schema") and data.get("schema") != SCHEMA:
        raise StudioError(f"unsupported schema {data.get('schema')}")
    inputs = [str(x) for x in (data.get("inputs") or ["x"])]
    outputs = [str(x) for x in (data.get("outputs") or ["z"])]
    if len(inputs) > MAX_INPUT_BITS:
        raise StudioError(f"at most {MAX_INPUT_BITS} input bits")
    fsm_raw = data.get("fsm") or {}
    if not isinstance(fsm_raw, dict):
        raise StudioError("fsm must be an object")
    states_in = fsm_raw.get("states") or []
    transitions_in = fsm_raw.get("transitions") or []
    if not isinstance(states_in, list) or not isinstance(transitions_in, list):
        raise StudioError("fsm.states and fsm.transitions must be lists")
    if len(states_in) > MAX_STATES:
        raise StudioError(f"at most {MAX_STATES} states")
    if len(transitions_in) > MAX_TRANSITIONS:
        raise StudioError(f"at most {MAX_TRANSITIONS} transitions")
    seen: set[str] = set()
    states: list[dict[str, Any]] = []
    for s in states_in:
        if not isinstance(s, dict):
            raise StudioError("state must be an object")
        sid = str(s.get("id") or "").strip()
        if not sid or sid in seen:
            raise StudioError("state id required and unique")
        seen.add(sid)
        states.append(
            {
                "id": sid,
                "x": float(s.get("x") or 0),
                "y": float(s.get("y") or 0),
                "label": str(s.get("label") or sid),
                "output": None if s.get("output") is None else str(s.get("output")),
                "initial": bool(s.get("initial")),
            }
        )
    by_id = {s["id"]: s for s in states}
    transitions: list[dict[str, Any]] = []
    tseen: set[str] = set()
    for t in transitions_in:
        if not isinstance(t, dict):
            raise StudioError("transition must be an object")
        tid = str(t.get("id") or "").strip()
        if not tid or tid in tseen:
            raise StudioError("transition id required and unique")
        tseen.add(tid)
        fr = str(t.get("from") or "")
        to = str(t.get("to") or "")
        if fr not in by_id or to not in by_id:
            raise StudioError(f"transition references unknown state: {tid}")
        transitions.append(
            {
                "id": tid,
                "from": fr,
                "to": to,
                "input": str(t.get("input") or "0"),
                "output": None if t.get("output") is None else str(t.get("output")),
            }
        )
    table_raw = data.get("transition_table") or {}
    rows_in = table_raw.get("rows") if isinstance(table_raw, dict) else []
    rows: list[dict[str, Any]] = []
    if isinstance(rows_in, list):
        for r in rows_in:
            if not isinstance(r, dict):
                continue
            rows.append(
                {
                    "state": str(r.get("state") or ""),
                    "input": str(r.get("input") or ""),
                    "next": str(r.get("next") or ""),
                    "output": None if r.get("output") is None else str(r.get("output")),
                }
            )
    comb_raw = data.get("combinational") if isinstance(data.get("combinational"), dict) else {}
    n_vars = int(comb_raw.get("n_vars") or 3)
    if n_vars < 2 or n_vars > 6:
        raise StudioError("combinational.n_vars must be 2..6")
    var_names = [str(x) for x in (comb_raw.get("var_names") or list("ABCDEF"[:n_vars]))]
    minterms = [int(x) for x in (comb_raw.get("minterms") or [])]
    dont_cares = [int(x) for x in (comb_raw.get("dont_cares") or [])]
    meta = dict(data.get("meta") or {})
    machine_type = str(meta.get("machine_type") or "moore")
    if machine_type not in ("moore", "mealy"):
        raise StudioError("meta.machine_type must be moore or mealy")
    meta["machine_type"] = machine_type
    meta.setdefault("sync", "from_fsm")
    meta.setdefault("active_panel", "fsm")
    if "active_view" in meta and meta["active_view"] not in ("fsm", "logic", "seq"):
        meta["active_view"] = "fsm"
    logic = None
    if data.get("logic") is not None:
        from electrical_engineer.digital_studio.timing import parse_logic

        logic = parse_logic(data["logic"], draft=True)
    seq = None
    if data.get("seq") is not None:
        from electrical_engineer.digital_studio.seqtiming import parse_seq

        seq = parse_seq(data["seq"])
    out = {
        "schema": SCHEMA,
        "id": str(data.get("id") or "diagram"),
        "title": str(data.get("title") or "Digital Studio"),
        "inputs": inputs,
        "outputs": outputs,
        "fsm": {"states": states, "transitions": transitions},
        "transition_table": {"rows": rows},
        "combinational": {
            "n_vars": n_vars,
            "var_names": var_names[:n_vars],
            "minterms": minterms,
            "dont_cares": dont_cares,
            "truth_rows": list(comb_raw.get("truth_rows") or []),
        },
        "meta": meta,
    }
    if logic is not None:
        out["logic"] = logic
    if seq is not None:
        out["seq"] = seq
    return out


def empty_diagram(title: str = "New digital diagram") -> dict[str, Any]:
    return {
        "schema": SCHEMA,
        "id": "new",
        "title": title,
        "inputs": ["x"],
        "outputs": ["z"],
        "fsm": {"states": [], "transitions": []},
        "transition_table": {"rows": []},
        "combinational": {
            "n_vars": 3,
            "var_names": ["A", "B", "C"],
            "minterms": [],
            "dont_cares": [],
            "truth_rows": [],
        },
        "meta": {"machine_type": "moore", "sync": "from_fsm", "active_panel": "fsm"},
    }
