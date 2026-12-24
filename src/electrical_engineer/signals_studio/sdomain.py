"""Reading typed formulas for the Laplace and Sampling views. ``ui/src/studio-engine/signals/sdomain.js`` is its twin.

- ``parse_ast``: the typed-signal language of ``expr.py`` as a tree, so a formula can be read and
  not only evaluated.
- ``parse_h``: a typed ``H(s)`` such as ``(s+1)/(s^2+2s+5)`` or ``10/(s(s+2))`` → polynomials, poles,
  zeros and gain. Implicit products bind tighter than ``/`` here, so ``10/s(s+2)`` is ``10/(s(s+2))``.
- ``laplace_of``: a typed ``x(t)`` → ``X(s)`` for sums of ``t^k·e^(at)``, ``cos``, ``sin``, ``u(t)`` and
  ``ramp(t)`` (the library pairs), or the reason it has no rational transform.
- ``pfe`` / ``pfe_at``: partial fractions with repeated poles, and the time function they give.
- ``bandwidth_of``: the exact band edge of a band-limited formula (tones, ``sinc``), or why there is none.
"""

from __future__ import annotations

import cmath
import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio.expr import DISCRETE, FUNCS, ExprError, _normalise, _tokens

Node = tuple
MAX_DEGREE = 8
MAX_POWER = 6
MAX_TERMS = 32


class SDomainError(ValueError):
    """A typed H(s) that can't be read, with a message a student can act on."""


# ---------------------------------------------------------------------------------------------
# Expression tree (same grammar as expr.py)
# ---------------------------------------------------------------------------------------------


def parse_ast(text: str, variable: str = "t", *, tight: bool = False) -> Node:
    """Parse into nodes: ("num", v), ("var",), ("call", name, arg), ("neg", a), (op, a, b) for + - * / ^.

    ``tight``: implicit products (``2s``, ``s(s+2)``) bind tighter than ``*`` and ``/``.
    """
    src = _normalise(str(text))[0].strip()  # (text, source positions) since the expr rewrite
    if not src:
        raise ExprError("type a formula")
    funcs = {**FUNCS, **DISCRETE} if variable == "n" else FUNCS
    toks = _tokens(src)
    pos = 0

    def peek() -> str | None:
        return toks[pos][0] if pos < len(toks) else None

    def atom() -> Node:
        nonlocal pos
        if pos >= len(toks):
            raise ExprError("the expression ends too early")
        kind, value, at = toks[pos]
        if kind == "num":
            pos += 1
            return ("num", float(value))  # type: ignore[arg-type]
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
                if peek() != ")":
                    raise ExprError(f"{name}( is never closed")
                pos += 1
                return ("call", name, arg)
            if name == variable:
                return ("var",)
            if name == "pi":
                return ("num", math.pi)
            if name == "e":
                return ("num", math.e)
            raise ExprError(f'unknown name "{name}"; use {variable}, pi, e and numbers')
        raise ExprError(f'unexpected "{kind}" at position {at + 1}')

    def power() -> Node:
        nonlocal pos
        base = atom()
        if peek() == "^":
            pos += 1
            return ("^", base, unary())
        return base

    def unary() -> Node:
        nonlocal pos
        if peek() == "-":
            pos += 1
            return ("neg", unary())
        if peek() == "+":
            pos += 1
            return unary()
        return power()

    def chain() -> Node:
        left = unary()
        while tight and peek() in ("num", "id", "("):
            left = ("*", left, power())
        return left

    def product() -> Node:
        nonlocal pos
        left = chain()
        while True:
            k = peek()
            if k in ("*", "/"):
                pos += 1
                left = (k, left, chain())
            elif k in ("num", "id", "("):
                left = ("*", left, power())
            else:
                return left

    def total() -> Node:
        nonlocal pos
        left = product()
        while peek() in ("+", "-"):
            op = peek()
            pos += 1
            left = (op, left, product())
        return left

    out = total()
    if pos < len(toks):
        kind, value, at = toks[pos]
        raise ExprError(f'unexpected "{value if kind in ("id", "num") else kind}" at position {at + 1}')
    return out


