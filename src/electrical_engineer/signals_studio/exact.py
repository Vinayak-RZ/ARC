"""Exact answers for signals that never end. ``ui/src/studio-engine/signals/exact.js`` is its twin.

A window cuts a signal such as ``u(t)`` short, and every number read off the cut signal is then wrong.
Most typed signals are, between their breakpoints, sums of ``c·t^n·e^(σt)`` (steps, ramps, powers,
exponentials, sines, and products of them), so nothing needs cutting:

- ``pieces``: a formula as ``[(a, b, modes), ...]`` over the whole time axis, or None when it is
  outside that library (``sinc``, ``sqrt``, comparisons, ...).
- ``transform`` / ``dtft``: ``X(jω)`` and ``X(e^jΩ)`` in closed form. For a signal that stays bounded
  forever (a step) this is the finite part, right at every ω except where the spectrum has an impulse.
- ``FilterOutput``: the output of ``H(s)`` with simple poles: values, peak and energy over all time.

``Endless`` says, in words a student can use, why there is no finite answer.
"""

from __future__ import annotations

import cmath
import itertools
import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio.expr import ExprError
from electrical_engineer.signals_studio.sdomain import (
    Modes,
    Node,
    Unsupported,
    _const,
    _linear,
    _modes,
    parse_ast,
)

INF = math.inf
_TINY = 1e-12
_LINE = 1e-9  # closer than this to a spectral line counts as on it
Pieces = list[tuple[float, float, Modes]]


class Endless(ValueError):
    """No finite answer: the message says why."""


def why_grows(name: str) -> str:
    return f"{name} grows without limit, so it has no Fourier transform."


def why_line(name: str) -> str:
    return f"{name} never ends, and part of it sits at exactly this frequency: the spectrum has an impulse here, not a finite value."


def why_cut(name: str) -> str:
    return f"{name} never ends and the studio has no exact formula for it. Cutting it short would give a wrong number, so none is shown."


# --- formula -> pieces ---------------------------------------------------------------------------

# Where each piecewise function changes formula, in its own argument.
_BREAKS = {"u": (0.0,), "step": (0.0,), "ramp": (0.0,), "r": (0.0,), "abs": (0.0,), "sgn": (0.0,), "sign": (0.0,),
           "rect": (-0.5, 0.5), "tri": (-1.0, 0.0, 1.0), "delta": (0.0,), "d": (0.0,)}  # fmt: skip


def _breaks(node: Node, out: list[float]) -> None:
    if node[0] == "call" and node[1] in _BREAKS and _const(node[2]) is None:
        inner: list[float] = []
        _breaks(node[2], inner)
        lin = _linear(node[2])
        if inner or lin is None or lin[0] == 0:
            raise Unsupported(f"{node[1]}() needs an argument a·t + b")
        out += [(b - lin[1]) / lin[0] for b in _BREAKS[node[1]]]
        return
    for child in node[1:]:
        if isinstance(child, tuple):
            _breaks(child, out)


def _num(v: float) -> Node:
    return ("num", float(v))


def _resolve(node: Node, at: float, discrete: bool) -> Node:
    """The formula that holds around t = ``at``, with no piecewise function left in it."""
    kind = node[0]
    if kind in ("num", "var"):
        return node
    if kind == "neg":
        return ("neg", _resolve(node[1], at, discrete))
    if kind == "call":
        name, arg = node[1], _resolve(node[2], at, discrete)
        if name not in _BREAKS:
            return ("call", name, arg)
        c = _const(arg)
        lin = (0.0, c) if c is not None else _linear(arg)
        if lin is None:
            raise Unsupported(f"{name}() needs an argument a·t + b")
        v = lin[1] if c is not None else lin[0] * at + lin[1]
        if name in ("u", "step"):
            return _num(1.0 if v > 0 or (discrete and v == 0) else 0.5 if v == 0 else 0.0)
        if name in ("sgn", "sign"):
            return _num((v > 0) - (v < 0))
        if name in ("ramp", "r"):
            return arg if v > 0 else _num(0)
        if name == "abs":
            return arg if v > 0 else ("neg", arg)
        if name == "rect":
            return _num(1.0 if abs(v) < 0.5 else 0.5 if abs(v) == 0.5 else 0.0)
        if name == "tri":
            return _num(0) if abs(v) >= 1 else ("-", _num(1), arg) if v > 0 else ("+", _num(1), arg)
        return _num(1.0 if c == 0 else 0.0)  # delta[n], between its samples
    a, b = _resolve(node[1], at, discrete), _resolve(node[2], at, discrete)
    if kind == "*" and (a == ("num", 0.0) or b == ("num", 0.0)):
        return _num(0)
    if kind == "/" and a == ("num", 0.0):
        return a
    if kind == "^" and discrete:
        base = _const(a)
        if base is not None and base < 0 and _const(b) is None:  # (−r)^n = r^n·cos(πn) at whole n
            return ("*", ("^", _num(-base), b), ("call", "cos", ("*", _num(math.pi), b)))
    return (kind, a, b)


