"""Textbook FSM design steps: state encoding, state table, D flip-flop equations."""

from __future__ import annotations

import math
import re
from typing import Any

from electrical_engineer.digital_studio.schema import StudioError, parse_diagram
from electrical_engineer.digital_studio.sync import input_combinations
from electrical_engineer.engines.solvers.electronics import kmap_minimize

ENCODINGS = ("binary", "gray", "one_hot")
_LIT = re.compile(r"([A-F])('?)")
Term = list[tuple[int, int]]  # (variable index, required value)


def _codes(state_ids: list[str], kind: str) -> tuple[list[str], dict[str, str]]:
    n = len(state_ids)
    if kind == "one_hot":
        width = max(1, n)
        codes = {sid: format(1 << i, f"0{width}b") for i, sid in enumerate(state_ids)}
    else:
        width = max(1, math.ceil(math.log2(n))) if n > 1 else 1
        codes = {
            sid: format(i ^ (i >> 1) if kind == "gray" else i, f"0{width}b")
            for i, sid in enumerate(state_ids)
        }
    return [f"Q{width - 1 - i}" for i in range(width)], codes


def _minimize(n_vars: int, minterms: list[int], dont_cares: list[int]) -> list[Term] | None:
    """Minimal SOP as a list of terms ([] = constant 0, [[]] = constant 1); None if unsupported."""
    mt, dc = set(minterms), set(dont_cares)
    if not mt:
        return []
    if len(mt | dc) == 2**n_vars:
        return [[]]
    if n_vars < 2:  # kmap_minimize needs 2..6 variables; one variable is solved directly
        for cand, term in (([0], [[(0, 0)]]), ([1], [[(0, 1)]])):
            if mt <= set(cand) | dc and set(cand) <= mt | dc:
                return term
        return None
    if n_vars > 6:
        return None
    res = kmap_minimize(float(n_vars), sorted(mt), sorted(dc))
    terms: list[Term] = []
    for chunk in res["sop"].replace(" ", "").split("+"):
        if chunk == "1":
            return [[]]
        terms.append([("ABCDEF".index(v), 0 if p else 1) for v, p in _LIT.findall(chunk)])
    return terms


def _eval(terms: list[Term], bits: list[int]) -> int:
    return int(any(all(bits[i] == v for i, v in t) for t in terms))


def _sop(terms: list[Term], names: list[str]) -> str:
    if not terms:
        return "0"
    parts = ["·".join(names[i] + ("" if v else "'") for i, v in t) or "1" for t in terms]
    return " + ".join(parts)


def _tex_name(name: str) -> str:
    m = re.fullmatch(r"Q(\d+)", name)
    if m:
        return f"Q_{{{m.group(1)}}}"
    return name if len(name) == 1 else f"\\mathit{{{name}}}"


def _latex(target: str, terms: list[Term], names: list[str]) -> str:
    m = re.fullmatch(r"D(\d+)", target)
    lhs = f"D_{{{m.group(1)}}}" if m else _tex_name(target)
    if not terms:
        return f"{lhs} = 0"
    parts = []
    for t in terms:
        lits = [(_tex_name(names[i]) if v else f"\\overline{{{_tex_name(names[i])}}}") for i, v in t]
        parts.append("\\,".join(lits) or "1")
    return f"{lhs} = " + " + ".join(parts)


def _output_names(declared: list[str], width: int) -> list[str]:
    if len(declared) >= width:
        return declared[:width]
    base = declared[0] if declared else "z"
    if width == 1:
        return [base]
    return [f"{base}{width - 1 - i}" for i in range(width)]


