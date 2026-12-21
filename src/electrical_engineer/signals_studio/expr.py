"""Typed signals such as ``exp(-2t)*u(t)`` or ``0.8^n*u(n)``: the server-side twin of the studio's parser.

``ui/src/studio-engine/signals/expr.js`` compiles the same language in the browser. This module
checks what an agent or student sends before it reaches the shared state, with the same error
messages, and can evaluate it (tests use that to compare the two). No eval, no names beyond the
functions listed here.

The language: numbers, ``pi``, ``e``, the variable (``t``, ``n`` for sequences, ``s`` or ``z`` for
rational transfer functions), named parameters given in ``vars`` (``exp(-a t) u(t)`` with
``{"a": 2}``), ``+ - * / ^``, brackets, implicit products (``2t``, ``s(s+2)``), comparisons
``< <= > >=`` (1 when true, 0 when false), ``pw(cond1, v1, cond2, v2, ..., else)``, ``min``,
``max`` and the one-argument functions in ``FUNCS``. In continuous time ``delta(t - t0)`` is an
impulse when the caller asks for impulses: it is kept apart from the ordinary part of the signal
(``fn.impulses``) so convolution and transforms can treat it exactly.

Every error names its position in the text as typed (1-based), in the same words as the browser.
``ui/src/studio-engine/signals/expr_cases.json`` holds the cases both test suites check.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from typing import Any

MAX_EXPR = 200
MAX_VARS = 6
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
# Functions of several arguments.
MULTI = ("min", "max", "pw")
IMPULSE = ("delta", "d")
FUNCTION_NAMES = sorted(set(FUNCS) | set(DISCRETE) | set(MULTI))
VARIABLES = ("t", "n", "s", "z")
SIGNAL_NAMES = ("x", "y")  # names of signals in the views, never parameters
RESERVED = frozenset(FUNCTION_NAMES) | frozenset(VARIABLES) | frozenset(SIGNAL_NAMES) | {"pi", "e"}

_NUM = re.compile(r"(\d+\.?\d*|\.\d+)(e[+-]?\d+)?")
_ID = re.compile(r"[a-z_][a-z0-9_]*")
VAR_NAME = re.compile(r"[a-z][a-z0-9_]*")
CMP = ("<", "<=", ">", ">=")


class ExprError(ValueError):
    """A typed signal that doesn't read. ``position`` is 1-based in the text as typed, when known."""

    def __init__(self, message: str, position: int | None = None) -> None:
        super().__init__(message)
        self.position = position


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:] + ("" if s.endswith(".") else ".")


_SUBS = {"π": "pi", "−": "-", "–": "-", "×": "*", "·": "*", "²": "^2", "³": "^3"}


def _normalise(text: str) -> tuple[str, list[int]]:
    """Lower-cased text with π, −, × … spelled out, and for each character the index it came from."""
    out: list[str] = []
    where: list[int] = []
    for i, ch in enumerate(text):
        piece = _SUBS.get(ch)
        if piece is None:
            piece = ch.lower()
            if len(piece) != 1:  # a lower-case form longer than one character: keep it as typed
                piece = ch
        out.append(piece)
        where.extend([i] * len(piece))
    where.append(len(text))
    return "".join(out), where


class _Fail(Exception):
    """A parse error; ``{at}`` in the message becomes the 1-based position in the text as typed."""

    def __init__(self, message: str, at: int | None) -> None:
        super().__init__(message)
        self.message = message
        self.at = at  # index into the normalised text, or None


def _tokens(src: str) -> list[tuple[str, Any, int]]:
    out: list[tuple[str, Any, int]] = []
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
        if c in "<>" and src[i + 1 : i + 2] == "=":
            out.append((c + "=", c + "=", i))
            i += 2
            continue
        if c in "+-*/^(),<>":
            out.append((c, c, i))
            i += 1
            continue
        raise _Fail(f'can\'t read "{c}" at position {{at}}', i)
    return out


# --- parse to a small tree -------------------------------------------------------------------
# Nodes are tuples: ("num", v) ("var", at) ("const", v) ("neg", a) ("add"|"sub"|"mul"|"div", a, b)
# ("pow", a, b, at) ("cmp", op, a, b, at) ("call", name, [args], at); `at` indexes the normalised text.