def pieces(text: str, variable: str = "t") -> Pieces | None:
    """The formula on every interval between its breakpoints, over the whole axis; None outside the library."""
    try:
        tree = parse_ast(text, variable)
        found: list[float] = []
        _breaks(tree, found)
        edges = [-INF]
        for b in sorted(found):
            if edges[-1] == -INF or b - edges[-1] > 1e-9 * max(1.0, abs(b)):
                edges.append(b)
        edges.append(INF)
        out: Pieces = []
        for a, b in itertools.pairwise(edges):
            mid = 0.0 if a == -INF and b == INF else b - 1.0 if a == -INF else a + 1.0 if b == INF else (a + b) / 2
            out.append((a, b, _modes(_resolve(tree, mid, variable == "n"))))
    except (ExprError, Unsupported, OverflowError, ZeroDivisionError):
        return None
    return out


def forever(ms: Modes) -> bool:
    """Does this last piece go on without dying out?"""
    return any(a.real > -_TINY for _, a, _ in ms)


# --- integrals of t^n·e^(st) ---------------------------------------------------------------------


def _anti(n: int, s: complex, t: float) -> complex:
    """Antiderivative of t^n·e^(st), s ≠ 0."""
    acc, k_fact = 0j, 1.0
    for k in range(n + 1):
        acc += (-1) ** k * k_fact * t ** (n - k) / s ** (k + 1)
        k_fact *= n - k
    return acc * cmath.exp(s * t)


def integral(n: int, s: complex, a: float, b: float) -> complex:
    """∫_a^b t^n·e^(st) dt. An infinite end adds nothing: the caller has checked that it dies out, or
    that it only oscillates (then this is the finite part)."""
    if a != -INF and b != INF and abs(s) * max(abs(a), abs(b)) < 1:
        acc, sj = 0j, 1 + 0j
        for j in range(24):
            m = n + j + 1
            acc += sj * (b**m - a**m) / m
            sj *= s / (j + 1)
        return acc
    hi = 0j if b == INF else _anti(n, s, b)
    lo = 0j if a == -INF else _anti(n, s, a)
    return hi - lo


def transform(ps: Pieces, w: float, name: str = "x(t)") -> complex:
    """X(jω) = ∫ x(t)·e^(−jωt) dt in closed form."""
    acc = 0j
    for a, b, ms in ps:
        for n, sig, c in ms:
            if (b == INF and sig.real > _TINY) or (a == -INF and sig.real < -_TINY):
                raise Endless(why_grows(name))
            s = sig - 1j * w
            if (b == INF or a == -INF) and abs(s) < _LINE:
                raise Endless(why_line(name))
            acc += c * integral(n, s, a, b)
    return acc


# --- discrete time -------------------------------------------------------------------------------


def _geometric(k: int, q: complex, start: int) -> complex:
    """Σ_{n ≥ start} n^k·q^n (|q| ≤ 1, q ≠ 1)."""
    sums = [1 / (1 - q)]  # Σ_{m ≥ 0} m^j q^m
    for j in range(1, k + 1):
        sums.append(q / (1 - q) * sum(math.comb(j, i) * sums[i] for i in range(j)))
    return q**start * sum(math.comb(k, j) * start ** (k - j) * sums[j] for j in range(k + 1))


MAX_HEAD = 5000


