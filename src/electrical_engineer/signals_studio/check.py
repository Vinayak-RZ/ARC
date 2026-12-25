"""Recompute a Signals Studio readout with ``engines/solvers/signals.py`` and compare.

Shared by the browser (``POST /api/signals/check``) and the headless compute in ``compute.py``, so
"verified" means the same thing whichever side produced the number.
"""

from __future__ import annotations

import json
import math
from collections import OrderedDict
from typing import Any

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2
from electrical_engineer.engines.solvers.signals import SPECS as SIGNAL_SPECS

SOLVERS = frozenset(SIGNAL_SPECS)

# One readout set often checks several outputs of one solver run (a filter's ripple, stopband and
# causality), and the studio asks again on every redraw. Keep the last few solver runs.
_CACHE: OrderedDict[str, dict[str, Any]] = OrderedDict()
_CACHE_SIZE = 64


def _solve(sid: str, params: dict[str, Any]) -> dict[str, Any]:
    key = json.dumps([sid, params], sort_keys=True, default=str)
    if key in _CACHE:
        _CACHE.move_to_end(key)
        return _CACHE[key]
    solved = solve_ee_v2({**params, "solver": sid})
    _CACHE[key] = solved
    if len(_CACHE) > _CACHE_SIZE:
        _CACHE.popitem(last=False)
    return solved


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


def _short(v: Any) -> str:
    if isinstance(v, float):
        return f"{v:.6g}"
    if isinstance(v, list) and len(v) > 6:
        return "[" + ", ".join(_short(x) for x in v[:6]) + ", …]"
    return str(v)


def check_signal(item: dict) -> dict:
    """Recompute one studio readout with solvers.signals and compare it to the studio's number.

    ``verified`` only when the solver ran and agrees within ``rel_tol``; anything else is ``unchecked``.
    """
    sid = item.get("solver")
    out: dict[str, Any] = {"id": item.get("id"), "status": "unchecked"}
    if not isinstance(sid, str) or sid not in SOLVERS:
        return {**out, "reason": f"unknown signals solver {sid!r}"}
    params = item.get("params") if isinstance(item.get("params"), dict) else {}
    key = item.get("key")
    if key and not isinstance(key, str):
        return {**out, "reason": "key must be text"}
    try:
        rel_tol = float(item.get("rel_tol") or 1e-3)
    except (TypeError, ValueError):
        return {**out, "reason": "rel_tol must be a number"}
    try:
        solved = _solve(sid, params)
    except (ValueError, TypeError, KeyError, ZeroDivisionError) as exc:
        return {**out, "reason": str(exc)}
    if key and key not in solved["result"]:
        return {**out, "reason": f"{sid} has no output {key!r}"}
    value = jsonable(solved["result"][key] if key else solved["value"])
    out.update(solver=sid, key=key or solved["value_key"], value=value, unit=None if key else solved["unit"])
    if "value" not in item:
        return {**out, "reason": "no studio value to compare"}
    if not _agrees(jsonable(item["value"]), value, rel_tol):
        return {**out, "reason": f"studio value differs from the solver ({_short(value)})"}
    return {**out, "status": "verified"}
