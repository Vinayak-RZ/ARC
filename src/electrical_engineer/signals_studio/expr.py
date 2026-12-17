"""Typed signals such as ``exp(-2t)*u(t)`` or ``0.8^n*u(n)``: the server-side twin of the studio's parser.

``ui/src/studio-engine/signals/expr.js`` compiles the same language in the browser. This module
checks what an agent or student sends before it reaches the shared state, with the same error
messages, and can evaluate it (tests use that to compare the two). No eval, no names beyond the
functions listed here.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable

MAX_EXPR = 200
_PI = math.pi


def _sinc(x: float) -> float:
    return 1.0 if abs(x) < 1e-12 else math.sin(_PI * x) / (_PI * x)


def _safe(f: Callable[[float], float]) -> Callable[[float], float]:
    def g(x: float) -> float:
        try:
            return f(x)
        except (ValueError, OverflowError, ZeroDivisionError):
            return math.nan

    return g


def _sign(x: float) -> float:
    return (x > 0) - (x < 0)


FUNCS: dict[str, Callable[[float], float]] = {
    "sin": _safe(math.sin),
    "cos": _safe(math.cos),
    "tan": _safe(math.tan),
    "exp": _safe(math.exp),
    "log": _safe(math.log),
    "ln": _safe(math.log),
    "sqrt": _safe(math.sqrt),
    "abs": abs,
    "sgn": _sign,
    "sign": _sign,
    "atan": math.atan,
    "sinh": _safe(math.sinh),
    "cosh": _safe(math.cosh),
    "tanh": math.tanh,
    "floor": _safe(lambda x: float(math.floor(x))),
    "u": lambda x: 1.0 if x > 0 else 0.5 if x == 0 else 0.0,
    "step": lambda x: 1.0 if x > 0 else 0.5 if x == 0 else 0.0,
    "rect": lambda x: 1.0 if abs(x) < 0.5 else 0.5 if abs(x) == 0.5 else 0.0,
    "tri": lambda x: max(0.0, 1 - abs(x)),
    "sinc": _sinc,
    "ramp": lambda x: x if x > 0 else 0.0,
    "r": lambda x: x if x > 0 else 0.0,
    "gauss": _safe(lambda x: math.exp(-_PI * x * x)),
}
DISCRETE: dict[str, Callable[[float], float]] = {
    "u": lambda x: 1.0 if x >= 0 else 0.0,
    "step": lambda x: 1.0 if x >= 0 else 0.0,
    "delta": lambda x: 1.0 if x == 0 else 0.0,
    "d": lambda x: 1.0 if x == 0 else 0.0,
}
FUNCTION_NAMES = sorted(set(FUNCS) | set(DISCRETE))

_NUM = re.compile(r"(\d+\.?\d*|\.\d+)(e[+-]?\d+)?")
_ID = re.compile(r"[a-z_][a-z0-9_]*")


class ExprError(ValueError):
    pass


def _normalise(text: str) -> str:
    for a, b in (("π", "pi"), ("−", "-"), ("–", "-"), ("×", "*"), ("·", "*"), ("²", "^2"), ("³", "^3")):
        text = text.replace(a, b)
    return text.lower()


def _tokens(src: str) -> list[tuple[str, object, int]]:
    out: list[tuple[str, object, int]] = []
    i = 0
    while i < len(src):
        c = src[i]
        if c.isspace():
            i += 1
            continue
        m = _NUM.match(src, i)
        if m:
            out.append(("num", float(m.group(0)), i))
            i = m.end()
            continue
        m = _ID.match(src, i)
        if m:
            out.append(("id", m.group(0), i))
            i = m.end()
            continue
        if c in "+-*/^(),":
            out.append((c, c, i))
            i += 1
            continue
        raise ExprError(f'can\'t read "{c}" at position {i + 1}')
    return out


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:] + ("" if s.endswith(".") else ".")


def compile_expr(text: str, variable: str = "t") -> Callable[[float], float]:
    """Compile ``text`` into a function of ``variable`` ("t" or "n"); raises ExprError with the studio's message."""
    try:
        return _compile(text, variable)
    except ExprError as exc:
        raise ExprError(_cap(str(exc))) from None


