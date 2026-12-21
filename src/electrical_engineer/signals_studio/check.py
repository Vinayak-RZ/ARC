"""Recompute a Signals Studio readout with ``engines/solvers/signals.py`` and compare.

Shared by the browser (``POST /api/signals/check``) and the headless compute in ``compute.py``, so
"verified" means the same thing whichever side produced the number.
"""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2
from electrical_engineer.engines.solvers.signals import SPECS as SIGNAL_SPECS

SOLVERS = frozenset(SIGNAL_SPECS)


def jsonable(v: Any) -> Any:
    """numpy values and tuples to plain JSON; NaN and ±inf to None."""
    if hasattr(v, "tolist"):
        v = v.tolist()
    if isinstance(v, complex):
        return [jsonable(v.real), jsonable(v.imag)]
    if isinstance(v, (list, tuple)):
        return [jsonable(x) for x in v]
    if isinstance(v, dict):
        return {k: jsonable(x) for k, x in v.items()}
    if isinstance(v, float) and not math.isfinite(v):
        return None
    return v


def _agrees(claimed: Any, solved: Any, rel: float) -> bool:
    if isinstance(solved, list):
        return (
            isinstance(claimed, list)
            and len(claimed) == len(solved)
            and all(_agrees(c, s, rel) for c, s in zip(claimed, solved))
        )
    if isinstance(claimed, bool) or isinstance(solved, bool):
        return claimed is solved
    try:
        return math.isclose(float(claimed), float(solved), rel_tol=rel, abs_tol=1e-9)
    except (TypeError, ValueError):
        return False


def check_signal(item: dict) -> dict:
    """Recompute one studio readout with solvers.signals and compare it to the studio's number.

    ``verified`` only when the solver ran and agrees within ``rel_tol``; anything else is ``unchecked``.
    """
    sid = item.get("solver")
    out: dict[str, Any] = {"id": item.get("id"), "status": "unchecked"}
    if sid not in SOLVERS:
        return {**out, "reason": f"unknown signals solver {sid!r}"}
    params = item.get("params") if isinstance(item.get("params"), dict) else {}
    key = item.get("key")
    try:
        solved = solve_ee_v2({**params, "solver": sid})
    except (ValueError, TypeError, KeyError, ZeroDivisionError) as exc:
        return {**out, "reason": str(exc)}
    if key and key not in solved["result"]:
        return {**out, "reason": f"{sid} has no output {key!r}"}
    value = jsonable(solved["result"][key] if key else solved["value"])
    out.update(solver=sid, key=key or solved["value_key"], value=value, unit=None if key else solved["unit"])
    if "value" not in item:
        return {**out, "reason": "no studio value to compare"}
    if not _agrees(jsonable(item["value"]), value, float(item.get("rel_tol") or 1e-3)):
        return {**out, "reason": "studio value differs from the solver"}
    return {**out, "status": "verified"}