def dtft(ps: Pieces | None, x: Any, n0: int, n1: int, omega: float, name: str = "x[n]") -> complex:
    """Σ_{n ≥ n0} x[n]·e^(−jΩn): the samples up to the last breakpoint, then the endless tail in closed form."""
    if ps is None:
        tail = [abs(x(n)) for n in range(n1 + 1, n1 + 401)]
        if max(tail) > 1e-12:
            raise Endless(why_cut(name))
        stop, ms = n1 + 1, []
    else:
        a, _, ms = ps[-1]
        stop = n0 if a == -INF else max(n0, math.floor(a) + 1)
        if stop - n0 > MAX_HEAD:
            raise Endless(why_cut(name))
    acc = sum((x(n) * cmath.exp(-1j * omega * n) for n in range(n0, stop)), 0j)
    for k, sig, c in ms:
        if sig.real > _TINY:
            raise Endless(why_grows(name))
        q = cmath.exp(sig - 1j * omega)
        if abs(1 - q) < _LINE:
            raise Endless(why_line(name))
        acc += c * _geometric(k, q, stop)
    return acc


# --- the output of a filter ----------------------------------------------------------------------


def _split(poles: list[complex]) -> list[complex]:
    """Poles made distinct: m equal ones are spread evenly about where they were, by 1e-4 (relative)."""
    out = []
    for i, p in enumerate(poles):
        same = [j for j, q in enumerate(poles) if abs(q - p) < 1e-9 * max(1.0, abs(p))]
        out.append(p + (same.index(i) - (len(same) - 1) / 2) * 1e-4 * abs(p) if len(same) > 1 else p)
    return out


def _combine(ms: Modes) -> Modes:
    """Add up terms with the same n and σ."""
    out: dict[tuple[int, complex], complex] = {}
    for n, sig, c in ms:
        key = (n, complex(round(sig.real, 12), round(sig.imag, 12)))
        out[key] = out.get(key, 0j) + c
    return [(n, sig, c) for (n, sig), c in out.items() if c != 0]


def _local(ms: Modes, a: float) -> Modes:
    """The same sum written in t' = t − a."""
    out: Modes = []
    for n, sig, c in ms:
        e = c * cmath.exp(sig * a)
        out += [(k, sig, e * math.comb(n, k) * a ** (n - k)) for k in range(n + 1)]
    return _combine(out)


def _value(ms: Modes, t: Any) -> np.ndarray:
    t = np.asarray(t, dtype=float)
    acc = np.zeros(t.shape)
    for n, sig, c in ms:
        acc = acc + (c * t**n * np.exp(sig * t)).real
    return acc