def _compile(text: str, variable: str) -> Callable[[float], float]:
    if not isinstance(text, str):
        raise ExprError("type a signal as text, e.g. exp(-2t)*u(t)")
    src = _normalise(text).strip()
    if not src:
        raise ExprError("type a signal, e.g. exp(-2t)*u(t)")
    if len(src) > MAX_EXPR:
        raise ExprError(f"keep it under {MAX_EXPR} characters")
    discrete = variable == "n"
    funcs = {**FUNCS, **DISCRETE} if discrete else FUNCS
    toks = _tokens(src)
    pos = 0

    def peek() -> str | None:
        return toks[pos][0] if pos < len(toks) else None

    def atom() -> Callable[[float], float]:
        nonlocal pos
        if pos >= len(toks):
            raise ExprError("the expression ends too early")
        kind, value, at = toks[pos]
        if kind == "num":
            pos += 1
            v = float(value)  # type: ignore[arg-type]
            return lambda x: v
        if kind == "(":
            pos += 1
            inner = total()
            if peek() != ")":
                raise ExprError("a bracket ( is never closed")
            pos += 1
            return inner
        if kind == "id":
            pos += 1
            name = str(value)
            if peek() == "(" and name in funcs:
                pos += 1
                arg = total()
                if peek() == ",":
                    raise ExprError(f"{name}() takes one argument")
                if peek() != ")":
                    raise ExprError(f"{name}( is never closed")
                pos += 1
                f = funcs[name]
                return lambda x: f(arg(x))
            if name == variable:
                return lambda x: x
            if name == "pi":
                return lambda x: _PI
            if name == "e":
                return lambda x: math.e
            if name in ("delta", "d"):
                raise ExprError("δ(t) is not a function you can draw; use a narrow rect, e.g. rect(t/0.01)/0.01")
            if name in funcs:
                raise ExprError(f"{name} needs brackets, e.g. {name}({variable})")
            if name in ("t", "n"):
                raise ExprError(f"use {variable} as the variable here, not {name}")
            hint = "u(n), delta(n), cos(n)" if discrete else "u(t), rect(t), exp(t)"
            raise ExprError(f'unknown name "{name}"; use {variable}, pi, e or a function such as {hint}')
        raise ExprError(f'unexpected "{kind}" at position {at + 1}')

    def power() -> Callable[[float], float]:
        nonlocal pos
        base = atom()
        if peek() == "^":
            pos += 1
            ex = unary()

            def pw(x: float) -> float:
                try:
                    v = base(x) ** ex(x)
                except (OverflowError, ZeroDivisionError):
                    return math.nan
                return math.nan if isinstance(v, complex) else float(v)

            return pw
        return base

    def unary() -> Callable[[float], float]:
        nonlocal pos
        if peek() == "-":
            pos += 1
            v = unary()
            return lambda x: -v(x)
        if peek() == "+":
            pos += 1
            return unary()
        return power()

    def product() -> Callable[[float], float]:
        nonlocal pos
        left = unary()
        while True:
            k = peek()
            if k in ("*", "/"):
                pos += 1
                right = unary()
                left = _mul(left, right) if k == "*" else _div(left, right)
            elif k in ("num", "id", "("):
                left = _mul(left, power())
            else:
                return left

    def total() -> Callable[[float], float]:
        nonlocal pos
        left = product()
        while peek() in ("+", "-"):
            op = peek()
            pos += 1
            right = product()
            left = _add(left, right) if op == "+" else _sub(left, right)
        return left

    fn = total()
    if pos < len(toks):
        kind, value, at = toks[pos]
        raise ExprError(f'unexpected "{value if kind in ("id", "num") else kind}" at position {at + 1}')
    return fn


def _mul(a: Callable[[float], float], b: Callable[[float], float]) -> Callable[[float], float]:
    return lambda x: a(x) * b(x)


def _div(a: Callable[[float], float], b: Callable[[float], float]) -> Callable[[float], float]:
    def f(x: float) -> float:
        d = b(x)
        return math.nan if d == 0 else a(x) / d

    return f


def _add(a: Callable[[float], float], b: Callable[[float], float]) -> Callable[[float], float]:
    return lambda x: a(x) + b(x)


def _sub(a: Callable[[float], float], b: Callable[[float], float]) -> Callable[[float], float]:
    return lambda x: a(x) - b(x)


def check_expr(text: str, variable: str = "t") -> str:
    """Return the expression if it compiles and is finite somewhere it would be drawn; raise ExprError otherwise."""
    fn = compile_expr(text, variable)
    pts = range(-20, 41) if variable == "n" else [k / 10 for k in range(-200, 201)]
    if not any(math.isfinite(v) for v in (_value(fn, p) for p in pts)):
        raise ExprError(f"this signal is undefined everywhere from {pts[0]} to {pts[-1]}")
    return text.strip()


def _value(fn: Callable[[float], float], x: float) -> float:
    try:
        v = fn(x)
    except (OverflowError, ZeroDivisionError, ValueError):
        return math.nan
    return v if isinstance(v, float) else float(v)
