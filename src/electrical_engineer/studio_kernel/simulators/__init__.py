"""Syllabus simulators: one stateless module per kind, each with ``KIND``, ``PARAMS`` and ``run``.

To add one: write ``simulators/<kind>.py`` with those three names and add it to ``_MODULES``.
``syllabus_simulate``, ``POST /api/syllabus/<kind>`` and ``electrical-engineer syllabus`` pick it up.
"""

from __future__ import annotations

import importlib
from functools import cache
from types import ModuleType
from typing import Any

_MODULES = ("dcdc", "rectifier", "inverter", "signals", "bridge", "smith", "machine", "power", "idmt", "digital", "circuit", "meter")
# Every simulator also takes these.
COMMON_PARAMS: dict[str, dict[str, Any]] = {
    "theme": {"type": "string", "enum": ["light", "dark"]},
    "skip_svg": {"type": "boolean"},
}
KINDS: tuple[str, ...] = _MODULES


@cache
def module(kind: str) -> ModuleType | None:
    if kind not in _MODULES:
        return None
    mod = importlib.import_module(f"{__name__}.{kind}")
    assert mod.KIND == kind, f"simulators/{kind}.py says KIND={mod.KIND!r}"
    return mod


def params_schema(kind: str) -> dict[str, Any]:
    """JSON Schema of one simulator's ``params``."""
    mod = module(kind)
    props = {**(mod.PARAMS if mod else {}), **COMMON_PARAMS}
    return {"type": "object", "properties": props}


def _type_ok(value: Any, spec: dict[str, Any]) -> bool:
    kind = spec.get("type")
    if value is None or value == "" or kind is None:
        return True
    if kind in ("number", "integer"):
        if isinstance(value, bool):
            return False
        if isinstance(value, (int, float)):
            return kind == "number" or float(value).is_integer()
        try:  # the simulators have always taken numeric strings such as "12"
            float(value)
        except (TypeError, ValueError):
            return False
        return True
    if kind == "string":
        # enum lists are documentation for agents; each simulator decides what it does with other values
        return isinstance(value, str)
    if kind == "boolean":
        return isinstance(value, (bool, int))
    if kind == "array":
        return isinstance(value, (list, tuple))
    return True


def check_params(kind: str, params: dict[str, Any]) -> str | None:
    """A message for the first input of the wrong type, or None. Unknown keys are ignored."""
    props = params_schema(kind)["properties"]
    for key, value in params.items():
        spec = props.get(key)
        if spec and not _type_ok(value, spec):
            return f"{kind}: {key} must be {spec['type']}, not {value!r}"
    return None


def run(kind: str, params: dict[str, Any] | None) -> dict[str, Any]:
    """Run one simulator. Bad input comes back as ``ok: false`` with a message, never an exception."""
    mod = module(kind)
    if mod is None:
        return {"ok": False, "error": f"unknown simulator {kind!r}; one of: {', '.join(KINDS)}"}
    # A blank field means "use the default"; an explicit 0 is a value. Simulators read ``body.get(key, default)``.
    params = {k: v for k, v in (params or {}).items() if v is not None and v != ""}
    problem = check_params(kind, params)
    if problem:
        return {"ok": False, "error": problem}
    try:
        return mod.run(params)
    except (ValueError, ZeroDivisionError) as exc:
        return {"ok": False, "error": str(exc)}