class FilterOutput:
    """y = h * x for H(s) = d + Σ r_i/(s − p_i), every p_i in the left half-plane, exactly.

    On each piece of x the output is again a sum of c·t^n·e^(μt): the filter's own modes, set by the
    state it starts the piece with, plus the response to x's modes.
    """

    def __init__(self, zeros: list[complex], poles: list[complex], gain: float, ps: Pieces) -> None:
        qs = _split(poles)
        rs = []
        for i, q in enumerate(qs):
            num, den = complex(gain), 1 + 0j
            for z in zeros:
                num *= q - z
            for j, o in enumerate(qs):
                if j != i:
                    den *= q - o
            rs.append(num / den)
        d = gain if len(zeros) == len(poles) else 0.0
        self.qs = qs
        self.out: list[tuple[float, float, float, Modes, Modes]] = []  # (a, b, origin, own modes, forced modes)
        state = [0j] * len(qs)
        for a, b, ms in ps:
            origin = a if a != -INF else b if b != INF else 0.0
            x = _local(ms, origin)
            own: Modes = []
            forced: Modes = [(n, sig, d * c) for n, sig, c in x] if d else []
            for i, (r, q) in enumerate(zip(rs, qs)):
                part: Modes = []
                for n, sig, c in x:
                    s = sig - q
                    if a == -INF and s.real <= _TINY:
                        raise Endless("x(t) was already so large before the window that the output is not finite.")
                    if abs(s) < 1e-7 * max(1.0, abs(q)):
                        part.append((n + 1, q, c / (n + 1)))
                        continue
                    f = 1.0
                    for k in range(n + 1):
                        part.append((n - k, sig, c * (-1) ** k * f / s ** (k + 1)))
                        f *= n - k
                at0 = sum((c for n, _, c in part if n == 0), 0j)
                forced += [(n, sig, r * c) for n, sig, c in part]
                z = state[i] - at0 if a != -INF else 0j
                if z:
                    own.append((0, q, r * z))
                if b != INF:
                    L = b - origin
                    state[i] = z * cmath.exp(q * L) + sum((c * L**n * cmath.exp(sig * L) for n, sig, c in part), 0j)
            self.out.append((a, b, origin, own, _combine(forced)))
        sizes = [abs(c) for *_, own, forced in self.out for _, _, c in own + forced]
        self.nil = 1e-9 * max(sizes, default=0.0)  # what cancels to rounding error, e.g. a step's level behind a high-pass

    def at(self, t: Any) -> np.ndarray:
        t = np.asarray(t, dtype=float)
        y = np.zeros(t.shape)
        for a, b, o, own, forced in self.out:
            here = (t >= a) & (t < b)
            if here.any():
                y[here] = _value(own + forced, t[here] - o)
        return y

    def _growth(self, end: int) -> tuple[bool, bool]:
        """(never dies, grows without limit) at one end of time: end −1 is t → ∞, 0 is t → −∞."""
        forced = [(n, sig.real if end else -sig.real, abs(c)) for n, sig, c in self.out[end][4]]
        stays = [(n, re) for n, re, m in forced if re > -_TINY and m > self.nil]
        return bool(stays), any(n > 0 or re > _TINY for n, re in stays)

    def energy(self) -> float:
        """∫ y² dt over all time; inf when y never dies out."""
        if self._growth(-1)[0] or self._growth(0)[0]:
            return INF
        acc = 0.0
        for a, b, o, own, forced in self.out:
            ms = [m for m in _combine(own + forced) if abs(m[2]) > self.nil or abs(m[1].real) > _TINY]
            lo, hi = (a - o if a != -INF else -INF), (b - o if b != INF else INF)
            for i, (n1, s1, c1) in enumerate(ms):
                for j in range(i, len(ms)):
                    n2, s2, c2 = ms[j]
                    acc += (1 if i == j else 2) * (c1 * c2 * integral(n1 + n2, s1 + s2, lo, hi)).real
        return max(0.0, acc)

    def peak(self) -> float:
        """The largest |y| over all time (the level it settles to counts); inf when y grows without limit."""
        if self._growth(-1)[1] or self._growth(0)[1]:
            return INF
        best = 0.0
        for a, b, o, own, forced in self.out:
            before = a == -INF
            length = INF if before or b == INF else b - o
            ms = own + forced
            spans = []
            for group in (own, own + forced):  # the filter's own ringing, then the rest of the piece
                if not group:
                    continue
                rates = [abs(sig.real) for _, sig, _ in group if abs(sig.real) > _TINY]
                span = 14 / min(rates) if rates else 0.0
                fast = max((abs(sig.imag) for _, sig, _ in group), default=0.0)
                spans.append((min(length, max(span, 4 * math.pi / fast if fast else 0.0, 1e-9)), fast))
            if len(spans) == 2:  # the own modes are spent after their span; the rest moves at the input's pace
                spans[1] = (spans[1][0], max((abs(sig.imag) for _, sig, _ in forced), default=0.0))
            for span, fast in spans:
                count = round(min(20000, max(400, 40 * span * fast / (2 * math.pi))))
                ts = np.linspace(0.0, span, count + 1) * (-1 if before else 1)
                ys = np.abs(_value(ms, ts))
                k = int(np.argmax(ys))
                best = max(best, float(ys[k]))
                l0, h0 = sorted((float(ts[max(0, k - 1)]), float(ts[min(count, k + 1)])))
                for _ in range(40):
                    m1, m2 = l0 + (h0 - l0) / 3, h0 - (h0 - l0) / 3
                    if abs(_value(ms, m1)) < abs(_value(ms, m2)):
                        l0 = m1
                    else:
                        h0 = m2
                best = max(best, float(abs(_value(ms, (l0 + h0) / 2))))
            if b == INF or before:
                steady = [(sig.imag, c) for _, sig, c in forced if abs(sig.real) <= _TINY and abs(c) > self.nil]
                if len({round(abs(w), 9) for w, _ in steady} - {0.0}) > 1:
                    raise Endless("x(t) never ends and mixes several frequencies, so the largest |y| is only approached, at no fixed time.")
                best = max(best, sum(abs(c) for _, c in steady))
        return best