_CONST_FUNCS = {
    "sin": math.sin, "cos": math.cos, "tan": math.tan, "exp": math.exp, "log": math.log, "ln": math.log,
    "sqrt": math.sqrt, "abs": abs, "atan": math.atan, "sinh": math.sinh, "cosh": math.cosh, "tanh": math.tanh,
}  # fmt: skip


def _const(node: Node) -> float | None:
    """The value of a subtree with no variable in it, else None."""
    kind = node[0]
    if kind == "num":
        return node[1]
    if kind == "var":
        return None
    if kind == "neg":
        v = _const(node[1])
        return None if v is None else -v
    if kind == "call":
        v = _const(node[2])
        f = _CONST_FUNCS.get(node[1])
        if v is None or f is None:
            return None
        try:
            r = float(f(v))
        except (ValueError, OverflowError):
            return None
        return r if math.isfinite(r) else None
    a, b = _const(node[1]), _const(node[2])
    if a is None or b is None:
        return None
    try:
        r = a + b if kind == "+" else a - b if kind == "-" else a * b if kind == "*" else a / b if kind == "/" else a**b
    except (ZeroDivisionError, OverflowError):
        return None
    return float(r) if isinstance(r, (int, float)) and math.isfinite(r) else None


# ---------------------------------------------------------------------------------------------
# Polynomials (lowest power first in this section)
# ---------------------------------------------------------------------------------------------


def _ptrim(p: list[float]) -> list[float]:
    out = list(p)
    while len(out) > 1 and out[-1] == 0:
        out.pop()
    return out


def _padd(a: list[float], b: list[float], sign: float = 1.0) -> list[float]:
    n = max(len(a), len(b))
    return _ptrim([(a[i] if i < len(a) else 0.0) + sign * (b[i] if i < len(b) else 0.0) for i in range(n)])


def _pmul(a: list[float], b: list[float]) -> list[float]:
    out = [0.0] * (len(a) + len(b) - 1)
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            out[i + j] += x * y
    return _ptrim(out)


def _rational(node: Node) -> tuple[list[float], list[float]]:
    kind = node[0]
    if kind == "num":
        return [node[1]], [1.0]
    if kind == "var":
        return [0.0, 1.0], [1.0]
    if kind == "neg":
        n, d = _rational(node[1])
        return [-c for c in n], d
    if kind == "call":
        raise SDomainError(f"H(s) is a ratio of polynomials in s; {node[1]}() isn't allowed")
    if kind == "^":
        k = _const(node[2])
        if k is None or not float(k).is_integer() or abs(k) > MAX_DEGREE:
            raise SDomainError(f"a power in H(s) must be a whole number from −{MAX_DEGREE} to {MAX_DEGREE}")
        n, d = _rational(node[1])
        if k < 0:
            n, d, k = d, n, -k
        rn, rd = [1.0], [1.0]
        for _ in range(int(k)):
            rn, rd = _pmul(rn, n), _pmul(rd, d)
        return rn, rd
    (an, ad), (bn, bd) = _rational(node[1]), _rational(node[2])
    if kind == "*":
        return _pmul(an, bn), _pmul(ad, bd)
    if kind == "/":
        if bn == [0.0]:
            raise SDomainError("H(s) divides by zero")
        return _pmul(an, bd), _pmul(ad, bn)
    return _padd(_pmul(an, bd), _pmul(bn, ad), 1.0 if kind == "+" else -1.0), _pmul(ad, bd)


def tidy_roots(rs: list[complex], tol: float = 1e-3) -> list[complex]:
    """Average clusters of nearly equal roots (single linkage within ``tol``, relative), snap tiny
    imaginary parts to 0 and round off the last digits."""
    used = [False] * len(rs)
    out: list[complex] = []
    for i in range(len(rs)):
        if used[i]:
            continue
        group, k = [i], 0
        used[i] = True
        while k < len(group):
            r = rs[group[k]]
            for j in range(len(rs)):
                if not used[j] and abs(rs[j] - r) < tol * max(1.0, abs(r)):
                    used[j] = True
                    group.append(j)
            k += 1
        mean = sum(rs[j] for j in group) / len(group)
        out += [mean] * len(group)
    tidy = []
    for z in out:
        im = 0.0 if abs(z.imag) < 1e-9 * max(1.0, abs(z)) else z.imag
        tidy.append(complex(round(z.real, 12) + 0.0, round(im, 12) + 0.0))
    return tidy