def _parse(src: str, variable: str, vars_: dict[str, float] | None, funcs: dict[str, Callable[[float], float]]) -> tuple:
    toks = _tokens(src)
    pos = 0
    hint = {"n": "u(n), delta(n), cos(n)", "t": "u(t), rect(t), exp(t)"}.get(variable, "sqrt(2), exp(1)")
    callable_names = set(funcs) | set(MULTI) | set(IMPULSE)

    def peek() -> str | None:
        return toks[pos][0] if pos < len(toks) else None

    def atom() -> tuple:
        nonlocal pos
        if pos >= len(toks):
            raise _Fail("the expression ends too early at position {at}", len(src.rstrip()))
        kind, value, at = toks[pos]
        if kind == "num":
            pos += 1
            return ("num", float(value))
        if kind == "(":
            pos += 1
            inner = full()
            if peek() != ")":
                raise _Fail("a bracket ( opened at position {at} is never closed", at)
            pos += 1
            return inner
        if kind == "id":
            pos += 1
            name = str(value)
            if peek() == "(" and name in callable_names:
                pos += 1
                args = [full()]
                while peek() == ",":
                    if name not in MULTI:
                        raise _Fail(f"{name}() takes one argument; the comma at position {{at}} starts a second", toks[pos][2])
                    pos += 1
                    args.append(full())
                if peek() != ")":
                    raise _Fail(f"the bracket of {name}( at position {{at}} is never closed", at)
                pos += 1
                if name in ("min", "max") and len(args) < 2:
                    raise _Fail(f"{name}() at position {{at}} needs at least two values, e.g. {name}({variable}, 1)", at)
                if name == "pw" and len(args) < 2:
                    raise _Fail(f"pw() at position {{at}} needs a condition and a value, e.g. pw({variable}<0, 0, {variable}<1, {variable}, 1)", at)
                return ("call", name, args, at)
            if name == variable:
                return ("var", at)
            if name == "pi":
                return ("const", _PI)
            if name == "e":
                return ("const", math.e)
            if vars_ is not None and name in vars_:
                return ("const", float(vars_[name]))
            if name in callable_names:
                example = f"pw({variable}<0, 0, 1)" if name == "pw" else f"{name}({variable}, 1)" if name in MULTI else f"{name}({variable})"
                raise _Fail(f"{name} needs brackets at position {{at}}, e.g. {example}", at)
            if name in VARIABLES:
                raise _Fail(f"use {variable} as the variable here, not {name} (position {{at}})", at)
            if name in SIGNAL_NAMES:
                raise _Fail(f'unknown name "{name}" at position {{at}}; the variable here is {variable} ({name} names a signal, not a parameter)', at)
            if len(name) > 1 and name.endswith(variable) and VAR_NAME.fullmatch(name[:-1]):
                p = name[:-1]
                raise _Fail(f'unknown name "{name}" at position {{at}}; to multiply, write {p}*{variable} or {p} {variable}', at)
            extra = f'; or give "{name}" a value in vars' if vars_ is not None else ""
            raise _Fail(f'unknown name "{name}" at position {{at}}; use {variable}, pi, e or a function such as {hint}{extra}', at)
        raise _Fail(f'unexpected "{kind}" at position {{at}}', at)

    def power() -> tuple:
        nonlocal pos
        base = atom()
        if peek() == "^":
            at = toks[pos][2]
            pos += 1
            return ("pow", base, unary(), at)
        return base

    def unary() -> tuple:
        nonlocal pos
        if peek() == "-":
            pos += 1
            return ("neg", unary())
        if peek() == "+":
            pos += 1
            return unary()
        return power()

    def product() -> tuple:
        nonlocal pos
        left = unary()
        while True:
            k = peek()
            if k in ("*", "/"):
                pos += 1
                left = ("mul" if k == "*" else "div", left, unary())
            elif k in ("num", "id", "("):
                left = ("mul", left, power())  # implicit product: 2t, 3(t+1), sin(t)cos(t), s(s+2)
            else:
                return left

    def total() -> tuple:
        nonlocal pos
        left = product()
        while peek() in ("+", "-"):
            op = peek()
            pos += 1
            left = ("add" if op == "+" else "sub", left, product())
        return left

    def full() -> tuple:
        nonlocal pos
        left = total()
        if peek() in CMP:
            op, _, at = toks[pos]
            pos += 1
            left = ("cmp", op, left, total(), at)
            if peek() in CMP:
                v = variable
                raise _Fail(f"compare one pair at a time (position {{at}}); write 0<{v}<1 as ({v}>0)*({v}<1)", toks[pos][2])
        return left

    tree = full()
    if pos < len(toks):
        kind, value, at = toks[pos]
        raise _Fail(f'unexpected "{value if kind in ("id", "num") else kind}" at position {{at}}', at)
    return tree


