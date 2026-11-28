"""Bind combinational minimization to kmap_minimize SolverSpec."""

from __future__ import annotations

from typing import Any

from electrical_engineer.digital_studio.schema import StudioError, parse_diagram
from electrical_engineer.engines.solvers.electronics import kmap_minimize


def truth_to_minterms(n_vars: int, truth_rows: list[Any]) -> tuple[list[int], list[int]]:
    """truth_rows entries: {index, value} with value in 0,1,'X' or bare 0/1/X list."""
    minterms: list[int] = []
    dont: list[int] = []
    if not truth_rows:
        return minterms, dont
    if truth_rows and not isinstance(truth_rows[0], dict):
        for i, v in enumerate(truth_rows):
            if i >= 2**n_vars:
                break
            s = str(v).upper()
            if s in ("1", "TRUE"):
                minterms.append(i)
            elif s in ("X", "D", "-"):
                dont.append(i)
        return minterms, dont
    for row in truth_rows:
        if not isinstance(row, dict):
            continue
        i = int(row.get("index", row.get("i", -1)))
        if i < 0 or i >= 2**n_vars:
            continue
        s = str(row.get("value", row.get("v", "0"))).upper()
        if s in ("1", "TRUE"):
            minterms.append(i)
        elif s in ("X", "D", "-"):
            dont.append(i)
    return minterms, dont


def minimize_diagram(diagram: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    comb = d["combinational"]
    n_vars = int(comb["n_vars"])
    minterms = list(comb["minterms"])
    dont_cares = list(comb["dont_cares"])
    if comb.get("truth_rows") and not minterms:
        minterms, dont_cares = truth_to_minterms(n_vars, comb["truth_rows"])
    if not minterms and not dont_cares:
        return {"ok": True, "sop": "0", "literal_count": 0.0, "n_terms": 0, "prime_implicants": []}
    try:
        result = kmap_minimize(float(n_vars), minterms, dont_cares)
    except ValueError as exc:
        raise StudioError(str(exc)) from exc
    return {
        "ok": True,
        "sop": result["sop"],
        "literal_count": result["literal_count"],
        "n_terms": result["n_terms"],
        "prime_implicants": result["prime_implicants"],
        "minterms": minterms,
        "dont_cares": dont_cares,
    }