def poly_roots(high_first: list[float]) -> list[complex]:
    """Roots of a real polynomial. A root of multiplicity m comes back from np.roots as a ring of
    radius about eps^(1/m); merge rings as long as the merged roots still rebuild the polynomial."""
    p = np.trim_zeros(np.asarray(high_first, dtype=float), "f")
    if p.size < 2:
        return []
    raw = [complex(r) for r in np.roots(p)]
    best = tidy_roots(raw, 1e-9)
    scale = float(np.max(np.abs(p)))
    for tol in (1e-3, 3e-3, 1e-2, 3e-2, 6e-2):
        cand = tidy_roots(raw, tol)
        rebuilt = p[0] * np.real(np.asarray(cpoly(cand)))
        if np.max(np.abs(rebuilt - p)) <= 1e-7 * scale and len(set(cand)) <= len(set(best)):
            best = cand
    return best


def studio_roots(kind: str, rs: list[complex]) -> list[dict[str, Any]]:
    """Roots in the studio's form: one entry per real root or conjugate pair (im > 0)."""
    return [{"kind": kind, "re": z.real, "im": z.imag} for z in rs if z.imag >= 0]


def parse_h(text: Any) -> dict[str, Any]:
    """A typed H(s) → {num, den (highest power first), poles, zeros, gain, roots (studio form)}."""
    if not isinstance(text, str) or not text.strip():
        raise SDomainError("type H(s), e.g. (s+1)/(s^2+2s+5)")
    if len(text) > 200:
        raise SDomainError("keep H(s) under 200 characters")
    try:
        tree = parse_ast(text.replace("**", "^"), "s", tight=True)
    except ExprError as exc:
        raise SDomainError(str(exc).rstrip(".")) from None
    n, d = _rational(tree)
    if len(n) - 1 > MAX_DEGREE or len(d) - 1 > MAX_DEGREE:
        raise SDomainError(f"H(s) can have degree at most {MAX_DEGREE} above and below")
    if all(c == 0 for c in n):
        raise SDomainError("H(s) is zero everywhere")
    num, den = list(reversed(_ptrim(n))), list(reversed(_ptrim(d)))
    if len(den) < 2:
        raise SDomainError("H(s) needs at least one pole: put s in the denominator, e.g. 1/(s+1)")
    gain = num[0] / den[0]
    poles, zeros = poly_roots(den), poly_roots(num)
    if len(zeros) > len(poles):
        raise SDomainError(f"H(s) has {len(zeros)} zeros but {len(poles)} poles; it needs no more zeros than poles")
    return {
        "num": num,
        "den": den,
        "gain": gain,
        "poles": poles,
        "zeros": zeros,
        "roots": studio_roots("zero", zeros) + studio_roots("pole", poles),
    }


# ---------------------------------------------------------------------------------------------
# Partial fractions (highest power first from here on)
# ---------------------------------------------------------------------------------------------


def cluster(poles: list[complex], tol: float = 1e-6) -> list[list[Any]]:
    """[[pole, multiplicity], ...] in order of first appearance."""
    groups: list[list[Any]] = []
    for p in poles:
        for g in groups:
            if abs(g[0] - p) < tol * max(1.0, abs(g[0])):
                g[1] += 1
                break
        else:
            groups.append([complex(p), 1])
    return groups


def cpoly(roots: list[complex]) -> list[complex]:
    """Monic polynomial with these roots, highest power first."""
    c: list[complex] = [1 + 0j]
    for r in roots:
        nxt = [*c, 0j]
        for i in range(len(c)):
            nxt[i + 1] -= c[i] * r
        c = nxt
    return c


def _taylor(poly: list[complex], p: complex, m: int) -> list[complex]:
    """First m Taylor coefficients of poly about s = p (repeated synthetic division)."""
    c = list(poly)
    out: list[complex] = []
    for _ in range(m):
        q: list[complex] = []
        acc = 0j
        for a in c:
            acc = acc * p + a
            q.append(acc)
        out.append(q[-1] if q else 0j)
        c = q[:-1] or [0j]
    return out