def _prepare(text: Any, vars_: dict[str, float] | None) -> tuple[str, list[int]]:
    if not isinstance(text, str):
        raise ExprError(_cap("type a signal as text, e.g. exp(-2t)*u(t)"))
    src, where = _normalise(text)
    if not src.strip():
        raise ExprError(_cap("type a signal, e.g. exp(-2t)*u(t)"))
    if len(src.strip()) > MAX_EXPR:
        raise ExprError(_cap(f"keep it under {MAX_EXPR} characters"))
    if vars_ is not None:
        check_vars(vars_)
    return src, where


def _raise(exc: _Fail, where: list[int]) -> None:
    pos = None if exc.at is None else where[min(exc.at, len(where) - 1)] + 1
    msg = exc.message.replace("{at}", str(pos)) if pos is not None else exc.message
    raise ExprError(_cap(msg), pos) from None


def check_vars(vars_: Any) -> dict[str, float]:
    """Named parameters: at most six, lower-case names that aren't functions, variables, pi or e; finite values."""
    if not isinstance(vars_, dict):
        raise ExprError(_cap('vars must be an object of names and numbers, e.g. {"a": 2}'))
    if len(vars_) > MAX_VARS:
        raise ExprError(_cap(f"use at most {MAX_VARS} parameters; got {len(vars_)}"))
    out: dict[str, float] = {}
    for name, v in vars_.items():
        if not isinstance(name, str) or not VAR_NAME.fullmatch(name):
            raise ExprError(_cap(f'parameter name "{name}" must be a lower-case letter followed by letters, digits or _'))
        if name in RESERVED:
            raise ExprError(_cap(f'"{name}" is taken (a function, a variable, a signal name, pi or e); pick another parameter name'))
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(float(v)):
            raise ExprError(_cap(f'parameter "{name}" must be a finite number'))
        out[name] = float(v)
    return out


# --- evaluate --------------------------------------------------------------------------------

Fn = Callable[[float], float]
Impulse = tuple[float, float, int]  # (location, weight, index in the normalised text)


def _num(fn: Fn, x: float) -> float:
    try:
        v = fn(x)
    except (OverflowError, ZeroDivisionError, ValueError):
        return math.nan
    return float(v)


def _quot(w: float, d: float) -> float:
    return math.nan if d == 0 else w / d


def _affine(fn: Fn, at: int) -> tuple[float, float]:
    """(slope, intercept) of fn if it is a straight line with a non-zero slope; else fail."""
    b = _num(fn, 0.0)
    a = _num(fn, 1.0) - b
    ok = math.isfinite(a) and math.isfinite(b) and a != 0
    for x in (-1.7, 2.3, 7.1):
        if not ok:
            break
        v = _num(fn, x)
        ok = math.isfinite(v) and abs(v - (a * x + b)) <= 1e-9 * max(1.0, abs(v), abs(a * x), abs(b))
    if not ok:
        raise _Fail("delta() at position {at} needs a straight-line argument such as t - 1 or 2t + 1", at)
    return a, b


def _no_impulse(imps: list[Impulse]) -> None:
    if imps:
        raise _Fail("the impulse δ(t) at position {at} can only be added, scaled or shifted, e.g. 2*delta(t-1) or exp(-t)*delta(t-1)", imps[0][2])


def _neg(imps: list[Impulse]) -> list[Impulse]:
    return [(t, -w, at) for t, w, at in imps]


