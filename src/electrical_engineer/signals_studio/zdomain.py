"""Typed systems for the Discrete and LTI views: rational H(z) or H(s), difference equations, roots.

``ui/src/studio-engine/signals/zdomain.js`` is the browser twin: the same parser (so the same
messages), the same polynomial arithmetic and the same root finder, so the browser and the server
agree on poles, h[n] and H(e^jΩ) to rounding. Solvers in ``engines/solvers/signals.py`` check the
results another way (``np.roots``, ``scipy.signal.lfilter`` / ``freqz``), so a ``verified`` readout
means two different methods agreed.

Grammar of H(v) (v is z or s): numbers, v, pi, + − * / ^ with whole-number powers (z^-1, s^2),
brackets and implicit products (0.5z^-1, 2(s+1), s(s+2)).

Grammar of a difference equation: a linear equation in y[n−k] and x[n−k] with number
coefficients, such as y[n] = 0.5y[n-1] + x[n] or y[n] - 0.9y[n-1] = (x[n] + x[n-1])/2.
"""

from __future__ import annotations

import math
import re

MAX_TEXT = 200
MAX_ORDER = 12
MAX_POWER = 20
MAX_DELAY = 12


class ZDomainError(ValueError):
    """A typed system that can't be read, with a message a student can act on."""


# --- Tokens ----------------------------------------------------------------------------------

_NUM = re.compile(r"(\d+\.?\d*|\.\d+)(e[+-]?\d+)?")
_ID = re.compile(r"[a-z_][a-z0-9_]*")


def _normalise(text: str) -> str:
    s = str(text)
    for a, b in (("π", "pi"), ("−", "-"), ("–", "-"), ("×", "*"), ("·", "*"), ("⁻¹", "^-1"), ("²", "^2"), ("³", "^3")):
        s = s.replace(a, b)
    return s.lower()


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
        if c in "+-*/^()[]=":
            out.append((c, None, i))
            i += 1
            continue
        raise ZDomainError(f'can\'t read "{c}" at position {i + 1}')
    return out


class _Reader:
    def __init__(self, toks: list[tuple[str, object, int]], end: int) -> None:
        self.toks = toks
        self.i = 0
        self.end = end

    def peek(self) -> tuple[str, object, int] | None:
        return self.toks[self.i] if self.i < len(self.toks) else None

    def kind(self) -> str | None:
        t = self.peek()
        return t[0] if t else None

    def take(self) -> tuple[str, object, int]:
        t = self.toks[self.i]
        self.i += 1
        return t

    def at(self) -> int:
        t = self.peek()
        return (t[2] if t else self.end) + 1

    def expect(self, kind: str, what: str) -> tuple[str, object, int]:
        if self.kind() != kind:
            raise ZDomainError(f"expected {what} at position {self.at()}")
        return self.take()

    def leftover(self) -> None:
        t = self.peek()
        if t is not None:
            shown = t[1] if t[0] in ("num", "id") else t[0]
            if isinstance(shown, float):
                shown = f"{shown:g}"
            raise ZDomainError(f'unexpected "{shown}" at position {t[2] + 1}')


def _source(text: object, empty: str) -> str:
    if not isinstance(text, str):
        raise ZDomainError(empty)
    src = _normalise(text).strip()
    if not src:
        raise ZDomainError(empty)
    if len(src) > MAX_TEXT:
        raise ZDomainError(f"keep it under {MAX_TEXT} characters")
    return src


# --- Polynomials (coefficients, lowest power first) -------------------------------------------


def _clean(p: list[float]) -> list[float]:
    big = max((abs(c) for c in p), default=0.0)
    out = [0.0 if abs(c) <= 1e-13 * big else c for c in p]
    while len(out) > 1 and out[-1] == 0:
        out.pop()
    return out or [0.0]


def _padd(a: list[float], b: list[float]) -> list[float]:
    return [(a[i] if i < len(a) else 0.0) + (b[i] if i < len(b) else 0.0) for i in range(max(len(a), len(b)))]


def _pmul(a: list[float], b: list[float]) -> list[float]:
    out = [0.0] * (len(a) + len(b) - 1)
    for i, ai in enumerate(a):
        for j, bj in enumerate(b):
            out[i + j] += ai * bj
    return out