def pfe(num: list[float], poles: list[complex]) -> tuple[list[tuple[complex, int, complex]], float]:
    """num(s) / Π(s − p) as Σ c/(s − p)^k + direct. Returns ([(p, k, c), ...], direct)."""
    nn = list(num)
    while len(nn) > 1 and nn[0] == 0:
        nn.pop(0)
    if len(nn) - 1 > len(poles):
        raise SDomainError("improper: more zeros than poles")
    direct = 0.0
    full = cpoly(poles)
    ncx: list[complex] = [complex(v) for v in nn]
    if len(nn) - 1 == len(poles):
        direct = float(nn[0])
        ncx = [a - direct * b for a, b in zip(ncx, full)][1:] or [0j]
    groups = cluster(poles)
    terms: list[tuple[complex, int, complex]] = []
    for gi, (p, m) in enumerate(groups):
        rest = [q for gj, (q, mq) in enumerate(groups) if gj != gi for _ in range(mq)]
        N, R = _taylor(ncx, p, m), _taylor(cpoly(rest), p, m)
        qs: list[complex] = []
        for k in range(m):
            v = N[k] - sum(R[j] * qs[k - j] for j in range(1, k + 1))
            qs.append(v / R[0])
        terms += [(p, m - k, qs[k]) for k in range(m)]
    return terms, direct


def pfe_at(terms: list[tuple[complex, int, complex]], t: Any) -> np.ndarray:
    """Σ c·t^(k−1)/(k−1)!·e^(pt) for t ≥ 0 (0 before): the inverse transform without the δ(t) term."""
    t = np.asarray(t, dtype=float)
    acc = np.zeros(t.shape, dtype=float)
    tp = np.maximum(t, 0.0)
    for p, k, c in terms:
        acc = acc + np.real(c * tp ** (k - 1) / math.factorial(k - 1) * np.exp(p * tp))
    return np.where(t < 0, 0.0, acc)


# ---------------------------------------------------------------------------------------------
# x(t) → X(s): sums of c·t^n·e^(at) (a complex)
# ---------------------------------------------------------------------------------------------


class Unsupported(Exception):
    """A formula outside the library of rational transform pairs; the message says which part."""


Modes = list[tuple[int, complex, complex]]  # (n, a, c): c·t^n·e^(a t)


def _merge(ms: Modes) -> Modes:
    out: Modes = []
    for n, a, c in ms:
        for i, (n2, a2, c2) in enumerate(out):
            if n2 == n and abs(a2 - a) < 1e-12:
                out[i] = (n, a2, c2 + c)
                break
        else:
            out.append((n, a, c))
    out = [m for m in out if abs(m[2]) > 1e-14]
    if len(out) > MAX_TERMS:
        raise Unsupported("the formula expands to too many terms")
    return out


def _mmul(a: Modes, b: Modes) -> Modes:
    return _merge([(n1 + n2, a1 + a2, c1 * c2) for n1, a1, c1 in a for n2, a2, c2 in b])


def _linear(node: Node) -> tuple[float, float] | None:
    """(a, b) when node is a·t + b, else None."""
    try:
        ms = _modes(node)
    except Unsupported:
        return None
    a = b = 0.0
    for n, e, c in ms:
        if e != 0 or n > 1 or abs(c.imag) > 1e-12:
            return None
        if n == 1:
            a += c.real
        else:
            b += c.real
    return a, b


_PAIRS = "u(t), e^(at), t^k, sin, cos, sinh, cosh and ramp(t)"