def _build(node: tuple, funcs: dict[str, Callable[[float], float]], impulses: bool) -> tuple[Fn, list[Impulse]]:
    """Closure for the ordinary part of ``node`` and the impulses it holds."""
    k = node[0]
    if k in ("num", "const"):
        v = node[1]
        return (lambda x: v), []
    if k == "var":
        return (lambda x: x), []
    if k == "neg":
        f, imps = _build(node[1], funcs, impulses)
        return (lambda x: -f(x)), _neg(imps)
    if k in ("add", "sub", "mul", "div"):
        fa, ia = _build(node[1], funcs, impulses)
        fb, ib = _build(node[2], funcs, impulses)
        if k == "add":
            return (lambda x: fa(x) + fb(x)), ia + ib
        if k == "sub":
            return (lambda x: fa(x) - fb(x)), ia + _neg(ib)
        if k == "div":
            if ib:
                raise _Fail("can't divide by δ(t) (position {at})", ib[0][2])

            def div(x: float) -> float:
                d = fb(x)
                return math.nan if d == 0 else fa(x) / d

            return div, [(t, _quot(w, _num(fb, t)), at) for t, w, at in ia]
        if ia and ib:
            raise _Fail("two impulses can't be multiplied (position {at})", ib[0][2])
        # Sifting: g(t)·δ(t − t0) = g(t0)·δ(t − t0).
        imps = [(t, w * _num(fb, t), at) for t, w, at in ia] + [(t, w * _num(fa, t), at) for t, w, at in ib]
        return (lambda x: fa(x) * fb(x)), imps
    if k == "pow":
        fa, ia = _build(node[1], funcs, impulses)
        fb, ib = _build(node[2], funcs, impulses)
        _no_impulse(ia + ib)

        def pw_(x: float) -> float:
            try:
                v = fa(x) ** fb(x)
            except (OverflowError, ZeroDivisionError):
                return math.nan
            return math.nan if isinstance(v, complex) else float(v)

        return pw_, []
    if k == "cmp":
        fa, ia = _build(node[2], funcs, impulses)
        fb, ib = _build(node[3], funcs, impulses)
        _no_impulse(ia + ib)
        cmp: Callable[[float, float], bool] = {
            "<": lambda a, b: a < b,
            "<=": lambda a, b: a <= b,
            ">": lambda a, b: a > b,
            ">=": lambda a, b: a >= b,
        }[node[1]]
        return (lambda x: 1.0 if cmp(fa(x), fb(x)) else 0.0), []
    # ("call", name, args, at)
    name, args, at = node[1], node[2], node[3]
    if name in IMPULSE and name not in funcs:
        if not impulses:
            raise _Fail("the impulse δ(t) at position {at} is not a function you can draw here; use a narrow rect, e.g. rect(t/0.01)/0.01", at)
        fa, ia = _build(args[0], funcs, impulses)
        if ia:
            raise _Fail("the impulse δ(t) at position {at} can't take another impulse as its argument", at)
        a, b = _affine(fa, at)
        return (lambda x: 0.0), [(-b / a, 1 / abs(a), at)]
    built = [_build(a, funcs, impulses) for a in args]
    for _, imps in built:
        _no_impulse(imps)
    fs = [f for f, _ in built]
    if name in ("min", "max"):
        pick = min if name == "min" else max

        def minmax(x: float) -> float:
            vs = [f(x) for f in fs]
            return math.nan if any(math.isnan(v) for v in vs) else pick(vs)

        return minmax, []
    if name == "pw":
        pairs = [(fs[i], fs[i + 1]) for i in range(0, len(fs) - 1, 2)]
        rest = fs[-1] if len(fs) % 2 else None

        def piecewise(x: float) -> float:
            for c, v in pairs:
                cv = c(x)
                if cv != 0 and not math.isnan(cv):
                    return v(x)
            return rest(x) if rest is not None else 0.0

        return piecewise, []
    f, g = funcs[name], fs[0]
    return (lambda x: f(g(x))), []