def design_fsm(diagram: dict[str, Any], encoding: str = "binary") -> dict[str, Any]:
    if encoding not in ENCODINGS:
        raise StudioError(f"encoding must be one of {', '.join(ENCODINGS)}")
    d = parse_diagram(diagram)
    states = d["fsm"]["states"]
    if not states:
        raise StudioError("no FSM to design")
    machine = d["meta"].get("machine_type") or "moore"
    ids = [s["id"] for s in states]
    by_id = {s["id"]: s for s in states}
    in_names = list(d["inputs"])
    columns = input_combinations(max(1, len(in_names)))
    bit_names, codes = _codes(ids, encoding)
    nb = len(bit_names)

    trans = {(t["from"], t["input"]): t for t in d["fsm"]["transitions"]}

    def out_of(sid: str, inp: str) -> str | None:
        if machine == "moore":
            return by_id[sid].get("output")
        t = trans.get((sid, inp))
        return None if t is None else t.get("output")

    table = []
    for s in states:
        row_next: dict[str, Any] = {}
        for inp in columns:
            t = trans.get((s["id"], inp))
            row_next[inp] = {
                "state": t["to"] if t else None,
                "output": None if machine == "moore" or not t else t.get("output"),
            }
        table.append(
            {
                "state": s["id"],
                "code": codes[s["id"]],
                "output": s.get("output") if machine == "moore" else None,
                "next": row_next,
            }
        )
    result: dict[str, Any] = {
        "ok": True,
        "unchecked": True,
        "machine_type": machine,
        "inputs": in_names,
        "outputs": list(d["outputs"]),
        "encoding": {"kind": encoding, "bits": bit_names, "codes": codes},
        "state_table": table,
        "input_columns": columns,
        "equations": [],
        "cost": {"flip_flops": nb, "gates_estimate": 0, "literals": 0},
        "checks": [],
    }

    # Output width: all defined output codes must be binary strings of one width.
    out_codes = [
        out_of(s["id"], inp) for s in states for inp in (columns if machine == "mealy" else [columns[0]])
    ]
    defined = [c for c in out_codes if c is not None]
    widths = {len(c) for c in defined}
    if not defined or len(widths) != 1 or any(set(c) - {"0", "1"} for c in defined):
        result["checks"].append(
            {
                "id": "equations_reproduce_table",
                "ok": False,
                "detail": "Outputs are missing or are not 0/1 codes of one width, so equations were not derived.",
            }
        )
        return result
    width = widths.pop()
    out_names = _output_names(list(d["outputs"]), width)

    n_state_vars = nb
    in_bits = max(1, len(in_names))
    var_names = bit_names + (in_names if len(in_names) >= 1 else ["x"])
    n_in_vars = in_bits
    total = n_state_vars + n_in_vars
    if total > 6:
        result["checks"].append(
            {
                "id": "equations_reproduce_table",
                "ok": False,
                "detail": (
                    f"This design needs {total} variables ({nb} state bits + {n_in_vars} input bits) "
                    "but the K-map minimiser handles at most 6, so no equations were derived. "
                    "Try binary or gray encoding."
                ),
            }
        )
        return result

    def idx(code: str, inp: str) -> int:
        return int(code + inp, 2)

    # Collect on-sets / don't-cares for every function.
    next_on = [[] for _ in range(nb)]
    next_dc = [[] for _ in range(nb)]
    out_on = [[] for _ in range(width)]
    out_dc = [[] for _ in range(width)]
    out_on_m = [[] for _ in range(width)]
    out_dc_m = [[] for _ in range(width)]
    for code_int in range(2**nb):
        code = format(code_int, f"0{nb}b")
        sid = next((k for k, v in codes.items() if v == code), None)
        if sid is None:  # unused code -> don't care everywhere
            for b in range(nb):
                next_dc[b] += [idx(code, i) for i in columns]
            for o in range(width):
                if machine == "moore":
                    out_dc_m[o].append(code_int)
                else:
                    out_dc[o] += [idx(code, i) for i in columns]
            continue
        if machine == "moore":
            oc = by_id[sid].get("output")
            for o in range(width):
                if oc is not None and oc[o] == "1":
                    out_on_m[o].append(code_int)
        for inp in columns:
            t = trans.get((sid, inp))
            k = idx(code, inp)
            if t is None:
                for b in range(nb):
                    next_dc[b].append(k)
                if machine == "mealy":
                    for o in range(width):
                        out_dc[o].append(k)
                continue
            nxt = codes[t["to"]]
            for b in range(nb):
                if nxt[b] == "1":
                    next_on[b].append(k)
            if machine == "mealy":
                oc = t.get("output")
                for o in range(width):
                    if oc is not None and oc[o] == "1":
                        out_on[o].append(k)

    specs: list[tuple[str, str, int, list[int], list[int], list[str]]] = []
    for b in range(nb):
        specs.append((f"D{nb - 1 - b}", "next_state", total, next_on[b], next_dc[b], var_names))
    for o in range(width):
        if machine == "moore":
            specs.append((out_names[o], "output", nb, out_on_m[o], out_dc_m[o], bit_names))
        else:
            specs.append((out_names[o], "output", total, out_on[o], out_dc[o], var_names))

    eqs: list[dict[str, Any]] = []
    solved: list[list[Term]] = []
    for target, kind, nv, on, dc, names in specs:
        terms = _minimize(nv, sorted(set(on)), sorted(set(dc) - set(on)))
        if terms is None:
            result["checks"].append(
                {
                    "id": "equations_reproduce_table",
                    "ok": False,
                    "detail": f"Could not minimise {target}; no equations were derived.",
                }
            )
            return result
        solved.append(terms)
        eqs.append(
            {
                "target": target,
                "kind": kind,
                "sop": _sop(terms, names),
                "latex": _latex(target, terms, names),
                "vars": list(names),
                "minterms": sorted(set(on)),
                "dont_cares": sorted(set(dc) - set(on)),
            }
        )

    # Verify: evaluate the equations on every defined (state, input) pair.
    problems = 0
    checked = 0
    for (sid, inp), t in trans.items():
        bits = [int(c) for c in codes[sid] + inp]
        checked += 1
        want_next = codes[t["to"]]
        got_next = "".join(str(_eval(solved[b], bits)) for b in range(nb))
        if got_next != want_next:
            problems += 1
        oc = out_of(sid, inp)
        for o in range(width):
            if oc is None:
                continue
            terms = solved[nb + o]
            args = bits[:nb] if machine == "moore" else bits
            if str(_eval(terms, args)) != oc[o]:
                problems += 1
    ok = problems == 0
    result["equations"] = eqs
    result["checks"].append(
        {
            "id": "equations_reproduce_table",
            "ok": ok,
            "detail": (
                f"evaluated the equations for every reachable (state, input) pair ({checked} pairs)"
                if ok
                else f"{problems} mismatch(es) between the equations and the state table"
            ),
        }
    )
    result["unchecked"] = not ok
    literals = sum(len(t) for terms in solved for t in terms)
    ands = sum(1 for terms in solved for t in terms if len(t) > 1)
    ors = sum(1 for terms in solved if len(terms) > 1)
    nots = len({(i, v) for terms in solved for t in terms for i, v in t if v == 0})
    result["cost"] = {"flip_flops": nb, "gates_estimate": ands + ors + nots, "literals": literals}
    return result