def _modes(node: Node) -> Modes:
    kind = node[0]
    cv = _const(node)
    if cv is not None:
        return _merge([(0, 0j, complex(cv))])
    if kind == "var":
        return [(1, 0j, 1 + 0j)]
    if kind == "neg":
        return [(n, a, -c) for n, a, c in _modes(node[1])]
    if kind in ("+", "-"):
        s = 1 if kind == "+" else -1
        return _merge(_modes(node[1]) + [(n, a, s * c) for n, a, c in _modes(node[2])])
    if kind == "*":
        return _mmul(_modes(node[1]), _modes(node[2]))
    if kind == "/":
        d = _const(node[2])
        if d is None or d == 0:
            raise Unsupported("dividing by a function of t has no pair in the library")
        return [(n, a, c / d) for n, a, c in _modes(node[1])]
    if kind == "^":
        base, ex = _const(node[1]), _const(node[2])
        if base is not None:  # c^(a t + b) = c^b · e^(a ln c · t)
            lin = _linear(node[2])
            if lin is None or base <= 0:
                raise Unsupported("a power with t in the exponent needs a positive base and a linear exponent")
            return [(0, complex(lin[0] * math.log(base)), complex(base ** lin[1]))]
        if ex is None or not float(ex).is_integer() or not 0 <= ex <= MAX_POWER:
            raise Unsupported(f"a power of t must be a whole number from 0 to {MAX_POWER}")
        out: Modes = [(0, 0j, 1 + 0j)]
        b = _modes(node[1])
        for _ in range(int(ex)):
            out = _mmul(out, b)
        return out
    name, arg = node[1], node[2]
    lin = _linear(arg)
    if name in ("exp", "cos", "sin", "cosh", "sinh"):
        if lin is None:
            raise Unsupported(f"{name}() needs an argument a·t + b for a library pair")
        a, b = lin
        if name == "exp":
            return [(0, complex(a), complex(math.exp(b)))]
        if name in ("cos", "sin"):
            e1, e2 = cmath.exp(1j * b), cmath.exp(-1j * b)
            if name == "cos":
                return _merge([(0, 1j * a, e1 / 2), (0, -1j * a, e2 / 2)])
            return _merge([(0, 1j * a, e1 / 2j), (0, -1j * a, -e2 / 2j)])
        s = 1 if name == "cosh" else -1
        return _merge([(0, complex(a), complex(math.exp(b) / 2)), (0, complex(-a), complex(s * math.exp(-b) / 2))])
    if name in ("u", "step", "ramp", "r"):
        if lin is None or not lin[0] > 0:
            raise Unsupported(f"{name}() needs an argument a·t + b with a > 0")
        a, b = lin
        if b < 0:
            raise Unsupported(f"{name}(t − {_fmt(-b / a)}) is a delay: X(s) gets a factor e^(−{_fmt(-b / a)}s), which is not rational")
        return [(0, 0j, 1 + 0j)] if name in ("u", "step") else _merge([(1, 0j, complex(a)), (0, 0j, complex(b))])
    raise Unsupported(f"{name}() is not in the library of Laplace pairs ({_PAIRS})")


def _fmt(v: float) -> str:
    return f"{v:.4g}"


def laplace_of(text: str) -> dict[str, Any]:
    """One-sided X(s) of a typed x(t), taken for t ≥ 0.

    {"ok": True, "num", "den" (real, highest first; den monic), "poles" (with repeats)} or
    {"ok": False, "reason"}.
    """
    try:
        ms = _modes(parse_ast(text, "t"))
    except (ExprError, Unsupported) as exc:
        return {"ok": False, "reason": str(exc)}
    groups: list[list[Any]] = []  # [a, multiplicity]
    for n, a, _ in ms:
        for g in groups:
            if abs(g[0] - a) < 1e-12:
                g[1] = max(g[1], n + 1)
                break
        else:
            groups.append([a, n + 1])
    order = sum(m for _, m in groups)
    if order > MAX_DEGREE:
        return {"ok": False, "reason": f"X(s) would have {order} poles; the studio handles at most {MAX_DEGREE}"}
    poles = [a for a, m in groups for _ in range(m)]
    den = cpoly(poles)
    num = [0j] * max(1, len(den) - 1)
    for n, a, c in ms:
        rest = [b for b, m in groups for _ in range(m - (n + 1 if abs(b - a) < 1e-12 else 0))]
        part = cpoly(rest)
        k = c * math.factorial(n)
        off = len(num) - len(part)
        for i, v in enumerate(part):
            num[off + i] += k * v
    num_r = [v.real if abs(v.real) > 1e-13 else 0.0 for v in num]
    while len(num_r) > 1 and num_r[0] == 0:
        num_r.pop(0)
    return {"ok": True, "num": num_r, "den": [v.real for v in den], "poles": poles}