def compile_expr(
    text: str, variable: str = "t", vars: dict[str, float] | None = None, *, impulses: bool = False
) -> Callable[[float], float]:
    """Compile ``text`` into a function of ``variable`` ("t", "n", "s" or "z"); raises ExprError with the studio's message.

    ``vars`` gives named parameters their values (``None``: no parameters allowed). With
    ``impulses=True`` a continuous ``delta(at + b)`` is kept as an impulse: the returned function is
    the ordinary part and ``fn.impulses`` lists ``(t0, weight)`` pairs, so x(t) = fn(t) + Σ w·δ(t − t0).
    """
    src, where = _prepare(text, vars)
    funcs = {**FUNCS, **DISCRETE} if variable == "n" else FUNCS
    try:
        tree = _parse(src, variable, vars, funcs)
        f, imps = _build(tree, funcs, impulses and variable == "t")
    except _Fail as exc:
        _raise(exc, where)
        raise  # pragma: no cover

    def fn(x: float) -> float:
        return f(x)

    fn.impulses = [(t, w) for t, w, _ in imps if math.isfinite(t) and math.isfinite(w) and w != 0]  # type: ignore[attr-defined]
    return fn


def expr_names(text: str, variable: str = "t") -> list[str]:
    """Names in ``text`` that would be parameters: identifiers that aren't functions, variables, pi or e.

    A name ending in the variable (``at`` in ``exp(-at)``) is left out: it almost always means a·t.
    """
    src, _ = _normalise(text if isinstance(text, str) else "")
    try:
        toks = _tokens(src)
    except _Fail:
        return []
    out: list[str] = []
    for kind, value, _ in toks:
        name = str(value)
        if kind != "id" or name in RESERVED or name in out or not VAR_NAME.fullmatch(name):
            continue
        if len(name) > 1 and name.endswith(variable):
            continue
        out.append(name)
    return out


def check_expr(text: str, variable: str = "t", vars: dict[str, float] | None = None, *, impulses: bool = False) -> str:
    """Return the expression if it compiles and is finite somewhere it would be drawn; raise ExprError otherwise."""
    fn = compile_expr(text, variable, vars, impulses=impulses)
    if getattr(fn, "impulses", None):
        return text.strip()
    pts = range(-20, 41) if variable == "n" else [k / 10 for k in range(-200, 201)]
    if not any(math.isfinite(v) for v in (_value(fn, p) for p in pts)):
        raise ExprError(f"This signal is undefined everywhere from {pts[0]} to {pts[-1]}.")
    return text.strip()


def _value(fn: Callable[[float], float], x: float) -> float:
    try:
        v = fn(x)
    except (OverflowError, ZeroDivisionError, ValueError):
        return math.nan
    return v if isinstance(v, float) else float(v)


# --- rational H(s), H(z) ---------------------------------------------------------------------

Poly = list[float]  # ascending powers
_HEAD = re.compile(r"^\s*[a-z][a-z0-9_]*\s*\(\s*[sz]\s*\)\s*=")


def _ptrim(p: Poly) -> Poly:
    p = list(p)
    while len(p) > 1 and p[-1] == 0:
        p.pop()
    return p or [0.0]


def _padd(a: Poly, b: Poly, sign: float) -> Poly:
    n = max(len(a), len(b))
    return _ptrim([(a[i] if i < len(a) else 0.0) + sign * (b[i] if i < len(b) else 0.0) for i in range(n)])


def _pmul(a: Poly, b: Poly) -> Poly:
    out = [0.0] * (len(a) + len(b) - 1)
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            out[i + j] += x * y
    return _ptrim(out)


def _has_var(node: Any) -> bool:
    if isinstance(node, list):
        return any(_has_var(a) for a in node)
    if not isinstance(node, tuple):
        return False
    return node[0] == "var" or any(_has_var(p) for p in node[1:])