def _is_zero(p: list[float]) -> bool:
    return all(c == 0 for c in p)


_Rat = tuple[list[float], list[float]]


def _norm(r: _Rat) -> _Rat:
    num, den = _clean(r[0]), _clean(r[1])
    while len(num) > 1 and len(den) > 1 and num[0] == 0 and den[0] == 0:
        num, den = num[1:], den[1:]
    if len(num) > 2 * MAX_POWER + 1 or len(den) > 2 * MAX_POWER + 1:
        raise ZDomainError(f"the order is too high; keep it to {MAX_ORDER} poles")
    return num, den


def _radd(a: _Rat, b: _Rat) -> _Rat:
    if a[1] == b[1]:
        return _norm((_padd(a[0], b[0]), a[1]))
    return _norm((_padd(_pmul(a[0], b[1]), _pmul(b[0], a[1])), _pmul(a[1], b[1])))


def _rneg(a: _Rat) -> _Rat:
    return [-c for c in a[0]], a[1]


def _rmul(a: _Rat, b: _Rat) -> _Rat:
    return _norm((_pmul(a[0], b[0]), _pmul(a[1], b[1])))


def _rdiv(a: _Rat, b: _Rat, at: int) -> _Rat:
    if _is_zero(b[0]):
        raise ZDomainError(f"division by zero at position {at}")
    return _norm((_pmul(a[0], b[1]), _pmul(a[1], b[0])))


def _rpow(a: _Rat, k: int, at: int) -> _Rat:
    if k < 0:
        if _is_zero(a[0]):
            raise ZDomainError(f"division by zero at position {at}")
        a, k = (a[1], a[0]), -k
    out: _Rat = ([1.0], [1.0])
    for _ in range(k):
        out = _rmul(out, a)
    return out


# --- H(z) / H(s) parser -----------------------------------------------------------------------


def _rational(rd: _Reader, v: str) -> _Rat:
    def total() -> _Rat:
        left = product()
        while rd.kind() in ("+", "-"):
            op = rd.take()[0]
            right = product()
            left = _radd(left, right if op == "+" else _rneg(right))
        return left

    def product() -> _Rat:
        left = unary()
        while True:
            k = rd.kind()
            if k in ("*", "/"):
                at = rd.take()[2] + 1
                right = unary()
                left = _rmul(left, right) if k == "*" else _rdiv(left, right, at)
            elif k in ("num", "id", "("):
                left = _rmul(left, power())
            else:
                return left

    def unary() -> _Rat:
        if rd.kind() == "-":
            rd.take()
            return _rneg(unary())
        if rd.kind() == "+":
            rd.take()
            return unary()
        return power()

    def power() -> _Rat:
        base = atom()
        if rd.kind() == "^":
            at = rd.take()[2] + 1
            k = exponent(at)
            if abs(k) > MAX_POWER:
                raise ZDomainError(f"powers go up to {MAX_POWER} (position {at})")
            return _rpow(base, k, at)
        return base

    def exponent(at: int) -> int:
        bracket = rd.kind() == "("
        if bracket:
            rd.take()
        sign = 1.0
        while rd.kind() in ("-", "+"):
            sign = -sign if rd.take()[0] == "-" else sign
        if rd.kind() != "num":
            raise ZDomainError(f"expected a whole-number power, like {v}^-1 or {v}^2, at position {rd.at()}")
        k = sign * float(rd.take()[1])  # type: ignore[arg-type]
        if bracket:
            rd.expect(")", '")"')
        if not k.is_integer():
            raise ZDomainError(f"powers must be whole numbers, like {v}^-1 or {v}^2 (position {at})")
        return int(k)

    def atom() -> _Rat:
        t = rd.peek()
        if t is None:
            raise ZDomainError("the expression ends too early")
        kind, val, pos = t
        if kind == "num":
            rd.take()
            return [float(val)], [1.0]  # type: ignore[arg-type]
        if kind == "id":
            rd.take()
            if val == v:
                return [0.0, 1.0], [1.0]
            if val == "pi":
                return [math.pi], [1.0]
            raise ZDomainError(f'unknown name "{val}" at position {pos + 1}: H({v}) is a ratio of polynomials in {v}')
        if kind == "(":
            rd.take()
            inner = total()
            rd.expect(")", '")"')
            return inner
        raise ZDomainError(f'unexpected "{kind}" at position {pos + 1}')

    out = total()
    rd.leftover()
    return out