def poly_text(c: list[float], var: str = "s") -> str:
    """1, s + 2, s^2 + 2s + 5 (highest power first)."""
    deg = len(c) - 1
    parts: list[str] = []
    for i, v in enumerate(c):
        k = deg - i
        if abs(v) < 1e-12:
            continue
        mag = abs(v)
        coef = "" if k > 0 and abs(mag - 1) < 1e-12 else _fmt(mag)
        body = coef + ("" if k == 0 else var if k == 1 else f"{var}^{k}")
        parts.append(("− " if v < 0 else "+ ") + body)
    if not parts:
        return "0"
    s = " ".join(parts)
    return s[2:] if s.startswith("+ ") else "−" + s[2:]


def ratio_text(num: list[float], den: list[float]) -> str:
    n, d = poly_text(num), poly_text(den)
    if d == "1":
        return n
    return f"{n if ' ' not in n else f'({n})'}/{d if ' ' not in d else f'({d})'}"


def pfe_text(terms: list[tuple[complex, int, complex]], direct: float) -> str:
    """Partial fractions, slowest pole first, each conjugate pair folded into (A s + B)/(s² + b s + c)."""
    parts: list[tuple[bool, str]] = []  # (negative, body)
    if abs(direct) > 1e-12:
        parts.append((direct < 0, _fmt(abs(direct))))
    for p, k, c in sorted(terms, key=lambda pkc: (-pkc[0].real, -pkc[0].imag, pkc[1])):
        if p.imag < -1e-12:
            continue
        if p.imag > 1e-12:
            if k == 1:
                A, B = 2 * c.real, -2 * (c * p.conjugate()).real
                top = poly_text([A, B])
                parts.append((False, f"{top if ' ' not in top else f'({top})'}/({poly_text([1.0, -2 * p.real, abs(p) ** 2])})"))
            else:
                parts.append((False, f"2·Re[{_cfmt(c)}/(s − {_cfmt(p)})^{k}]"))
            continue
        if abs(c) < 1e-12:
            continue
        lin = poly_text([1.0, -p.real])
        den = (f"({lin})" if " " in lin else lin) + (f"^{k}" if k > 1 else "")
        parts.append((c.real < 0, f"{_fmt(abs(c.real))}/{den}"))
    if not parts:
        return "0"
    out = ("−" if parts[0][0] else "") + parts[0][1]
    for neg, body in parts[1:]:
        out += (" − " if neg else " + ") + body
    return out


def _cfmt(z: complex) -> str:
    return f"({_fmt(z.real)}{'+' if z.imag >= 0 else '−'}{_fmt(abs(z.imag))}j)"


# ---------------------------------------------------------------------------------------------
# Band edge of a formula
# ---------------------------------------------------------------------------------------------


class NotBandLimited(Exception):
    pass


def _bw(node: Node) -> float:
    kind = node[0]
    if _const(node) is not None:
        return 0.0
    if kind == "var":
        raise NotBandLimited("t on its own grows without bound")
    if kind == "neg":
        return _bw(node[1])
    if kind in ("+", "-"):
        return max(_bw(node[1]), _bw(node[2]))
    if kind == "*":
        return _bw(node[1]) + _bw(node[2])
    if kind == "/":
        if _const(node[2]) is None:
            raise NotBandLimited("dividing by a function of t spreads the spectrum")
        return _bw(node[1])
    if kind == "^":
        ex = _const(node[2])
        if ex is None or not float(ex).is_integer() or ex < 0:
            raise NotBandLimited("an exponential in t is not band-limited")
        return ex * _bw(node[1])
    name, arg = node[1], node[2]
    if name in ("cos", "sin", "sinc"):
        lin = _linear(arg)
        if lin is None:
            raise NotBandLimited(f"{name}() of a non-linear argument is not band-limited")
        return abs(lin[0]) / (2 * math.pi) if name != "sinc" else abs(lin[0]) / 2
    raise NotBandLimited(f"{name}() has a spectrum that never ends")


def bandwidth_of(text: str) -> dict[str, Any]:
    """{"limited": True, "B": Hz} read from the formula (cos/sin lines, sinc edges; products add band
    edges, sums take the larger), or {"limited": False, "reason"}."""
    try:
        return {"limited": True, "B": float(_bw(parse_ast(text, "t")))}
    except (NotBandLimited, ExprError) as exc:
        return {"limited": False, "reason": str(exc)}