def _rat(node: tuple, variable: str) -> tuple[Poly, Poly]:
    k = node[0]
    if k in ("num", "const"):
        return [node[1]], [1.0]
    if k == "var":
        return [0.0, 1.0], [1.0]
    if k == "neg":
        n, d = _rat(node[1], variable)
        return [-c for c in n], d
    if k in ("add", "sub", "mul", "div"):
        n1, d1 = _rat(node[1], variable)
        n2, d2 = _rat(node[2], variable)
        if k in ("add", "sub"):
            sign = 1.0 if k == "add" else -1.0
            if d1 == d2:
                return _padd(n1, n2, sign), d1
            return _padd(_pmul(n1, d2), _pmul(n2, d1), sign), _pmul(d1, d2)
        if k == "mul":
            return _pmul(n1, n2), _pmul(d1, d2)
        if _ptrim(n2) == [0.0]:
            raise _Fail("this divides by zero", None)
        return _pmul(n1, d2), _pmul(d1, n2)
    if k == "pow":
        at = node[3]
        if _has_var(node[2]):
            raise _Fail(f"H({variable}) must be a ratio of polynomials in {variable}; the power at position {{at}} has {variable} in it", at)
        nb, db = _rat(node[1], variable)
        ne, de = _rat(node[2], variable)
        ex = ne[0] / de[0]
        if not _has_var(node[1]):
            try:
                v = (nb[0] / db[0]) ** ex
            except (OverflowError, ZeroDivisionError):
                v = math.nan
            if isinstance(v, complex) or not math.isfinite(v):
                raise _Fail("the power at position {at} has no real value", at)
            return [float(v)], [1.0]
        if not float(ex).is_integer() or abs(ex) > 20:
            raise _Fail(f"the power at position {{at}} must be a whole number from -20 to 20, e.g. {variable}^2 or {variable}^-1", at)
        n, d = [1.0], [1.0]
        for _ in range(int(abs(ex))):
            n, d = _pmul(n, nb), _pmul(d, db)
        return (n, d) if ex >= 0 else (d, n)
    # A comparison or a function: only of numbers.
    at = node[4] if k == "cmp" else node[3]
    if _has_var(node):
        what = "a comparison" if k == "cmp" else f"{node[1]}()"
        raise _Fail(f"H({variable}) must be a ratio of polynomials in {variable}; {what} at position {{at}} has {variable} in it", at)
    f, _ = _build(node, FUNCS, False)
    v = _num(f, 0.0)
    if not math.isfinite(v):
        raise _Fail("the value at position {at} is undefined", at)
    return [v], [1.0]


def parse_rational(text: str, variable: str = "s", vars: dict[str, float] | None = None) -> dict[str, Any]:
    """``H(s)`` or ``H(z)`` typed as a ratio of polynomials, e.g. ``(s+1)/(s^2+2s+5)``, ``10/(s(s+2))`` or
    ``1/(1 - 0.5z^-1)``.

    Returns ``{"num": [...], "den": [...], "cancelled": k}``: coefficients in descending powers of the
    variable (numpy's order, so ``np.roots`` gives zeros and poles), the denominator scaled to lead
    with 1 (the numerator's lead is then the gain). Powers of the variable common to both sides
    (from ``z^-1`` forms) are cancelled and counted in ``cancelled``; nothing else is cancelled, so
    a pole-zero pair the student typed stays visible. A leading ``H(s) =`` is ignored.
    Raises ExprError with the position, in the browser's words (``parseRational`` in expr.js).
    """
    if variable not in ("s", "z"):
        raise ValueError("variable must be s or z")
    if isinstance(text, str):
        m = _HEAD.match(text.lower())
        if m:
            text = " " * m.end() + text[m.end() :]
    src, where = _prepare(text, vars)
    try:
        n, d = _rat(_parse(src, variable, vars, FUNCS), variable)
        n, d = _ptrim(n), _ptrim(d)
        if d == [0.0]:
            raise _Fail("the denominator is zero", None)
    except _Fail as exc:
        _raise(exc, where)
        raise  # pragma: no cover
    cancelled = 0
    while len(n) > 1 and len(d) > 1 and n[0] == 0 and d[0] == 0:
        n, d = n[1:], d[1:]
        cancelled += 1
    if n == [0.0]:
        d = [1.0]
    lead = d[-1]
    num = [c / lead + 0.0 for c in reversed(n)]
    den = [c / lead + 0.0 for c in reversed(d)]
    if not all(math.isfinite(c) for c in num + den):
        raise ExprError(_cap(f"the coefficients of H({variable}) are not finite numbers"))
    return {"num": num, "den": den, "cancelled": cancelled}