def parse_rational(text: object, variable: str = "z") -> tuple[list[float], list[float]]:
    """H(v) as (numerator, denominator) coefficients, highest power first."""
    src = _source(text, f"Type a system, e.g. {'1/(1-0.5z^-1)' if variable == 'z' else '1/(s+1)'}.")
    num, den = _rational(_Reader(_tokens(src), len(src)), variable)
    if _is_zero(num):
        raise ZDomainError(f"H({variable}) is zero everywhere")
    return list(reversed(num)), list(reversed(den))


# --- Difference equations ---------------------------------------------------------------------

_Lin = dict[str, float]  # "c" constant, "y:k" / "x:k" coefficient of y[n+k] / x[n+k]


def _ladd(a: _Lin, b: _Lin, sign: float = 1.0) -> _Lin:
    out = dict(a)
    for k, v in b.items():
        out[k] = out.get(k, 0.0) + sign * v
    return out


def _lscale(a: _Lin, s: float) -> _Lin:
    return {k: v * s for k, v in a.items()}


def _const(a: _Lin) -> float | None:
    return a.get("c", 0.0) if all(k == "c" or v == 0 for k, v in a.items()) else None


def _linear(rd: _Reader) -> _Lin:
    def total() -> _Lin:
        left = product()
        while rd.kind() in ("+", "-"):
            op = rd.take()[0]
            left = _ladd(left, product(), 1.0 if op == "+" else -1.0)
        return left

    def product() -> _Lin:
        left = unary()
        while True:
            k = rd.kind()
            if k in ("*", "/"):
                at = rd.take()[2] + 1
                right = unary()
            elif k in ("num", "id", "("):
                at = rd.at()
                right = atom()
            else:
                return left
            if k == "/":
                c = _const(right)
                if c is None:
                    raise ZDomainError(f"divide only by numbers (position {at})")
                if c == 0:
                    raise ZDomainError(f"division by zero at position {at}")
                left = _lscale(left, 1.0 / c)
            else:
                ca, cb = _const(left), _const(right)
                if ca is None and cb is None:
                    raise ZDomainError(f"y and x terms can only be multiplied by numbers (position {at})")
                left = _lscale(right, ca) if ca is not None else _lscale(left, cb)  # type: ignore[arg-type]

    def unary() -> _Lin:
        if rd.kind() == "-":
            rd.take()
            return _lscale(unary(), -1.0)
        if rd.kind() == "+":
            rd.take()
            return unary()
        return atom()

    def atom() -> _Lin:
        t = rd.peek()
        if t is None:
            raise ZDomainError("the equation ends too early")
        kind, val, pos = t
        if kind == "num":
            rd.take()
            return {"c": float(val)}  # type: ignore[arg-type]
        if kind == "id" and val == "pi":
            rd.take()
            return {"c": math.pi}
        if kind == "id" and val in ("y", "x"):
            rd.take()
            if rd.kind() not in ("[", "("):
                raise ZDomainError(f"write {val}[n], {val}[n-1], … (position {pos + 1})")
            close = "]" if rd.take()[0] == "[" else ")"
            n = rd.peek()
            if n is None or n[0] != "id" or n[1] != "n":
                raise ZDomainError(f"the index of {val} must be n, n-1, n-2, … (position {rd.at()})")
            rd.take()
            off = 0
            if rd.kind() in ("+", "-"):
                sign = 1 if rd.take()[0] == "+" else -1
                k = float(rd.expect("num", "a whole number")[1])  # type: ignore[arg-type]
                if not k.is_integer():
                    raise ZDomainError(f"delays must be whole numbers (position {pos + 1})")
                off = sign * int(k)
            rd.expect(close, f'"{close}"')
            return {f"{val}:{off}": 1.0}
        if kind == "id":
            raise ZDomainError(f'unknown name "{val}" at position {pos + 1}: use y[n-k], x[n-k] and numbers')
        if kind == "(":
            rd.take()
            inner = total()
            rd.expect(")", '")"')
            return inner
        raise ZDomainError(f'unexpected "{kind}" at position {pos + 1}')

    return total()


