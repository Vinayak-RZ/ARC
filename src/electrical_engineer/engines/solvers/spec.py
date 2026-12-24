"""Table-driven SolverSpec for new ee_v2 solvers."""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

REQUIRED = object()


_PREFIX = {"": 1.0, "p": 1e-12, "n": 1e-9, "u": 1e-6, "µ": 1e-6, "μ": 1e-6, "m": 1e-3, "c": 1e-2}
_PREFIX |= {"k": 1e3, "K": 1e3, "M": 1e6, "G": 1e9}
_BASE = {b: b for b in ("V", "A", "W", "VA", "F", "H", "Hz", "ohm", "s", "S", "m")}
_BASE |= {"Ω": "ohm", "\u2126": "ohm", "ohms": "ohm", "Ohm": "ohm", "var": "var", "VAr": "var", "VAR": "var"}
_LOWER = {"v": "V", "a": "A", "w": "W", "va": "VA", "f": "F", "h": "H", "hz": "Hz"}
# What a parameter is measured in, read from its name: (pattern, base unit, scale).
_NAME_UNITS = (
    (r"(^|_)kv$", "V", 1e3),
    (r"(^|_)kva$", "VA", 1e3),
    (r"(^|_)mva$", "VA", 1e6),
    (r"(^|_)mvar$", "var", 1e6),
    (r"(^|_)mw$", "W", 1e6),
    (r"_pu$|_ratio$", "1", 1.0),
    (r"_pct$", "%", 1.0),
    (r"_deg$", "deg", 1.0),
    (r"_ohm$", "ohm", 1.0),
    (r"_hz$|^fs$", "Hz", 1.0),
    (r"_a$|_i$|^i_|^im_fs$|^i0$", "A", 1.0),
    (r"_p$|^pag$", "W", 1.0),
    (r"_s$|^t$|^t_eval$", "s", 1.0),
    (r"_m$", "m", 1.0),
    (r"_h$|^l$", "H", 1.0),
    (r"_f$|^c\d?$", "F", 1.0),
    (r"_v$|^v", "V", 1.0),
    (r"^[rx](\d|[a-z]|th)?$|^r2p$|^z_load$", "ohm", 1.0),
)


def _parse_unit(unit: str) -> tuple[str, float]:
    if unit in {"1", "pu", "p.u."}:
        return "1", 1.0
    if unit in {"%", "deg"}:
        return unit, 1.0
    if unit == "rad":
        return "deg", math.degrees(1.0)
    for i in (0, 1):  # "m" is metre, "mm" millimetre
        prefix, base = unit[:i], unit[i:]
        if prefix in _PREFIX and base in _BASE:
            return _BASE[base], _PREFIX[prefix]
        # "kv" and "uf" are clear; "mw" could be milli or mega
        if prefix in _PREFIX and prefix not in {"m", "M"} and base in _LOWER:
            return _LOWER[base], _PREFIX[prefix]
    raise ValueError(f"unit {unit!r} is not understood")


def unit_factor(name: str, unit: Any) -> float:
    """Factor that turns a value given in `unit` into what parameter `name` expects."""
    text = str(unit or "").strip()
    if not text:
        return 1.0
    want = next(((b, k) for pat, b, k in _NAME_UNITS if re.search(pat, name)), None)
    if want is None and text in {"rad/s", "Nm", "N·m", "N*m"}:
        return 1.0
    base, scale = _parse_unit(text)
    if want is None:
        if base in {"1", "%"}:
            return 0.01 if base == "%" else 1.0
        return scale
    if base != want[0]:
        raise ValueError(f"{name} is in {want[0]}, not {text}")
    return scale / want[1]


def read_num(name: str, raw: Any) -> float:
    """A plain number, or {"value": 10, "unit": "kohm"} converted to what `name` expects."""
    if isinstance(raw, dict) and "value" in raw:
        return float(raw["value"]) * unit_factor(name, raw.get("unit"))
    return float(raw)


@dataclass(frozen=True)
class Param:
    name: str
    kind: Literal["num", "str", "list", "matrix"] = "num"
    default: Any = REQUIRED
    choices: tuple[str, ...] = ()


@dataclass(frozen=True)
class SolverSpec:
    fn: Callable[..., dict[str, Any]]
    params: tuple[Param, ...]
    value_key: str
    unit: str


def build_kwargs(spec: SolverSpec, problem: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for p in spec.params:
        if p.name not in problem:
            if p.default is REQUIRED:
                raise KeyError(f"missing {p.name}")
            out[p.name] = p.default
            continue
        raw = problem[p.name]
        if p.kind == "num":
            out[p.name] = read_num(p.name, raw)
        elif p.kind == "str":
            val = str(raw)
            if p.choices and val not in p.choices:
                raise ValueError(f"{p.name} must be one of {p.choices}, got {val!r}")
            out[p.name] = val
        elif p.kind == "list":
            out[p.name] = list(raw)
        elif p.kind == "matrix":
            out[p.name] = raw
        else:  # pragma: no cover
            raise ValueError(p.kind)
    return out