def parse_difference(text: object) -> tuple[list[float], list[float]]:
    """b, a (a[0] = 1) of Σ a_k y[n−k] = Σ b_k x[n−k], both the same length."""
    src = _source(text, "Type a difference equation, e.g. y[n] = 0.5y[n-1] + x[n].")
    toks = _tokens(src)
    if sum(1 for t in toks if t[0] == "=") != 1:
        raise ZDomainError("write one equation with a single =, e.g. y[n] = 0.5y[n-1] + x[n]")
    rd = _Reader(toks, len(src))
    left = _linear(rd)
    rd.expect("=", '"="')
    right = _linear(rd)
    rd.leftover()
    lin = _ladd(left, right, -1.0)
    if abs(lin.get("c", 0.0)) > 1e-12:
        raise ZDomainError("a constant term is not part of an LTI system; use only y[n-k] and x[n-k]")
    ys = {int(k[2:]): v for k, v in lin.items() if k.startswith("y:") and v != 0}
    xs = {int(k[2:]): v for k, v in lin.items() if k.startswith("x:") and v != 0}
    if not ys:
        raise ZDomainError("the equation needs the output y[n]")
    if not xs:
        raise ZDomainError("the equation needs the input x[n]")
    newest = max(ys)
    if max(xs) > newest:
        raise ZDomainError("x is ahead of the newest y: the system would need future inputs (not causal)")
    delays = [newest - k for k in (*ys, *xs)]
    if max(delays) > MAX_DELAY:
        raise ZDomainError(f"delays go up to {MAX_DELAY} samples")
    size = max(delays) + 1
    a, b = [0.0] * size, [0.0] * size
    for k, v in ys.items():
        a[newest - k] = v
    for k, v in xs.items():
        b[newest - k] = -v
    a0 = a[0]
    return [c / a0 for c in b], [c / a0 for c in a]


# --- Systems ----------------------------------------------------------------------------------


def _strip_lead(p: list[float]) -> list[float]:
    big = max((abs(c) for c in p), default=0.0)
    out = [0.0 if abs(c) <= 1e-13 * big else float(c) for c in p]
    while len(out) > 1 and out[0] == 0:
        out = out[1:]
    return out or [0.0]


def system(num: list[float], den: list[float], variable: str = "z") -> dict:
    """A proper rational system from coefficients (highest power first).

    Returns num, den (common factors of the variable removed), b and a in powers of z^-1
    (a[0] = 1, same length; for H(s) the same normalisation), and gain K = num[0]/den[0].
    """
    num, den = _strip_lead(list(num)), _strip_lead(list(den))
    if _is_zero(num):
        raise ZDomainError(f"H({variable}) is zero everywhere")
    if _is_zero(den):
        raise ZDomainError("the denominator is zero")
    while len(num) > 1 and len(den) > 1 and num[-1] == 0 and den[-1] == 0:
        num, den = num[:-1], den[:-1]
    m, n = len(num) - 1, len(den) - 1
    if m > n:
        if variable == "z":
            raise ZDomainError(
                f"H(z) has {m} zeros but {n} poles, so a causal h[n] would start before n = 0; "
                "multiply by z^-1 (a delay) until the numerator's degree is at most the denominator's"
            )
        raise ZDomainError(f"H(s) has {m} zeros but {n} poles; a physical system needs no more zeros than poles")
    if n > MAX_ORDER:
        raise ZDomainError(f"keep it to {MAX_ORDER} poles; this has {n}")
    lead = den[0]
    a = [c / lead for c in den]
    b = [0.0] * (n - m) + [c / lead for c in num]
    return {"num": num, "den": den, "b": b, "a": a, "gain": num[0] / lead}


def z_system_from_text(source: str, text: str) -> dict:
    """``source`` "hz" (a typed H(z)) or "diff" (a difference equation)."""
    if source == "diff":
        b, a = parse_difference(text)
        return system(b, a, "z")
    return system(*parse_rational(text, "z"), "z")


def s_system_from_text(text: str) -> dict:
    sys = system(*parse_rational(text, "s"), "s")
    if len(sys["den"]) < 2:
        raise ZDomainError("H(s) needs at least one pole, e.g. 1/(s+1)")
    return sys


# --- Roots (Aberth–Ehrlich, the same steps as zdomain.js) --------------------------------------


def _horner(a: list[float], z: complex) -> tuple[complex, complex]:
    p, dp = complex(a[0]), 0j
    for c in a[1:]:
        dp = dp * z + p
        p = p * z + c
    return p, dp


def roots(coeffs: list[float]) -> list[complex]:
    """Roots of a real polynomial (highest power first), sorted by real then imaginary part."""
    c = _strip_lead(list(coeffs))
    out: list[complex] = []
    while len(c) > 1 and c[-1] == 0:
        c = c[:-1]
        out.append(0j)
    n = len(c) - 1
    if n == 1:
        out.append(complex(-c[1] / c[0], 0.0))
    elif n > 1:
        a = [x / c[0] for x in c]
        r = max(abs(a[k]) ** (1.0 / k) for k in range(1, n + 1))
        zs = [complex(r * math.cos(2 * math.pi * k / n + 0.4), r * math.sin(2 * math.pi * k / n + 0.4)) for k in range(n)]
        for _ in range(500):
            biggest = 0.0
            for k in range(n):
                p, dp = _horner(a, zs[k])
                if p == 0:
                    continue
                s = 0j
                for j in range(n):
                    if j != k and zs[k] != zs[j]:
                        s += 1 / (zs[k] - zs[j])
                ratio = p / dp if dp != 0 else p
                w = ratio / (1 - ratio * s)
                zs[k] -= w
                biggest = max(biggest, abs(w) / (1 + abs(zs[k])))
            if biggest < 1e-15:
                break
        for k in range(n):
            for _ in range(3):
                p, dp = _horner(a, zs[k])
                if dp == 0 or p == 0:
                    break
                zs[k] -= p / dp
        out.extend(zs)
    tidy = [complex(z.real, 0.0) if abs(z.imag) < 1e-9 * (1 + abs(z)) else z for z in out]
    return sorted(tidy, key=lambda z: (round(z.real, 9), z.imag))


def radius(rs: list[complex]) -> float:
    return max((abs(z) for z in rs), default=0.0)


# --- Responses --------------------------------------------------------------------------------


def lfilter(b: list[float], a: list[float], x: list[float]) -> list[float]:
    """y[n] = Σ b_k x[n−k] − Σ_{k≥1} a_k y[n−k] (a[0] = 1), zero state before the first sample."""
    y: list[float] = []
    for n in range(len(x)):
        acc = 0.0
        for k in range(min(len(b), n + 1)):
            acc += b[k] * x[n - k]
        for k in range(1, min(len(a), n + 1)):
            acc -= a[k] * y[n - k]
        y.append(acc)
    return y


def freq_z(b: list[float], a: list[float], omega: float) -> complex:
    """H(e^jΩ) = Σ b_k e^(−jΩk) / Σ a_k e^(−jΩk)."""
    nr = ni = dr = di = 0.0
    for k, c in enumerate(b):
        nr += c * math.cos(omega * k)
        ni -= c * math.sin(omega * k)
    for k, c in enumerate(a):
        dr += c * math.cos(omega * k)
        di -= c * math.sin(omega * k)
    d = dr * dr + di * di
    if d == 0:
        return complex(math.inf, 0.0)
    return complex((nr * dr + ni * di) / d, (ni * dr - nr * di) / d)


def polyval(c: list[float], s: complex) -> complex:
    acc = 0j
    for x in c:
        acc = acc * s + x
    return acc


def freq_s(num: list[float], den: list[float], w: float) -> complex:
    d = polyval(den, complex(0, w))
    return polyval(num, complex(0, w)) / d if d != 0 else complex(math.inf, 0.0)


def dc_gain_z(b: list[float], a: list[float]) -> float:
    sa = sum(a)
    return sum(b) / sa if abs(sa) > 1e-12 else math.inf


def fmt_root(z: complex) -> str:
    def g(v: float) -> str:
        return "0" if abs(v) < 5e-13 else f"{v:.3g}"

    if z.imag == 0:
        return g(z.real)
    return f"{g(z.real)} ± {g(abs(z.imag))}j"


def roots_text(rs: list[complex]) -> str:
    """Conjugate pairs once, as a ± bj."""
    parts = [fmt_root(z) for z in rs if z.imag >= 0]
    return ", ".join(parts) if parts else "none"
