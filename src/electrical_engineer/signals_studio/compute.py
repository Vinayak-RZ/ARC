"""Headless Signals Studio: the readouts each view shows, computed in Python.

The browser keeps its own JavaScript (``ui/src/studio-engine/signals/*.js``) so plots follow a slider
at animation speed. This module is the server-side twin: same inputs as ``state.json``, same readout
ids, labels and units, so an agent gets current numbers with no browser open. Readouts that name a
solver go through ``check.check_signal`` and come back ``verified`` or ``unchecked``, exactly like the
browser's.

Each ``_view`` function follows the matching ``ui/src/slots/signals_studio/*View.jsx``; the grids
and windows are the same, so the two sides agree to plotting accuracy.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from functools import lru_cache
from typing import Any

import numpy as np

from electrical_engineer.signals_studio import exact, sdomain
from electrical_engineer.signals_studio import zdomain as zd
from electrical_engineer.signals_studio.check import check_signal, jsonable
from electrical_engineer.signals_studio.expr import ExprError, compile_expr
from electrical_engineer.signals_studio.schema import DEFAULTS, VIEWS, SignalsStudioError

PI = math.pi
TWO_PI = 2 * math.pi
Fn = Callable[[np.ndarray], np.ndarray]
CFn = Callable[[np.ndarray], np.ndarray]  # returns complex

# ---------------------------------------------------------------------------------------------
# Signal library (library.js)
# ---------------------------------------------------------------------------------------------


def _sinc(x: np.ndarray) -> np.ndarray:
    return np.sinc(x)  # numpy's sinc is sin(πx)/(πx), the studio's convention


def _frac(u: np.ndarray) -> np.ndarray:
    return u - np.floor(u)


def _half(cond_lt: np.ndarray, cond_eq: np.ndarray) -> np.ndarray:
    return np.where(cond_lt, 1.0, np.where(cond_eq, 0.5, 0.0))


def _square(u: np.ndarray) -> np.ndarray:
    p = _frac(u)
    return np.where((p == 0) | (p == 0.5), 0.0, np.where(p < 0.5, 1.0, -1.0))


def _sawtooth(u: np.ndarray) -> np.ndarray:
    p = _frac(u + 0.5)
    return np.where(p == 0, 0.0, 2 * p - 1)


SHAPES: dict[str, Fn] = {
    "rect": lambda u: _half(np.abs(u) < 0.5, np.abs(u) == 0.5),
    "tri": lambda u: np.maximum(0.0, 1 - np.abs(u)),
    "gaussian": lambda u: np.exp(-PI * u * u),
    "exp": lambda u: np.where(u > 0, np.exp(-np.maximum(u, 0)), np.where(u == 0, 0.5, 0.0)),
    "sinc": _sinc,
    "step": lambda u: _half(u > 0, u == 0),
    "ramp": lambda u: np.where(u > 0, u, 0.0),
    "sine": lambda u: np.sin(TWO_PI * u),
    "cosine": lambda u: np.cos(TWO_PI * u),
    "square": _square,
    "triangle": lambda u: (2 / PI) * np.arcsin(np.sin(TWO_PI * u)),
    "sawtooth": _sawtooth,
    "half_rect_sine": lambda u: np.maximum(0.0, np.sin(TWO_PI * u)),
    "full_rect_sine": lambda u: np.abs(np.sin(TWO_PI * u)),
}


def _G_exp(f: np.ndarray) -> np.ndarray:
    w = TWO_PI * f
    return 1 / (1 + 1j * w)


# Unit-shape transforms G(f), for shapes that have a finite one.
TRANSFORMS: dict[str, CFn] = {
    "rect": lambda f: _sinc(f).astype(complex),
    "tri": lambda f: (_sinc(f) ** 2).astype(complex),
    "gaussian": lambda f: np.exp(-PI * f * f).astype(complex),
    "exp": _G_exp,
    "sinc": lambda f: _half(np.abs(f) < 0.5, np.abs(f) == 0.5).astype(complex),
}

EXTENT = {"rect": (-0.5, 0.5), "tri": (-1, 1), "gaussian": (-1.5, 1.5), "exp": (0, 7), "sinc": (-6, 6), "step": (0, 4), "ramp": (0, 4)}
DEFAULT_EXPR = "exp(-2t)*u(t)"


def _vectorize(
    expr: str, variable: str = "t", *, nan_to_zero: bool = True, vars: dict[str, float] | None = None, impulses: bool = False
) -> Fn:
    """A typed expression as a numpy function. Undefined points count as 0, as in the browser.

    With ``impulses=True`` the function is the ordinary part and ``.impulses`` lists ``(t0, w)``.
    """
    try:
        fn = compile_expr(expr or DEFAULT_EXPR, variable, vars, impulses=impulses)
    except ExprError as exc:
        raise SignalsStudioError(str(exc)) from None

    def one(x: float) -> float:
        try:
            v = float(fn(float(x)))
        except (OverflowError, ZeroDivisionError, ValueError):
            v = math.nan
        return v if math.isfinite(v) or not nan_to_zero else 0.0

    vec = np.vectorize(one, otypes=[float])

    def g(x: np.ndarray) -> np.ndarray:
        return vec(np.asarray(x, dtype=float))

    g.impulses = list(getattr(fn, "impulses", []))  # type: ignore[attr-defined]
    return g


def _vars(s: dict[str, Any]) -> dict[str, float]:
    return dict(s.get("vars") or {})


@lru_cache(maxsize=256)
def _scan(expr: str, vars: tuple[tuple[str, float], ...]) -> tuple[float, float, bool]:
    """Where |g| is above 0.1 % of its peak over [−50, 50], and whether it is non-zero there at all."""
    vals = np.abs(_vectorize(expr, vars=dict(vars), impulses=True)(-50 + np.arange(10001) / 100))
    peak = float(vals.max())
    if not peak > 0:
        return math.inf, -math.inf, False
    big = np.nonzero(vals > 1e-3 * peak)[0]
    return float(-50 + big[0] / 100), float(-50 + big[-1] / 100), True


def reach(expr: str) -> dict[str, Any]:
    """How far a typed signal really goes: ``lo``, ``hi`` uncut, and which sides never end (``left``, ``right``)."""
    lo, hi, any_ = _scan(expr or DEFAULT_EXPR, ())
    if not any_:
        return {"lo": -1.0, "hi": 1.0, "left": False, "right": False}
    return {"lo": lo, "hi": hi, "left": lo <= -49.9, "right": hi >= 49.9}


def expr_extent(expr: str, vars: dict[str, float] | None = None) -> tuple[tuple[float, float], bool]:
    """Where a typed signal is worth drawing, stretched to hold its impulses (exprExtent in expr.js)."""
    lo, hi, any_ = _scan(expr or DEFAULT_EXPR, tuple(sorted((vars or {}).items())))
    at = [t for t, _ in unit_impulses(expr, vars)]
    if not any_ and not at:
        return (-1.0, 1.0), False
    endless = hi - lo > 20
    if endless:
        if lo <= -49.9 and hi >= 49.9:
            lo, hi = -10.0, 10.0
        elif lo <= -49.9:
            lo = hi - 20
        else:
            hi = lo + 20
    for t in at:
        lo, hi = min(lo, t), max(hi, t)
    if hi - lo < 0.02:
        lo, hi = lo - 0.5, hi + 0.5
    return (float(lo), float(hi)), endless


def _sig(p: dict[str, Any]) -> dict[str, Any]:
    return {"amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False, "expr": DEFAULT_EXPR, **p}


def make_signal(sig: dict[str, Any]) -> Fn:
    """x(t) = A·g(σ(t − t0)/w) for a library shape or a typed expression (its ordinary part:
    a typed signal's impulses come from ``signal_impulses``)."""
    s = _sig(sig)
    g = _vectorize(s["expr"], vars=_vars(s), impulses=True) if s["shape"] == "custom" else SHAPES.get(s["shape"])
    if g is None:
        raise SignalsStudioError(f"unknown signal shape {s['shape']!r}")
    if not s["width"] > 0:
        raise SignalsStudioError("width must be positive")
    sigma = -1.0 if s["reverse"] else 1.0
    amp, width, shift = float(s["amp"]), float(s["width"]), float(s["shift"])
    return lambda t: amp * g(sigma * (np.asarray(t, dtype=float) - shift) / width)


def unit_impulses(expr: str, vars: dict[str, float] | None = None) -> list[tuple[float, float]]:
    """Impulses (u0, w) of a typed g(u)."""
    return list(_vectorize(expr, vars=vars or {}, impulses=True).impulses)  # type: ignore[attr-defined]


def signal_impulses(sig: dict[str, Any]) -> list[tuple[float, float]]:
    """Impulses (t0, w) of x(t) = A·g(σ(t − t_s)/w): δ(u/w) = w·δ(u), so each lands at t_s + σ·w·u0 with weight A·w·w0."""
    s = _sig(sig)
    if s["shape"] != "custom":
        return []
    sigma = -1.0 if s["reverse"] else 1.0
    return [(s["shift"] + sigma * s["width"] * u, s["amp"] * s["width"] * w) for u, w in unit_impulses(s["expr"], _vars(s))]


def make_periodic(
    wave: str, *, amp: float = 1.0, T: float = 1.0, duty: float = 0.5, expr: str | None = None, vars: dict[str, float] | None = None
) -> Fn:
    if wave == "custom":
        g = _vectorize(expr or "exp(-t/2)", vars=vars or {}, impulses=True)
        return lambda t: amp * g(np.asarray(t) - T * np.floor(np.asarray(t) / T))
    if wave == "pulse_train":

        def train(t: np.ndarray) -> np.ndarray:
            tt = np.asarray(t, dtype=float)
            p = np.abs(tt / T - np.round(tt / T))
            return amp * np.where(p < duty / 2, 1.0, np.where(np.abs(p - duty / 2) < 1e-12, 0.5, 0.0))

        return train
    return make_signal({"shape": wave, "amp": amp, "width": T})


def periodic_impulses(expr: str | None, amp: float, T: float, vars: dict[str, float] | None = None) -> list[tuple[float, float]]:
    """Impulses of one period of a typed wave: those of g on 0 ≤ t < T, weights times A."""
    return [(t, amp * w) for t, w in unit_impulses(expr or "exp(-t/2)", vars) if 0 <= t < T]


def support(sig: dict[str, Any]) -> tuple[float, float]:
    s = _sig(sig)
    u0, u1 = expr_extent(s["expr"], _vars(s))[0] if s["shape"] == "custom" else EXTENT.get(s["shape"], (-1, 1))
    ends = [s["shift"] + (-u if s["reverse"] else u) * s["width"] for u in (u0, u1)]
    return min(ends), max(ends)


def feature_scale(sig: dict[str, Any]) -> float:
    s = _sig(sig)
    if s["shape"] != "custom":
        return float(s["width"])
    a, b = expr_extent(s["expr"], _vars(s))[0]
    return s["width"] * (b - a) / 4


def _scaled(G: CFn, sig: dict[str, Any]) -> CFn:
    s = _sig(sig)
    sigma = -1.0 if s["reverse"] else 1.0

    def X(f: np.ndarray) -> np.ndarray:
        f = np.asarray(f, dtype=float)
        return s["amp"] * s["width"] * G(sigma * s["width"] * f) * np.exp(-1j * TWO_PI * f * s["shift"])

    return X


def numeric_transform(x: Fn, a: float, b: float, n: int = 2001) -> CFn:
    ts = np.linspace(a, b, n)
    w = x(ts) * np.where((np.arange(n) == 0) | (np.arange(n) == n - 1), 0.5, 1.0)
    dt = (b - a) / (n - 1)

    def X(f: np.ndarray) -> np.ndarray:
        f = np.atleast_1d(np.asarray(f, dtype=float))
        out = np.empty(f.shape, dtype=complex)
        for i in range(0, f.size, 256):  # blocks keep the matrix small
            fb = f.ravel()[i : i + 256]
            out.ravel()[i : i + 256] = np.exp(-1j * TWO_PI * np.outer(fb, ts)) @ w * dt
        return out

    return X


def trapz(xs: np.ndarray, ys: np.ndarray) -> float:
    xs, ys = np.asarray(xs, dtype=float), np.asarray(ys, dtype=float)
    return float(np.sum(0.5 * (ys[1:] + ys[:-1]) * np.diff(xs))) if xs.size > 1 else 0.0


def nice_up(v: float) -> float:
    e = 10 ** math.floor(math.log10(v))
    return next(m * e for m in (1, 2, 5, 10) if m * e >= v)


# ---------------------------------------------------------------------------------------------
# Readouts per view
# ---------------------------------------------------------------------------------------------


def _r(rid: str, label: str, value: Any, **extra: Any) -> dict[str, Any]:
    return {"id": rid, "label": label, "value": value, **extra}


def _fmt(v: float, digits: int = 3) -> str:
    if not math.isfinite(v):
        return "—"
    return f"{v:.{digits}g}"


# Shapes the quadrature solvers cover: finite area, support known exactly (the studio cuts sinc,
# step and ramp to a window, so a solver over the true signal would disagree by design).
QUAD_SHAPES = ("rect", "tri", "gaussian", "exp")


def _quad_sig(s: dict[str, Any]) -> dict[str, Any]:
    return {k: s[k] for k in ("shape", "amp", "width", "shift", "reverse")}


def _conv_grids(xs: dict[str, Any], hs: dict[str, Any]) -> tuple[tuple[float, float], np.ndarray, np.ndarray, bool]:
    xa, xb = support(xs)
    ha, hb = support(hs)
    lo, hi = min(xa, xa + ha), max(xb, xb + hb)
    pad = 0.1 * ((hi - lo) or 1)
    view = (lo - pad, hi + pad)
    ta, tb = min(view[0], xa), max(view[1], xb)
    want = min(feature_scale(xs), feature_scale(hs)) / 200
    m = max(1, math.ceil(max(3000 / (tb - ta), min(1 / want, 20000 / (tb - ta)))))
    k0, k1 = math.floor(ta * m), math.ceil(tb * m)
    taus = (k0 + np.arange(k1 - k0 + 1)) / m
    return view, taus, np.linspace(view[0], view[1], 401), 1 / m > want * 10


def formula_sequence(expr: str, k_lo: int, k_hi: int) -> tuple[list[float], int]:
    """x[k] = g(k) for k_lo ≤ k ≤ k_hi, zeros trimmed from both ends (sequenceFromFormula in convolve.js).

    Returns (samples, index of the first). Undefined points count as 0; all zeros gives [0] at k_lo.
    """
    vals = [float(v) for v in _vectorize(expr, "n")(np.arange(k_lo, k_hi + 1))]
    nz = [i for i, v in enumerate(vals) if v != 0]
    if not nz:
        return [0.0], k_lo
    return vals[nz[0] : nz[-1] + 1], k_lo + nz[0]


def dt_sequences(p: dict[str, Any]) -> tuple[list[float], int, list[float], int]:
    """(x, x_start, h, h_start) for discrete convolution: typed numbers, or formulas in n."""
    if p.get("seq") == "formula":
        k_lo, k_hi = int(p["k_lo"]), int(p["k_hi"])
        x, x0 = formula_sequence(p["x_expr"], k_lo, k_hi)
        h, h0 = formula_sequence(p["h_expr"], k_lo, k_hi)
        return x, x0, h, h0
    return [float(v) for v in p["x_values"]], int(p["x_start"]), [float(v) for v in p["h_values"]], int(p["h_start"])


def dt_window(x: list[float], x0: int, h: list[float], h0: int, y_len: int) -> tuple[int, int]:
    start = x0 + h0
    end = start + max(0, y_len - 1)
    return min(x0, h0, start) - 2, max(x0 + len(x), h0 + len(h), end) + 2


def seq_text(y: list[float]) -> str:
    shown = y if len(y) <= 10 else y[:8]
    return ", ".join(_fmt(v) for v in shown) + ("" if len(y) <= 10 else f", … ({len(y)} samples)")


def _convolution(p: dict[str, Any]) -> list[dict[str, Any]]:
    if p.get("mode") == "dt":
        x, x0, h, h0 = dt_sequences(p)
        y = np.convolve(x, h).tolist() if x and h else []
        start = x0 + h0
        end = start + max(0, len(y) - 1)
        lo, hi = dt_window(x, x0, h, h0, len(y))
        n = min(hi, max(lo, int(p["n"])))
        yn = y[n - start] if 0 <= n - start < len(y) else 0.0
        return [
            _r("yn", f"y[{n}]", yn, reason="Shown for the cursor; the full sequence is checked."),
            _r("yseq", f"y[{start}…{end}]", y, text=seq_text(y), solver="dt_convolution", key="y",
               params={"x": x, "h": h, "x_start": x0, "h_start": h0}),
            _r("ysum", "Σ y", float(sum(y)), solver="dt_convolution", params={"x": x, "h": h}),
        ]
    xs, hs = _sig(p["x"]), _sig(p["h"])
    view, taus, ts, coarse = _conv_grids(xs, hs)
    x, h = make_signal(xs), make_signal(hs)
    xi, hi = signal_impulses(xs), signal_impulses(hs)
    terms, y_imps = conv_impulse_terms(x, h, xi, hi)
    t0 = min(view[1], max(view[0], float(p["t"])))
    xt = x(taus)
    area = trapz(taus, xt * h(t0 - taus)) + float(terms(np.array([t0]))[0])
    # y on the plot grid, as the browser draws it (O(N·M), blocked)
    y = np.array([trapz(taus, xt * h(t - taus)) for t in ts]) + terms(ts)
    note = " The integration grid is coarse for these widths, so this is approximate." if coarse else ""
    exact = " Impulses are convolved exactly: x(t) * δ(t − t₀) = x(t − t₀)." if xi or hi else ""
    if xs["shape"] in QUAD_SHAPES and hs["shape"] in QUAD_SHAPES:
        y_check: dict[str, Any] = {"solver": "ct_convolution_at", "params": {"x": _quad_sig(xs), "h": _quad_sig(hs), "t_eval": t0}, "rel_tol": 5e-3}
    else:
        y_check = {"reason": "Trapezoid integral over the shaded product. Only rect, tri, gaussian and exp pairs have a solver check." + exact + note}
    ax = trapz(taus, xt) + sum(w for _, w in xi)
    ah = trapz(taus, h(taus)) + sum(w for _, w in hi)
    ay = trapz(ts, y) + sum(w for t, w in y_imps if view[0] <= t <= view[1])
    y_note = f" Plus the area of {len(y_imps)} impulse{'s' if len(y_imps) != 1 else ''} in y; y(t) itself is the part without them." if y_imps else ""
    return [
        _r("t", "t", t0, unit="s", reason="Cursor position."),
        _r("y", "y(t)", area, **y_check),
        _r("ax", "∫x · ∫h", ax * ah, reason="Area property: ∫y = ∫x·∫h (window-limited)." + (" Impulse areas count." if xi or hi else "")),
        _r("ay", "∫y", ay, reason="Trapezoid over the plotted window." + y_note),
    ]


def conv_impulse_terms(x: Fn, h: Fn, xi: list[tuple[float, float]], hi: list[tuple[float, float]]) -> tuple[Fn, list[tuple[float, float]]]:
    """The exact part of y = x * h that impulses bring: Σ b·x(t − s) + Σ a·h(t − τ) for x's impulses
    a·δ(t − τ) and h's b·δ(t − s) (ordinary parts only), and the impulses of y itself, a·b at τ + s."""

    def terms(t: np.ndarray) -> np.ndarray:
        t = np.asarray(t, dtype=float)
        out = np.zeros_like(t)
        for s_, b_ in hi:
            out = out + b_ * x(t - s_)
        for tau, a_ in xi:
            out = out + a_ * h(t - tau)
        return out

    return terms, [(tau + s_, a_ * b_) for tau, a_ in xi for s_, b_ in hi]


SOLVER_WAVES = ("square", "triangle", "sawtooth", "half_rect_sine", "full_rect_sine")


def series_coeffs(x: Fn, T: float, N: int, M: int | None = None) -> dict[str, Any]:
    M = M or max(2048, 64 * N)
    xs = x(np.arange(M) * T / M)
    a0 = float(xs.mean())
    k = np.arange(M)
    n = np.arange(1, N + 1)[:, None]
    th = TWO_PI * n * k / M
    an = 2 * (np.cos(th) @ xs) / M
    bn = 2 * (np.sin(th) @ xs) / M
    an[np.abs(an) < 1e-12] = 0
    bn[np.abs(bn) < 1e-12] = 0
    return {"a0": 0.0 if abs(a0) < 1e-12 else a0, "an": an, "bn": bn, "amp": np.hypot(an, bn), "f0": 1 / T}


def first_order(kind: str, fc: float, f: float) -> complex:
    if kind == "none":
        return 1 + 0j
    r = f / fc
    return 1 / (1 + 1j * r) if kind == "lowpass" else (1j * r) / (1 + 1j * r)


def filter_series_coeffs(c: dict[str, Any], kind: str, fc: float) -> dict[str, Any]:
    """Each harmonic through a first-order RC: the phasor aₙ − j bₙ times H(j2πnf0) (filterSeries in fourier.js)."""
    if kind == "none":
        return c
    n = np.arange(1, c["an"].size + 1)
    H = np.array([first_order(kind, fc, k * c["f0"]) for k in n])
    ph = (c["an"] - 1j * c["bn"]) * H
    an, bn = ph.real.copy(), -ph.imag
    an[np.abs(an) < 1e-12] = 0
    bn[np.abs(bn) < 1e-12] = 0
    return {**c, "a0": c["a0"] * first_order(kind, fc, 0.0).real, "an": an, "bn": bn, "amp": np.hypot(an, bn)}


def add_series_impulses(c: dict[str, Any], imps: list[tuple[float, float]], T: float) -> dict[str, Any]:
    """Add the exact coefficients of impulses w·δ(t − t0) in one period (0 ≤ t0 < T):
    a₀ += w/T, aₙ += (2w/T)·cos(2πn t0/T), bₙ += (2w/T)·sin(2πn t0/T)."""
    if not imps:
        return c
    n = np.arange(1, c["an"].size + 1)
    a0 = c["a0"] + sum(w for _, w in imps) / T
    an, bn = c["an"].copy(), c["bn"].copy()
    for t0, w in imps:
        an = an + 2 * w / T * np.cos(TWO_PI * n * t0 / T)
        bn = bn + 2 * w / T * np.sin(TWO_PI * n * t0 / T)
    an[np.abs(an) < 1e-12] = 0
    bn[np.abs(bn) < 1e-12] = 0
    return {**c, "a0": 0.0 if abs(a0) < 1e-12 else float(a0), "an": an, "bn": bn, "amp": np.hypot(an, bn)}


def series_model(p: dict[str, Any]) -> dict[str, Any]:
    """Everything the Fourier series view draws and reads: the wave, its coefficients, the partial sum on [−T, T]."""
    wave, amp, T, N = p["wave"], float(p["amp"]), float(p["T"]), int(p["N"])
    vars_ = dict(p.get("vars") or {})
    x = make_periodic(wave, amp=amp, T=T, duty=float(p["duty"]), expr=p.get("expr"), vars=vars_)
    imps = periodic_impulses(p.get("expr"), amp, T, vars_) if wave == "custom" else []
    c = add_series_impulses(series_coeffs(x, T, N, max(8192, 64 * N) if wave == "custom" else None), imps, T)
    ts = np.linspace(-T, T, 801)
    n = np.arange(1, N + 1)[:, None]
    th = TWO_PI * n * c["f0"] * ts
    approx = c["a0"] + (c["an"][:, None] * np.cos(th) + c["bn"][:, None] * np.sin(th)).sum(axis=0)
    # Each impulse repeats every period; show the copies inside [−T, T].
    shown = [(t0 + k * T, w) for t0, w in imps for k in (-1, 0, 1) if -T <= t0 + k * T <= T]
    return {"wave": wave, "amp": amp, "T": T, "N": N, "x": x, "c": c, "ts": ts, "approx": approx, "target": x(ts), "impulses": imps, "shown": shown, "vars": vars_}


def _series(p: dict[str, Any]) -> list[dict[str, Any]]:
    m = series_model(p)
    wave, amp, T, N = m["wave"], m["amp"], m["T"], m["N"]
    c, approx, target = m["c"], m["approx"], m["target"]
    mean_sq = float(np.mean(target**2))
    kept = c["a0"] ** 2 + float(np.sum(c["amp"] ** 2 / 2))
    c1 = float(c["amp"][0]) if N else 0.0
    solver = {"waveform": wave, "amplitude": amp, "f0_hz": c["f0"], "n_harmonics": N}
    if wave in SOLVER_WAVES:
        a0_check: dict[str, Any] = {"solver": "fourier_series_std", "key": "a0", "params": solver}
        c1_check: dict[str, Any] = {"solver": "fourier_series_std", "params": solver}
    else:
        numeric = {"waveform": wave, "amplitude": amp, "period_s": T, "duty": float(p["duty"]), "expr": p.get("expr") or ""}
        if m["vars"]:
            numeric["vars"] = m["vars"]
        a0_check = {"solver": "fourier_series_numeric", "key": "a0", "params": numeric}
        c1_check = {"solver": "fourier_series_numeric", "params": numeric}
    if m["impulses"]:
        power = _r("power", "Power kept", math.nan, text="—", unit="%", reason="An impulse has infinite power, so no share of it can be kept.")
    else:
        power = _r("power", "Power kept", 100 * kept / mean_sq if mean_sq else math.nan, unit="%", reason="Parseval: (a₀² + Σ(aₙ²+bₙ²)/2) / mean x².")
    out = [
        _r("a0", "a₀ (DC)", c["a0"], **a0_check),
        _r("c1", "|c₁| fundamental", c1, **c1_check),
        _r("peak", "Peak of partial sum", float(approx.max()), reason="Read from the plotted partial sum."),
        power,
    ]
    if p.get("system", "none") != "none":
        out.append(_r("h1", "|H| at the fundamental", abs(first_order(p["system"], float(p["cutoff"]), c["f0"])),
                      reason="First-order RC: 1/√(1 + (f/f_c)²) for low-pass."))
    return out


def dft_magnitude(samples: np.ndarray, fs: float) -> dict[str, Any]:
    mag = np.abs(np.fft.rfft(np.asarray(samples, dtype=float)))
    freqs = np.fft.rfftfreq(len(samples), 1 / fs)
    idx = int(np.argmax(mag[1:]) + 1) if mag.size > 1 else 0
    return {"magnitude": mag, "freqs": freqs, "dominant_hz": float(freqs[idx])}


def essential_bandwidth(fs: np.ndarray, mags: np.ndarray, total: float, share: float = 0.95) -> float:
    mid = int(np.argmax(fs >= 0)) if np.any(fs >= 0) else -1
    if mid < 0 or not total > 0:
        return math.nan
    acc = 0.0
    for k in range(mid + 1, fs.size):
        acc += (mags[k] ** 2 + mags[k - 1] ** 2) * (fs[k] - fs[k - 1])
        if acc >= share * total:
            return float(fs[k])
    return math.nan


_FT_FS = 64
_FT_SAMPLE_T = -8 + np.arange(1024) / _FT_FS


def impulse_transform(imps: list[tuple[float, float]]) -> CFn:
    """Σ w·e^(−j2πf t0): the exact transform of impulses w·δ(t − t0)."""

    def X(f: np.ndarray) -> np.ndarray:
        f = np.asarray(f, dtype=float)
        out = np.zeros(f.shape, dtype=complex)
        for t0, w in imps:
            out = out + w * np.exp(-1j * TWO_PI * f * t0)
        return out

    return X


def deposit_impulses(samples: np.ndarray, sample_t: np.ndarray, fs: float, imps: list[tuple[float, float]]) -> np.ndarray:
    """Sampled impulses: each w·δ(t − t0) adds w·fs to the sample nearest t0 (area w over one sample)."""
    out = np.array(samples, dtype=float)
    for t0, w in imps:
        k = math.floor((t0 - float(sample_t[0])) * fs + 0.5)  # half up, as Math.round in the browser
        if 0 <= k < out.size:
            out[k] += w * fs
    return out


def transform_model(p: dict[str, Any]) -> dict[str, Any]:
    """Everything the Fourier transform view draws and reads: x(t) on TS, X(f) on fs, the impulses."""
    sig = _sig(p["signal"])
    custom = sig["shape"] == "custom"
    modulate, fc = bool(p.get("modulate")), float(p.get("fc") or 3)
    base = make_signal(sig)
    imps = signal_impulses(sig)
    if custom:
        unit = {**sig, "amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False}
        a, b = support(unit)
        raw = numeric_transform(make_signal(unit), a - 0.05 * (b - a), b + 0.05 * (b - a), 2001)
        unit_imps = unit_impulses(sig["expr"], _vars(sig))
        G = (lambda u: raw(u) + impulse_transform(unit_imps)(u)) if unit_imps else raw
        S = _scaled(G, sig)
    else:
        S = _scaled(TRANSFORMS[sig["shape"]], sig) if sig["shape"] in TRANSFORMS else None
        if S is None:
            raise SignalsStudioError(f"{sig['shape']} has no finite Fourier transform")

    def x(t: np.ndarray) -> np.ndarray:
        v = base(t)
        return v * np.cos(TWO_PI * fc * np.asarray(t)) if modulate else v

    def X(f: np.ndarray) -> np.ndarray:
        return (S(np.asarray(f) - fc) + S(np.asarray(f) + fc)) / 2 if modulate else S(f)

    # x(t)·cos(2πf_c t) scales each impulse by cos(2πf_c t0).
    x_imps = [(t0, w * math.cos(TWO_PI * fc * t0)) for t0, w in imps] if modulate else imps
    sa, sb = support(sig)
    scale = feature_scale(sig)
    half = nice_up(max(abs(sa), abs(sb), 0.5 * sig["width"]) * 1.15)
    dt_want = min(scale / 100, 1 / (20 * abs(fc)) if modulate else math.inf)
    nT = round(min(4001 if custom else 20001, max(1201, 2 * half / dt_want + 1)))
    fmax = nice_up((8 / max(1e-3, sb - sa) if custom else 4 / sig["width"]) + (abs(fc) if modulate else 0))
    nF = round(min(1201 if custom else 20001, max(1201, 20 * fmax * scale)))
    fs = np.linspace(-fmax, fmax, nF)
    spec = X(fs)
    mags = np.abs(spec)
    peak = float(mags.max()) if mags.size else 0.0
    phase = np.where(mags > 1e-2 * peak, np.angle(spec), np.nan)
    return {
        "sig": sig, "custom": custom, "modulate": modulate, "fc": fc, "x": x, "X": X, "impulses": x_imps,
        "half": half, "TS": np.linspace(-half, half, nT), "fmax": fmax, "fs": fs, "mags": mags, "phase": phase, "scale": scale,
    }


def _transform(p: dict[str, Any]) -> list[dict[str, Any]]:
    m = transform_model(p)
    sig, custom, modulate, fc, x, X = m["sig"], m["custom"], m["modulate"], m["fc"], m["x"], m["X"]
    TS, fs, mags, half, fmax, scale, imps = m["TS"], m["fs"], m["mags"], m["half"], m["fmax"], m["scale"], m["impulses"]
    e_band = fmax if custom else 50 * fmax
    samples = deposit_impulses(x(_FT_SAMPLE_T), _FT_SAMPLE_T, _FT_FS, imps)
    dft = dft_magnitude(samples, _FT_FS)
    x0 = float(np.real(X(np.array([0.0]))[0]))
    if imps:
        inf = "An impulse has infinite energy."
        energy = [
            _r("et", "Energy ∫|x|² dt", math.nan, text="∞", reason=inf),
            _r("ef", "Energy ∫|X|² df", math.nan, text="∞", reason=inf + " Its |X(f)| never dies out."),
            _r("bw", "95% energy bandwidth", math.nan, unit="Hz", text="—", reason=inf + " No band holds 95% of it."),
        ]
        x0_check: dict[str, Any] = {"reason": "Numerical transform of the ordinary part plus Σ w·e^(−j2πf t₀) for the impulses, exactly. No solver check for typed signals."}
    else:
        energy_t = trapz(TS, x(TS) ** 2)
        grid = fs if custom else np.linspace(-e_band, e_band, min(200001, max(20001, round(40 * e_band * scale))))
        energy_f = trapz(grid, np.abs(X(grid)) ** 2)
        band_note = " (the plotted band), so a signal with jumps comes out a little low" if custom else ""
        if sig["shape"] in QUAD_SHAPES:
            qp = {"signal": _quad_sig(sig), "f_hz": 0.0, "modulate": 1.0 if modulate else 0.0, "fc_hz": fc}
            x0_check = {"solver": "ct_transform_at", "params": qp}
            et_check: dict[str, Any] = {"solver": "ct_transform_at", "key": "energy", "params": qp}
        else:
            why = "typed signals" if custom else f"{sig['shape']} (the plot cuts it to a window)"
            x0_check = {"reason": f"{'Numerical' if custom else 'Closed-form'} transform. No solver check for {why}."}
            et_check = {"reason": f"Trapezoid over {_fmt(-half)}…{_fmt(half)} s."}
        energy = [
            _r("et", "Energy ∫|x|² dt", energy_t, **et_check),
            _r("ef", "Energy ∫|X|² df", energy_f, reason=f"Parseval: should match ∫|x|² dt. Summed over ±{_fmt(e_band)} Hz{band_note}."),
            _r("bw", "95% energy bandwidth", essential_bandwidth(fs, mags, energy_t), unit="Hz",
               reason="Smallest B with ∫₋B^B |X|² df ≥ 95% of the energy in time."),
        ]
    return [
        _r("x0", "X(0) = ∫x dt", x0, **x0_check),
        *energy,
        _r("dft", "Strongest non-DC DFT bin", dft["dominant_hz"], unit="Hz", solver="dft_spectrum",
           params={"samples": samples.tolist(), "fs_hz": _FT_FS}),
    ]


# --- Laplace (laplace.js) ---


def expand_roots(roots: list[dict[str, Any]], kind: str) -> list[complex]:
    out: list[complex] = []
    for r in roots:
        if r["kind"] != kind:
            continue
        out.append(complex(r["re"], r["im"]))
        if r["im"] > 0:
            out.append(complex(r["re"], -r["im"]))
    return out


def _separate(poles: list[complex]) -> list[complex]:
    out: list[complex] = []
    for p in poles:
        q, k = p, 0
        while any(abs(o - q) < 1e-9 for o in out):
            k += 1
            q = complex(p.real + k * 1e-6 * max(1.0, abs(p)), p.imag)
        out.append(q)
    return out


def residues(zeros: list[complex], poles: list[complex], gain: float) -> tuple[list[complex], list[complex], float]:
    if len(zeros) > len(poles):
        raise SignalsStudioError("improper H(s): more zeros than poles")
    ps = _separate(poles)
    res = []
    for i, p in enumerate(ps):
        num = gain * np.prod([p - z for z in zeros]) if zeros else gain
        den = np.prod([p - q for j, q in enumerate(ps) if j != i]) if len(ps) > 1 else 1.0
        res.append(complex(num / den))
    return res, ps, gain if len(zeros) == len(poles) else 0.0


def impulse_at(zeros: list[complex], poles: list[complex], gain: float, t: np.ndarray) -> np.ndarray:
    t = np.asarray(t, dtype=float)
    rs, ps, _ = residues(zeros, poles, gain)
    acc = sum((r * np.exp(p * t)).real for r, p in zip(rs, ps)) if rs else np.zeros_like(t)
    return np.where(t < 0, 0.0, acc)


def step_at(zeros: list[complex], poles: list[complex], gain: float, t: np.ndarray) -> np.ndarray:
    poles2 = [*poles, 0j]
    _, _, direct = residues(zeros, poles2, gain)
    return np.where(np.asarray(t) < 0, 0.0, impulse_at(zeros, poles2, gain, t) + direct)


def stability(poles: list[complex], eps: float = 1e-9) -> str:
    if any(p.real > eps for p in poles):
        return "unstable"
    if any(p.real >= -eps for p in poles):
        return "marginal"
    return "stable"


def _poly(roots: list[complex]) -> list[float]:
    c = np.poly(roots) if roots else np.array([1.0])
    return [0.0 if abs(v) < 1e-12 else float(v) for v in np.real(c)]


def _laplace(p: dict[str, Any]) -> list[dict[str, Any]]:
    gain = float(p["gain"])
    poles, zeros = expand_roots(p["roots"], "pole"), expand_roots(p["roots"], "zero")
    stab = stability(poles)
    num = [v * gain for v in _poly(zeros)]
    den = _poly(poles)
    proper = len(zeros) < len(poles)
    decays = [-q.real for q in poles if -q.real > 1e-6]
    if stab == "stable":
        t_end = min(60.0, max(1.0, 7 / min(decays)))
    else:
        t_end = min(60.0, 12 / max(0.5, *[abs(q) for q in poles]))
    ts = np.linspace(0, t_end, 501)
    t_cur = min(float(p["t"]), t_end)
    h_now = float(impulse_at(zeros, poles, gain, np.array([t_cur]))[0])
    dc_num = np.polyval(num, 0)
    dc_den = np.polyval(den, 0)
    dc = float(dc_num / dc_den) if abs(dc_den) > 1e-15 else math.inf
    final = dc if stab == "stable" else math.nan
    if stab == "stable" and abs(final) > 1e-9:
        ys = step_at(zeros, poles, gain, ts)
        overshoot = 100 * (float(np.max(ys / final)) - 1)
    else:
        overshoot = math.nan
    res = [q.real for q in poles]
    side = p.get("side", "causal")
    if not res:
        roc = "whole plane"
    elif side == "causal":
        roc = f"Re(s) > {_fmt(max(res))}"
    else:
        roc = f"Re(s) < {_fmt(min(res))}"
    h_extra: dict[str, Any] = (
        {"solver": "laplace_inverse_pf", "params": {"num": num, "den": den, "t_eval": t_cur}, "rel_tol": 1e-3}
        if proper
        else {"reason": "H(s) is biproper, so h(t) also has a K·δ(t) term. The solver adds that term as a constant instead."}
    )
    tf = {"solver": "rational_tf", "params": {"num": num, "den": den, "w": float(p.get("w", 1.0))}, "rel_tol": 1e-6}
    return [
        _r("h", f"h({_fmt(t_cur)})", h_now, **h_extra),
        _r("dc", "H(0)", dc, **({**tf, "key": "dc_gain"} if math.isfinite(dc) else {"reason": "H(s) has a pole at s = 0."})),
        _r("fv", "Step final value", final,
           **({**tf, "key": "final_value"} if stab == "stable" else {"reason": "No final value: the system is not stable."})),
        _r("os", "Step overshoot", overshoot, unit="%", reason="Read from the step response."),
        _r("roc", "ROC", 0, text=roc, reason="Bounded by the outermost pole on the chosen side."),
        _r("stability", "Stability", stab, text=stab, reason="Poles in the open left half-plane: stable; any in the right: unstable."),
        *laplace_more(p, zeros, poles, num, den, t_cur, tf),
    ]


def h_jw(num: list[float], den: list[float], w: float) -> complex:
    s = 1j * w
    return complex(np.polyval(num, s) / np.polyval(den, s))


def response_system(p: dict[str, Any], num: list[float], poles: list[complex]) -> dict[str, Any]:
    """What the response plot and readout need for the chosen input: exact partial fractions of
    Y(s) = H(s)·X(s) when X(s) is in the library, else h(t) for a numerical convolution with x(t)."""
    kind = p.get("input", "step")
    if kind == "impulse":
        terms, direct = sdomain.pfe(num, poles)
        return {"kind": kind, "exact": True, "terms": terms, "direct": direct, "num": num, "poles": poles}
    if kind == "typed":
        X = sdomain.laplace_of(p.get("x") or DEFAULTS["laplace"]["x"])
        if not X["ok"]:
            terms, direct = sdomain.pfe(num, poles)
            return {"kind": kind, "exact": False, "terms": terms, "direct": direct, "X": X}
        num_y = [float(v) for v in np.polymul(num, X["num"])]
        poles_y = [*poles, *X["poles"]]
        terms, direct = sdomain.pfe(num_y, poles_y)
        return {"kind": kind, "exact": True, "terms": terms, "direct": direct, "num": num_y, "poles": poles_y, "X": X}
    poles_y = [*poles, 0j]
    terms, direct = sdomain.pfe(num, poles_y)
    return {"kind": "step", "exact": True, "terms": terms, "direct": direct, "num": num, "poles": poles_y}


def convolve_at(terms: list, direct: float, x: Fn, t: float, n: int = 4001) -> float:
    """y(t) = ∫₀^t h(τ)·x(t − τ) dτ + D·x(t), trapezoid on n points."""
    if t <= 0:
        return float(direct * x(np.array([t]))[0]) if t == 0 else 0.0
    taus = np.linspace(0.0, t, n)
    return trapz(taus, sdomain.pfe_at(terms, taus) * x(t - taus)) + float(direct * x(np.array([t]))[0])


def convolve_grid(terms: list, direct: float, x: Fn, ts: np.ndarray) -> np.ndarray:
    """y on a uniform grid starting at t = 0: trapezoid sums of h[j]·x[i − j]."""
    h, xs = sdomain.pfe_at(terms, ts), x(ts)
    dt = float(ts[1] - ts[0]) if ts.size > 1 else 0.0
    y = np.empty_like(ts)
    for i in range(ts.size):
        prod = h[: i + 1] * xs[i::-1]
        y[i] = dt * (prod.sum() - 0.5 * (prod[0] + prod[-1])) if i else 0.0
    return y + direct * xs


_INPUT_NAME = {"step": "to a step", "impulse": "to an impulse", "typed": "to x(t)"}


def laplace_more(p: dict[str, Any], zeros: list[complex], poles: list[complex], num: list[float], den: list[float],
                 t_cur: float, tf: dict[str, Any]) -> list[dict[str, Any]]:
    """Readouts for #94: partial fractions, Bode at ω, the response to the chosen input, X(s)."""
    w = float(p.get("w", 1.0))
    terms, direct = sdomain.pfe(num, poles)
    H = h_jw(num, den, w)
    mag = abs(H)
    out = [
        _r("pfe", "Partial fractions of H(s)", sorted((abs(c) for _, _, c in terms), reverse=True),
           text=sdomain.pfe_text(terms, direct), **tf, key="residue_mags"),
        _r("mag", f"|H(j{_fmt(w)})|", 20 * math.log10(mag) if mag > 0 else -math.inf, unit="dB",
           **({**tf, "key": "mag_db"} if mag > 0 else {"reason": "H has a zero on the jω axis here."})),
        _r("phase", f"∠H(j{_fmt(w)})", math.degrees(math.atan2(H.imag, H.real)), unit="°", **tf, key="phase_deg"),
    ]
    sysy = response_system(p, num, poles)
    label = f"y({_fmt(t_cur)}) {_INPUT_NAME[sysy['kind']]}"
    if sysy["exact"]:
        y = float(sdomain.pfe_at(sysy["terms"], np.array([t_cur]))[0])
        if abs(sysy["direct"]) > 0:
            extra: dict[str, Any] = {"reason": "Y(s) is biproper, so y(t) also has a δ(t) term. The solver adds that term as a constant instead."}
        else:
            den_y = [float(v.real) for v in sdomain.cpoly(sysy["poles"])]
            extra = {"solver": "laplace_inverse_pf", "params": {"num": sysy["num"], "den": den_y, "t_eval": t_cur}, "rel_tol": 1e-4}
        out.append(_r("y", label, y, **extra))
    else:
        x = _vectorize(p["x"])
        y = convolve_at(sysy["terms"], sysy["direct"], x, t_cur)
        out.append(_r("y", label, y, solver="laplace_response_at", rel_tol=2e-3,
                      params={"num": num, "den": den, "expr": p["x"], "t_eval": t_cur}))
    if sysy["kind"] == "typed":
        X = sysy["X"]
        if X["ok"]:
            out.append(_r("X", "X(s)", 0, text=sdomain.ratio_text(X["num"], X["den"]),
                          reason="From the library pairs: t^k·e^(at) ↔ k!/(s − a)^(k+1), with cos and sin as pairs of e^(±jωt)."))
            s0 = max([0.0, *[q.real for q in X["poles"]]]) + 1.0
            xv = float(np.polyval(X["num"], s0) / np.polyval(X["den"], s0))
            out.append(_r("X_at", f"X({_fmt(s0)})", xv, solver="laplace_transform_at", rel_tol=1e-5,
                          params={"expr": p["x"], "s0": s0, "t_max": 80.0}))
        else:
            out.append(_r("X", "X(s)", 0, text="not in the library",
                          reason=f"No library pair: {X['reason'].rstrip('.')}. y(t) is a numerical convolution with h(t)."))
    return out



# --- Sampling (fourier.js aliasOf / reconstruct) ---


def alias_of(f: float, fs: float) -> tuple[float, bool]:
    if not fs > 0:
        return abs(f), False
    return abs(f - fs * round(f / fs)), fs >= 2 * abs(f)


def _reconstruct(method: str, tn: np.ndarray, xs: np.ndarray, fs: float, t: np.ndarray) -> np.ndarray:
    t = np.asarray(t, dtype=float)
    if not tn.size:
        return np.zeros_like(t)
    k = np.floor((t - tn[0]) * fs + 1e-9).astype(int)
    if method == "zoh":
        ok = (k >= 0) & (k < xs.size)
        return np.where(ok, xs[np.clip(k, 0, xs.size - 1)], 0.0)
    if method == "foh":
        kk = np.clip(k, 0, max(0, xs.size - 2))
        p = (t - tn[kk]) * fs
        nxt = xs[np.clip(kk + 1, 0, xs.size - 1)]
        lin = xs[kk] + p * (nxt - xs[kk])
        return np.where((k >= 0) & (k < xs.size - 1), lin, np.where(k == xs.size - 1, xs[-1], 0.0))
    return np.sinc(fs * (t[:, None] - tn[None, :])) @ xs


def _sample(x: Fn, fs: float, t0: float, t1: float) -> tuple[np.ndarray, np.ndarray]:
    n0 = math.ceil(t0 * fs)
    n1 = math.floor((t1 + 1e-12) * fs)
    tn = np.arange(n0, n1 + 1) / fs
    return tn, x(tn)


_RECON_NAME = {"ideal": "ideal reconstruction", "zoh": "zero-order hold", "foh": "first-order hold"}


def filtered_pulse(B: float, fc: float) -> Fn:
    """sinc²(Bt) after an ideal low-pass at fc: (2/B)∫₀^c (1 − f/B) cos(2πft) df, c = min(B, fc)."""
    c = min(B, fc)

    def x(t: np.ndarray) -> np.ndarray:
        t = np.asarray(t, dtype=float)
        a = TWO_PI * np.where(np.abs(t) < 1e-9, 1.0, t)
        body = (2 / B) * (np.sin(a * c) / a - (1 / B) * ((c * np.sin(a * c)) / a + (np.cos(a * c) - 1) / (a * a)))
        return np.where(np.abs(t) < 1e-9, (2 / B) * (c - c * c / (2 * B)), body)

    return x


MAX_SAMPLES = 4000


def lowpassed(X: CFn, fc: float, n: int = 801) -> Fn:
    """x after an ideal low-pass at fc, from its spectrum: ∫_{−fc}^{fc} X(f)·e^(j2πft) df (trapezoid)."""
    fg = np.linspace(-fc, fc, n)
    w = X(fg) * np.where((np.arange(n) == 0) | (np.arange(n) == n - 1), 0.5, 1.0) * (fg[1] - fg[0])

    def x(t: np.ndarray) -> np.ndarray:
        t = np.atleast_1d(np.asarray(t, dtype=float))
        return np.real(np.exp(1j * TWO_PI * np.outer(t, fg)) @ w)

    return x


def typed_sampling(p: dict[str, Any]) -> dict[str, Any]:
    """Sample a typed x(t): band edge (exact from the formula, or the 99 % energy bandwidth),
    samples, reconstruction and its error. The panels draw the same arrays."""
    expr, fs, recon = p.get("expr") or DEFAULTS["sampling"]["expr"], float(p["fs"]), p["recon"]
    x = _vectorize(expr)
    (lo, hi), endless = expr_extent(expr)
    L = hi - lo
    if fs * L > MAX_SAMPLES:
        raise SignalsStudioError(f"sampling: fₛ = {fs:g} Hz over a {L:g} s window is more than {MAX_SAMPLES} samples; lower fₛ")
    bw = sdomain.bandwidth_of(expr)
    tt = np.linspace(lo, hi, 2001)
    energy = trapz(tt, x(tt) ** 2)
    X = numeric_transform(x, lo, hi, 2001)
    fe = np.linspace(0.0, 200.0 / L, 1001)
    b99 = essential_bandwidth(fe, np.abs(X(fe)), energy, 0.99)
    band = bw["B"] if bw["limited"] else b99
    sampled: Fn = x
    if p.get("anti_alias") and not (bw["limited"] and band <= fs / 2):
        sampled = lowpassed(X, min(fs / 2, 500.0 / L))
    pad = max(0.0, min(L / 2, (MAX_SAMPLES / fs - L) / 2))
    tn, xs = _sample(sampled, fs, lo - pad, hi + pad)
    ts = np.linspace(lo, hi, 801)
    rebuilt = _reconstruct(recon, tn, xs, fs, ts)
    xo = x(ts)
    return {"x": x, "X": X, "lo": lo, "hi": hi, "endless": endless, "bw": bw, "b99": b99, "band": band,
            "tn": tn, "xs": xs, "ts": ts, "xo": xo, "rebuilt": rebuilt, "sampled": sampled,
            "err": float(np.max(np.abs(rebuilt - xo)))}


def tones_sum(tones: list[dict[str, float]]) -> Fn:
    return lambda t: sum(tn["amp"] * np.cos(TWO_PI * tn["f"] * np.asarray(t, dtype=float)) for tn in tones) + 0 * np.asarray(t, dtype=float)


def tones_sampling(p: dict[str, Any]) -> dict[str, Any]:
    tones, fs, recon = p.get("tones") or DEFAULTS["sampling"]["tones"], float(p["fs"]), p["recon"]
    kept = [tn for tn in tones if not (p.get("anti_alias") and tn["f"] >= fs / 2)]
    aliases = [alias_of(tn["f"], fs)[0] for tn in tones]
    f_max = max(tn["f"] for tn in tones)
    slowest = min(min(tn["f"], a if a > 1e-6 else tn["f"]) for tn, a in zip(tones, aliases))
    T = min(4.0, max(0.5, 3 / slowest))
    ts = np.linspace(0, T, 1201)
    xo = tones_sum(tones)(ts)
    if recon == "ideal":
        rebuilt = sum((tn["amp"] * np.cos(TWO_PI * alias_of(tn["f"], fs)[0] * ts) for tn in kept), np.zeros_like(ts))
    else:
        tn_, xs_ = _sample(tones_sum(kept), fs, -1 / fs, T)
        rebuilt = _reconstruct(recon, tn_, xs_, fs, ts)
    tn_, xs_ = _sample(tones_sum(kept), fs, 0.0, T)
    return {"tones": tones, "kept": kept, "aliases": aliases, "f_max": f_max, "T": T, "ts": ts, "xo": xo,
            "rebuilt": rebuilt, "tn": tn_, "xs": xs_, "err": float(np.max(np.abs(rebuilt - xo)))}


def _sampling_typed(p: dict[str, Any]) -> list[dict[str, Any]]:
    fs, recon = float(p["fs"]), p["recon"]
    a = typed_sampling(p)
    band, bl = a["band"], a["bw"]["limited"]
    alias, ok = alias_of(band, fs)
    check = {"f_signal_hz": band, "fs_hz": fs}
    why = a["bw"].get("reason", "")
    nbl = f"Not band-limited: {why}." if not bl else ""
    per = fs / band if band > 0 else math.inf
    return [
        _r("ok", "Meets Nyquist", ok, solver="sampling_alias", key="nyquist_ok", params=check) if bl
        else _r("ok", "Meets Nyquist", False, reason=f"{nbl} Some of the spectrum always folds back, whatever fₛ."),
        _r("alias", "Band edge folds to", alias, unit="Hz", solver="sampling_alias", params=check) if bl
        else _r("alias", "99 % band edge folds to", alias, unit="Hz", reason="Folded from the 99 % energy bandwidth, which is a numerical estimate that no solver checks."),
        _r("rate", "Nyquist rate", 2 * band, unit="Hz", reason="2 × the band edge B read from the formula.") if bl
        else _r("rate", "Nyquist rate", None, text="none", reason=f"{nbl} 2 × the 99 % energy bandwidth is {_fmt(2 * band)} Hz."),
        _r("per", "fₛ / B", per, reason="fₛ divided by the band edge." if bl else "fₛ divided by the 99 % energy bandwidth."),
        _r("err", "Max reconstruction error", a["err"],
           reason=f"Largest |x(t) − x̂(t)| over the plotted window, {_RECON_NAME.get(recon, recon)}; samples cover a wider window."),
        _r("bw", "Band edge B" if bl else "99 % energy bandwidth", band, unit="Hz",
           reason="Exact, read from the formula: cos(2πft) is a line at f, sinc(at) ends at |a|/2, products add band edges, sums take the larger."
           if bl else "Numerical: the f below which 99 % of ∫|X(f)|² df lies (X(f) by a numerical transform)."),
        _r("bl", "Band-limited", bl, text="yes" if bl else "no", reason="Read from the formula." if bl else nbl),
    ]


def _sampling_tones(p: dict[str, Any]) -> list[dict[str, Any]]:
    fs, recon = float(p["fs"]), p["recon"]
    a = tones_sampling(p)
    f_max = a["f_max"]
    alias, ok = alias_of(f_max, fs)
    fl = [tn["f"] for tn in a["tones"]]
    multi = {"f_hz": fl, "fs_hz": fs}
    return [
        _r("ok", "Meets Nyquist", ok, solver="sampling_alias_tones", key="nyquist_ok", params=multi),
        _r("alias", "Highest tone appears at", alias, unit="Hz", solver="sampling_alias", params={"f_signal_hz": f_max, "fs_hz": fs}),
        _r("rate", "Nyquist rate", 2 * f_max, unit="Hz", reason="2 × the highest tone."),
        _r("per", "fₛ / f_max", fs / f_max, reason="fₛ divided by the highest tone frequency."),
        _r("err", "Max reconstruction error", a["err"], reason=f"Largest |x(t) − x̂(t)| over the plotted window, {_RECON_NAME.get(recon, recon)}."),
        _r("aliases", "Each tone appears at", a["aliases"], unit="Hz",
           text=", ".join(f"{_fmt(f)} → {_fmt(al)}" for f, al in zip(fl, a["aliases"])),
           solver="sampling_alias_tones", key="aliases", params=multi),
    ]


def _sampling(p: dict[str, Any]) -> list[dict[str, Any]]:
    if p["mode"] == "typed":
        return _sampling_typed(p)
    if p["mode"] == "tones":
        return _sampling_tones(p)
    mode, f, B, fs, recon = p["mode"], float(p["f"]), float(p["B"]), float(p["fs"]), p["recon"]
    band = f if mode == "tone" else B
    alias, ok = alias_of(band, fs)
    check = {"f_signal_hz": band, "fs_hz": fs}
    err: float = math.nan
    err_reason = f"Largest |x(t) − x̂(t)| over the plotted window, {_RECON_NAME.get(recon, recon)}."
    if mode == "tone":
        removed = bool(p.get("anti_alias")) and f >= fs / 2
        T = min(4.0, max(0.5, 3 / min(f, alias if alias > 1e-6 else f)))
        ts = np.linspace(0, T, 1201)
        x_orig = np.cos(TWO_PI * f * ts)
        if removed:
            out = np.zeros_like(ts)
        elif recon == "ideal":
            out = np.cos(TWO_PI * alias * ts)
        else:
            tn, xs = _sample(lambda t: np.cos(TWO_PI * f * t), fs, -1 / fs, T)
            out = _reconstruct(recon, tn, xs, fs, ts)
        err = float(np.max(np.abs(out - x_orig)))
    else:
        T = 4 / B
        ts = np.linspace(-T, T, 801)

        def pulse(t: np.ndarray) -> np.ndarray:
            return np.sinc(B * np.asarray(t)) ** 2

        sampled = filtered_pulse(B, fs / 2) if p.get("anti_alias") else pulse
        tn, xs = _sample(sampled, fs, -12, 12)
        err = float(np.max(np.abs(_reconstruct(recon, tn, xs, fs, ts) - pulse(ts))))
    return [
        _r("ok", "Meets Nyquist", ok, solver="sampling_alias", key="nyquist_ok", params=check),
        _r("alias", "Apparent frequency" if mode == "tone" else "Band edge folds to", alias, unit="Hz", solver="sampling_alias", params=check),
        _r("rate", "Nyquist rate", 2 * band, unit="Hz", reason="2 × highest frequency present."),
        _r("per", "Samples per cycle" if mode == "tone" else "fₛ / B", fs / band, reason="fₛ divided by the signal frequency."),
        _r("err", "Max reconstruction error", err, reason=err_reason),
    ]


# --- Filters (filters.js) ---


def ideal_impulse(kind: str, W: float, f0: float, td: float) -> Fn:
    if kind == "lowpass":
        return lambda t: 2 * W * np.sinc(2 * W * (np.asarray(t) - td))
    if kind == "highpass":
        return lambda t: -2 * W * np.sinc(2 * W * (np.asarray(t) - td))
    return lambda t: 4 * W * np.sinc(2 * W * (np.asarray(t) - td)) * np.cos(TWO_PI * f0 * (np.asarray(t) - td))


def practical_filter(kind: str, W: float, f0: float, td: float, L: float, taper: str) -> tuple[np.ndarray, np.ndarray, CFn]:
    hi = W + (f0 if kind == "bandpass" else 0)
    n = round(min(4001, max(801, L * hi * 40 + 1)))
    ts = td - L / 2 + np.arange(n) * L / (n - 1)
    u = (ts - td) / L
    win = np.where(np.abs(u) > 0.5, 0.0, 0.54 + 0.46 * np.cos(TWO_PI * u) if taper == "hamming" else 1.0)
    h = ideal_impulse(kind, W, f0, td)(ts) * win
    wts = h * np.where((np.arange(n) == 0) | (np.arange(n) == n - 1), 0.5, 1.0) * (L / (n - 1))

    def H(f: np.ndarray) -> np.ndarray:
        f = np.atleast_1d(np.asarray(f, dtype=float))
        out = np.exp(-1j * TWO_PI * np.outer(f, ts)) @ wts
        if kind == "highpass":
            out = out + np.exp(-1j * TWO_PI * f * td)
        return out

    return ts, h, H


def taper_at(taper: str, L: float, td: float, t: np.ndarray) -> np.ndarray:
    u = (np.asarray(t, dtype=float) - td) / L
    return np.where(np.abs(u) > 0.5, 0.0, 0.54 + 0.46 * np.cos(TWO_PI * u) if taper == "hamming" else 1.0)


def _edge_weights(n: int) -> np.ndarray:
    return np.where((np.arange(n) == 0) | (np.arange(n) == n - 1), 0.5, 1.0)


def ideal_output(kind: str, W: float, f0: float, td: float, L: float, taper: str, expr: str) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """y = x * ĥ for the windowed ideal filter (idealOutput in filters.js): both sampled on one Δt, trapezoid in τ.

    Returns (t_x, x, t_y, y). The high-pass adds x(t − t_d) for its δ(t − t_d).
    """
    hi = W + (f0 if kind == "bandpass" else 0)
    n = round(min(4001, max(801, L * hi * 40 + 1)))
    (xa, xb), _ = expr_extent(expr)
    dt = min(L, max(L / (n - 1), (xb - xa) / 3000))
    m = math.floor(L / dt + 1e-9) + 1
    taus = td - L / 2 + np.arange(m) * dt
    wts = ideal_impulse(kind, W, f0, td)(taus) * taper_at(taper, L, td, taus) * _edge_weights(m) * dt
    nx = math.floor((xb - xa) / dt + 1e-9) + 1
    tx = xa + np.arange(nx) * dt
    x = _vectorize(expr)
    xs = x(tx)
    y = np.convolve(xs, wts)
    ty = tx[0] + taus[0] + np.arange(y.size) * dt
    if kind == "highpass":
        y = y + x(ty - td)
    return tx, xs, ty, y


# --- Practical analog filters: Butterworth, Chebyshev I, RC, RLC (analogDesign in filters.js) ---
# Poles from the textbook formulas, written out the same way in JavaScript so both round alike.
# engines/solvers/signals.analog_filter_response designs the same filter with scipy.signal instead.


def csqrt(z: complex) -> complex:
    """Principal square root, spelled out so the browser's copy gives the same digits."""
    r = math.hypot(z.real, z.imag)
    re = math.sqrt(max(0.0, (r + z.real) / 2))
    im = math.sqrt(max(0.0, (r - z.real) / 2))
    return complex(re, -im if z.imag < 0 else im)


def _cprod(vals: list[complex]) -> complex:
    acc = complex(1.0, 0.0)
    for v in vals:
        acc = acc * v
    return acc


def proto_poles(design: str, N: int, ripple_db: float) -> tuple[list[complex], float]:
    """Low-pass prototype poles for a cutoff of 1 rad/s, and the gain that sets |H(0)|."""
    if design == "butterworth":
        return [complex(math.cos(a), math.sin(a)) for a in (PI * (2 * k + N - 1) / (2 * N) for k in range(1, N + 1))], 1.0
    eps = math.sqrt(10 ** (ripple_db / 10) - 1)
    mu = math.asinh(1 / eps) / N
    ps = [complex(-math.sinh(mu) * math.sin(th), math.cosh(mu) * math.cos(th)) for th in (PI * (2 * k - 1) / (2 * N) for k in range(1, N + 1))]
    k0 = _cprod([-q for q in ps]).real
    if N % 2 == 0:
        k0 /= math.sqrt(1 + eps * eps)  # even order: the passband starts at the bottom of the ripple
    return ps, k0


def analog_design(p: dict[str, Any]) -> dict[str, Any]:
    """H(s) = k·Π(s − z)/Π(s − p) for a practical analog filter, and the frequency its |H| readout uses."""
    design, kind = p["design"], p["type"]
    W, f0 = float(p["W"]), float(p["f0"])
    info: dict[str, Any] = {}
    if design in ("butterworth", "chebyshev1"):
        N = int(p["order"])
        proto, k0 = proto_poles(design, N, float(p["ripple_db"]))
        if kind == "lowpass":
            wc = TWO_PI * W
            poles, zeros, gain, f_ref = [q * wc for q in proto], [], k0 * wc**N, W
        elif kind == "highpass":
            wc = TWO_PI * W
            poles, zeros, gain, f_ref = [complex(wc, 0) / q for q in proto], [0j] * N, k0 / _cprod([-q for q in proto]).real, W
        else:
            if not W < f0:
                raise SignalsStudioError(f"band-pass edges are f0 ± W, so W ({W:g}) must be below f0 ({f0:g})")
            w1, w2 = TWO_PI * (f0 - W), TWO_PI * (f0 + W)
            w0sq, bw = w1 * w2, w2 - w1
            poles = []
            for q in proto:
                a = q * (bw / 2)
                d = csqrt(a * a - w0sq)
                poles += [a + d, a - d]
            zeros, gain, f_ref = [0j] * N, k0 * bw**N, f0 + W
    elif design == "rc":
        if kind == "bandpass":
            raise SignalsStudioError("a first-order RC has no band-pass; use rlc")
        wc = TWO_PI * W if p["by"] == "fc" else 1 / (float(p["R_ohm"]) * float(p["C_farad"]))
        poles = [complex(-wc, 0)]
        zeros, gain = ([], wc) if kind == "lowpass" else ([0j], 1.0)
        f_ref = wc / TWO_PI
    else:  # rlc
        if p["by"] == "fc":
            w0, Q = TWO_PI * (f0 if kind == "bandpass" else W), float(p["Q"])
        else:
            R, L, C = float(p["R_ohm"]), float(p["L_henry"]), float(p["C_farad"])
            w0, Q = 1 / math.sqrt(L * C), math.sqrt(L / C) / R
        a = w0 / Q
        disc = a * a / 4 - w0 * w0
        if disc >= 0:
            r = math.sqrt(disc)
            poles = [complex(-a / 2 + r, 0), complex(-a / 2 - r, 0)]
        else:
            r = math.sqrt(-disc)
            poles = [complex(-a / 2, r), complex(-a / 2, -r)]
        zeros, gain = {"lowpass": ([], w0 * w0), "highpass": ([0j, 0j], 1.0), "bandpass": ([0j], a)}[kind]
        f_ref = w0 / TWO_PI
        info = {"w0": w0, "Q": Q}
    return {"zeros": zeros, "poles": poles, "gain": float(gain), "f_ref": float(f_ref), **info}


def zpk_response(zeros: list[complex], poles: list[complex], gain: float, f: np.ndarray) -> np.ndarray:
    s = 1j * TWO_PI * np.atleast_1d(np.asarray(f, dtype=float))
    num = np.full(s.shape, complex(gain, 0))
    for z in zeros:
        num = num * (s - z)
    den = np.ones(s.shape, dtype=complex)
    for q in poles:
        den = den * (s - q)
    return num / den


def group_delay(zeros: list[complex], poles: list[complex], f: np.ndarray) -> np.ndarray:
    """τ(ω) = −dφ/dω = Σ_p Re 1/(jω − p) − Σ_z Re 1/(jω − z). Zeros at s = 0 add a constant phase, so no delay."""
    w = TWO_PI * np.atleast_1d(np.asarray(f, dtype=float))
    tau = np.zeros(w.shape)
    for q in poles:
        tau = tau + (-q.real) / (q.real**2 + (w - q.imag) ** 2)
    for z in zeros:
        if z != 0:
            tau = tau - (-z.real) / (z.real**2 + (w - z.imag) ** 2)
    return tau


def _distinct(poles: list[complex]) -> list[complex]:
    out: list[complex] = []
    for q0 in poles:
        q, k = q0, 0
        while any(abs(o - q) < 1e-9 * max(1.0, abs(q0)) for o in out):
            k += 1
            q = complex(q0.real + k * 1e-6 * max(1.0, abs(q0)), q0.imag)
        out.append(q)
    return out


def modal(zeros: list[complex], poles: list[complex], gain: float) -> tuple[list[complex], list[complex], float]:
    """H(s) = d + Σ r_i/(s − p_i). A repeated pole (critically damped RLC) is split by 1e-6 relative."""
    ps = _distinct(poles)
    rs = []
    for i, q in enumerate(ps):
        num = complex(gain, 0) * _cprod([q - z for z in zeros])
        den = _cprod([q - o for j, o in enumerate(ps) if j != i])
        rs.append(num / den)
    return rs, ps, gain if len(zeros) == len(poles) else 0.0


def analog_impulse(zeros: list[complex], poles: list[complex], gain: float, t: np.ndarray) -> np.ndarray:
    """h(t) without the direct term d·δ(t)."""
    t = np.asarray(t, dtype=float)
    rs, ps, _ = modal(zeros, poles, gain)
    acc = np.zeros(t.shape)
    for r, q in zip(rs, ps):
        acc = acc + (r * np.exp(q * np.maximum(t, 0))).real
    return np.where(t < 0, 0.0, acc)


def _foh(q: complex, h: float) -> tuple[complex, complex, complex]:
    """e^(qh), ∫₀ʰ e^(q(h−s)) ds and ∫₀ʰ e^(q(h−s)) s ds; a series when qh is small, to keep digits."""
    x = q * h
    E = complex(math.exp(x.real) * math.cos(x.imag), math.exp(x.real) * math.sin(x.imag))
    if abs(x) < 1e-3:
        I0 = h * (1 + x / 2 + x * x / 6 + x * x * x / 24)
        I1 = h * h * (0.5 + x / 6 + x * x / 24 + x * x * x / 120)
    else:
        I0 = (E - 1) / q
        I1 = (E - 1 - x) / (q * q)
    return E, I0, I1


def analog_output(zeros: list[complex], poles: list[complex], gain: float, ts: np.ndarray, xs: np.ndarray) -> np.ndarray:
    """y = h * x on a uniform grid, exact for x drawn straight between samples, from rest at ts[0]."""
    from scipy.signal import lfilter

    xs = np.asarray(xs, dtype=float)
    dt = float(ts[1] - ts[0])
    rs, ps, d = modal(zeros, poles, gain)
    y = d * xs
    for r, q in zip(rs, ps):
        E, I0, I1 = _foh(q, dt)
        c1 = I1 / dt
        u = (I0 - c1) * xs[:-1] + c1 * xs[1:]
        state = np.zeros(xs.size, dtype=complex)
        state[1:] = lfilter([1.0], [1.0, -E], u)
        y = y + (r * state).real
    return y


ANALOG_N = 4001


def analog_window(d: dict[str, Any], expr: str) -> np.ndarray:
    """Time grid for x and y: from before the input starts until the slowest pole has died out (capped)."""
    (xa, xb), _ = expr_extent(expr)
    slow = min(-q.real for q in d["poles"])
    settle = min(8 / slow, 3 * (xb - xa) + 10 / d["f_ref"])
    ta, tb = min(xa, 0.0), max(xb, 0.0) + settle
    ta -= 0.05 * (tb - ta)
    return ta + np.arange(ANALOG_N) * ((tb - ta) / (ANALOG_N - 1))


def gain_label(p: dict[str, Any]) -> str:
    design, kind = p["design"], p["type"]
    if design == "rc":
        return "|H| at f_c"
    if design == "rlc":
        return "|H| at f₀"
    if kind == "bandpass":
        return "|H| at the upper edge f₀ + W"
    return "|H| at the ripple edge W" if design == "chebyshev1" else "|H| at the cutoff W"


def filter_curves(p: dict[str, Any]) -> dict[str, Any]:
    """What the Filters view draws and reads: input and output in time, and the filter itself."""
    expr = p["input"]
    if p.get("design", "ideal") == "ideal":
        kind, W, f0, td, L, taper = p["type"], float(p["W"]), float(p["f0"]), float(p["delay"]), float(p["length"]), p["taper"]
        tx, xs, ty, y = ideal_output(kind, W, f0, td, L, taper, expr)
        return {"tx": tx, "x": xs, "ty": ty, "y": y}
    d = analog_design(p)
    ts = analog_window(d, expr)
    xs = _vectorize(expr)(ts)
    ps = exact.pieces(expr)
    out: dict[str, Any] = {"tx": ts, "x": xs, "ty": ts, "design": d, "exact": None}
    try:
        if ps is not None:
            out["exact"] = exact.FilterOutput(d["zeros"], d["poles"], d["gain"], ps)
            out["starts"] = not ps[0][2]
    except exact.Endless as exc:
        out["why"] = str(exc)
    out["y"] = out["exact"].at(ts) if out["exact"] else analog_output(d["zeros"], d["poles"], d["gain"], ts, xs)
    return out


ENERGY_ENDLESS = "This signal never ends, so its energy is infinite."
PEAK_GROWS = "x(t) grows without limit and so does y(t): it has no largest value."


def _output_readouts(c: dict[str, Any], expr: str, check: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Peak and energy of y over all time, never of the part that fits the plot."""

    def row(rid: str, value: float, **extra: Any) -> dict[str, Any]:
        return _r(rid, {"ypk": "Output peak |y|", "ey": "Output energy ∫y² dt"}[rid], value, **extra)

    y, ty = c["y"], c["ty"]
    if check is None:
        why = "Trapezoid convolution of x(t) with the truncated h(t); no solver covers the windowed filter's output."
        r = reach(expr)
        peak = float(np.max(np.abs(y))) if y.size else 0.0
        if r["left"] or r["right"]:
            why = "x(t) never ends; this is the largest |y| in the part of it that is drawn. No solver checks it."
            ps = exact.pieces(expr)
            if ps and (exact.forever(ps[-1][2]) or any(a.real < 1e-12 for _, a, _ in ps[0][2])):
                return [row("ypk", peak, reason=why), row("ey", math.nan, text="∞", reason=ENERGY_ENDLESS)]
            return [row("ypk", peak, reason=why), row("ey", math.nan, text="—", reason=exact.why_cut("x(t)"))]
        return [row("ypk", peak, reason=why), row("ey", trapz(ty, y * y), reason=why)]
    solver = {"solver": "analog_filter_response", "params": check, "rel_tol": 1e-3}
    if c.get("why"):
        return [row(k, math.nan, text="—", reason=c["why"]) for k in ("ypk", "ey")]
    if c["exact"] is None:
        if expr_extent(expr)[1]:
            return [row(k, math.nan, text="—", reason=exact.why_cut("x(t)")) for k in ("ypk", "ey")]
        return [row("ypk", float(np.max(np.abs(y))), key="y_peak", **solver), row("ey", trapz(ty, y * y), key="y_energy", **solver)]
    if not c["starts"]:
        solver = {"reason": "Exact, from the formula. No solver checks it: x(t) was already on before t = 0."}
    try:
        peak = c["exact"].peak()
        top = row("ypk", peak, key="y_peak", **solver) if math.isfinite(peak) else row("ypk", math.nan, text="∞", reason=PEAK_GROWS)
    except exact.Endless as exc:
        top = row("ypk", math.nan, text="—", reason=str(exc))
    energy = c["exact"].energy()
    return [top, row("ey", energy, key="y_energy", **solver) if math.isfinite(energy) else row("ey", math.nan, text="∞", reason=ENERGY_ENDLESS)]


def _gd_label(f_test: float) -> str:
    return "Group delay at DC" if f_test == 0 else f"Group delay at {_fmt(f_test)} Hz"


def _filters(p: dict[str, Any]) -> list[dict[str, Any]]:
    f_test = float(p["f_test"])
    if p.get("design", "ideal") != "ideal":
        return _analog_filters(p, f_test)
    kind, W, f0, td, L, taper = p["type"], float(p["W"]), float(p["f0"]), float(p["delay"]), float(p["length"]), p["taper"]
    band = f0 + W if kind == "bandpass" else W
    _, _, H = practical_filter(kind, W, f0, td, L, taper)
    fs = np.linspace(0, 2.5 * band, 801)
    gain = np.abs(H(fs))
    edge = 2 / L
    if kind == "lowpass":
        in_pass, in_stop = fs < W - edge, fs > W + edge
    elif kind == "highpass":
        in_pass, in_stop = fs > W + edge, fs < W - edge
    else:
        in_pass, in_stop = np.abs(fs - f0) < W - edge, np.abs(fs - f0) > W + edge
    ripple = float(np.max(np.where(in_pass, np.abs(gain - 1), 0.0), initial=0.0))
    stop = float(np.max(np.where(in_stop, gain, 0.0), initial=0.0))
    fp = {"kind": kind, "W": W, "f0": f0, "delay": td, "length": L, "taper": taper}
    return [
        _r("causal", "Causal", bool(td - L / 2 >= -1e-9), solver="windowed_filter_response", key="causal", params=fp),
        _r("need", "Delay needed", L / 2, unit="s", reason="Half the window length."),
        _r("ripple", "Passband ripple", ripple, solver="windowed_filter_response", params=fp, rel_tol=2e-3),
        _r("stop", "Stopband peak |H|", stop, solver="windowed_filter_response", key="stop_peak", params=fp, rel_tol=2e-3),
        _r("gd", _gd_label(f_test), td, unit="s", reason="ĥ(t) is symmetric about t_d, so the phase is linear and every frequency is delayed by t_d."),
        *_output_readouts(filter_curves(p), p["input"], None),
    ]


def _analog_filters(p: dict[str, Any], f_test: float) -> list[dict[str, Any]]:
    c = filter_curves(p)
    d = c["design"]
    design, kind = p["design"], p["type"]
    check = {
        "design": design,
        "kind": kind,
        "W": float(p["W"]),
        "f0": float(p["f0"]),
        "order": int(p["order"]),
        "ripple_db": float(p["ripple_db"]),
        "by": p["by"],
        "Q": float(p["Q"]),
        "R_ohm": float(p["R_ohm"]),
        "L_henry": float(p["L_henry"]),
        "C_farad": float(p["C_farad"]),
        "f_test": f_test,
    }
    H = zpk_response(d["zeros"], d["poles"], d["gain"], np.array([d["f_ref"]]))[0]
    out: list[dict[str, Any]] = []
    if design == "rc":
        out.append(_r("fc", "Cutoff f_c", d["f_ref"], unit="Hz", solver="analog_filter_response", key="f3db_hz", params=check, rel_tol=1e-6))
    elif design == "rlc":
        out.append(_r("fc", "Resonance f₀", d["f_ref"], unit="Hz", solver="analog_filter_response", key="f_res_hz", params=check, rel_tol=1e-6))
        out.append(_r("q", "Q", d["Q"], reason="Q = √(L/C)/R for a series RLC; set by you when the filter is given by f₀ and Q."))
    out += [
        _r("hc", gain_label(p), 20 * math.log10(abs(H)), unit="dB", solver="analog_filter_response", key="gain_db", params=check, rel_tol=1e-6),
        _r("gd", _gd_label(f_test), float(group_delay(d["zeros"], d["poles"], np.array([f_test]))[0]), unit="s",
           solver="analog_filter_response", key="group_delay_s", params=check, rel_tol=1e-4),
        *_output_readouts(c, p["input"], {**check, "expr": p["input"]}),
    ]
    return out


# --- Discrete (discrete.js) ---


def discrete_period(omega0: float, max_n: int = 1000) -> tuple[bool, int | None]:
    ratio = abs(omega0) / TWO_PI
    if ratio < 1e-12:
        return True, 1
    for N in range(1, max_n + 1):
        m = round(ratio * N)
        if m > 0 and abs(ratio * N - m) < 1e-9 * N:
            return True, N
    return False, None


_OMEGA = np.linspace(-2 * PI, 2 * PI, 1201)  # the browser's Ω grid for |X|


def _discrete(p: dict[str, Any]) -> list[dict[str, Any]]:
    if p.get("mode") == "z":
        return _discrete_z(p)
    if p.get("mode") == "dft":
        return _discrete_dft(p)
    g = _vectorize(p["expr"], "n")
    n0, n1, periodic, N0, omega0 = int(p["n0"]), int(p["n1"]), bool(p["periodic"]), int(p["N0"]), float(p["omega0"])
    ns = np.arange(n0, n1 + 1)
    xs = g(np.mod(ns, N0)) if periodic else g(ns)
    period = g(np.arange(N0))
    is_per, per_n = discrete_period(omega0)
    per = _r("per", f"cos({_fmt(omega0)}n) periodic?", is_per, text=f"yes, N₀ = {per_n}" if is_per else "no",
             reason="Periodic only when Ω₀/2π = m/N₀ is a ratio of whole numbers (checked up to N₀ = 1000).")
    if periodic:
        D = np.fft.fft(period) / N0
        mags = np.abs(D)
        half = mags[1 : N0 // 2 + 1]
        r = int(np.argmax(half) + 1) if half.size else 1
        return [
            _r("N0", "Period N₀", N0, reason="Set by you; x[0..N₀−1] repeats."),
            _r("pw", "Power (1/N₀)Σ|x|²", float(np.sum(period**2) / N0), reason="Average over one period."),
            _r("pd", "Σ|D_r|² (Parseval)", float(np.sum(mags**2)), reason="Should equal the power."),
            _r("r", "Strongest harmonic r", r, solver="dft_spectrum", params={"samples": period.tolist(), "fs_hz": N0}),
            per,
        ]
    X = np.exp(-1j * np.outer(_OMEGA, ns)) @ xs
    mag = np.abs(X)
    inside = (_OMEGA >= -PI) & (_OMEGA <= PI)
    parseval = trapz(_OMEGA[inside], mag[inside] ** 2) / TWO_PI
    return [
        _r("x0", "X at Ω = 0: Σ x[n]", float(np.sum(xs)), reason="DTFT at Ω = 0, summed over the samples shown."),
        _r("e", "Energy Σ|x[n]|²", float(np.sum(xs**2)), reason="Over the samples shown."),
        _r("pv", "(1/2π)∫|X|² dΩ", parseval, reason="Parseval over one period, −π to π; should match the energy."),
        # The studio's sweep cursor is local to the browser and starts at Ω = 0.
        _r("cur", "|X| at Ω = 0", float(abs(np.sum(xs))), reason="Press Start in the studio to sweep Ω."),
        per,
    ]


# --- Z-transform and DFT (zdomain.js, DiscreteView.jsx) ---


def z_model(p: dict[str, Any]) -> dict[str, Any]:
    """The Discrete view's system: H(z) typed or from a difference equation, with its roots."""
    sys = zd.z_system_from_text(p.get("z_source", "hz"), p["diff_eq"] if p.get("z_source") == "diff" else p["hz"])
    poles, zeros = zd.roots(sys["den"]), zd.roots(sys["num"])
    return {**sys, "poles": poles, "zeros": zeros, "rmax": zd.radius(poles)}


def impulse_z(b: list[float], a: list[float], count: int) -> list[float]:
    return zd.lfilter(b, a, [1.0] + [0.0] * (count - 1))


def _roc_text(rmax: float, has_poles: bool) -> str:
    return f"|z| > {_fmt(rmax)}" if has_poles and rmax > 0 else "all z ≠ 0" if has_poles else "whole plane"


def _discrete_z(p: dict[str, Any]) -> list[dict[str, Any]]:
    m = z_model(p)
    b, a, n, om = m["b"], m["a"], int(p["z_n"]), float(p["z_omega"])
    h = impulse_z(b, a, n + 1)
    H = zd.freq_z(b, a, om)
    stable = m["rmax"] < 1 - 1e-9
    zp = {"b": b, "a": a, "n_eval": n, "omega": om}
    return [
        _r("K", "Gain K", m["gain"], reason="H(z) = K·Π(z − zᵢ)/Π(z − pᵢ): the ratio of the leading coefficients."),
        _r("poles", "Poles", len(m["poles"]), text=zd.roots_text(m["poles"]),
           reason="Roots of the denominator; the largest |pole| is checked with np.roots."),
        _r("zeros", "Zeros", len(m["zeros"]), text=zd.roots_text(m["zeros"]), reason="Roots of the numerator."),
        _r("roc", "ROC (causal)", m["rmax"], text=_roc_text(m["rmax"], bool(m["poles"])), solver="z_system_response",
           key="pole_radius", params=zp, rel_tol=1e-6),
        _r("stable", "Stable", stable, text="yes: every pole inside |z| = 1" if stable else "no: a pole on or outside |z| = 1",
           solver="z_system_response", key="stable", params=zp),
        _r("hn", f"h[{n}]", h[n], solver="z_system_response", key="h_n", params=zp, rel_tol=1e-6),
        _r("Hw", f"|H(e^jΩ)| at Ω = {_fmt(om)}", abs(H), solver="z_system_response", key="H_mag", params=zp, rel_tol=1e-6),
        _r("dc", "H(1), DC gain", zd.dc_gain_z(b, a), reason="Σb / Σa: H(z) at z = 1 (Ω = 0)."),
    ]


def dft_model(p: dict[str, Any]) -> dict[str, Any]:
    g = _vectorize(p["expr"], "n")
    L, N = int(p["dft_L"]), int(p["dft_N"])
    if N < L:
        raise SignalsStudioError(f"discrete.dft_N must be at least dft_L ({L})")
    xs = g(np.arange(L))
    padded = np.concatenate([xs, np.zeros(N - L)])
    X = np.exp(-1j * TWO_PI * np.outer(np.arange(N), np.arange(L)) / N) @ xs
    mags = np.abs(X)
    k, best = (1 if N > 1 else 0), -1.0
    for i in range(1, N // 2 + 1):
        if mags[i] > best + 1e-12:
            k, best = i, float(mags[i])
    return {"L": L, "N": N, "xs": xs, "padded": padded, "X": X, "mags": mags, "k": k}


def _discrete_dft(p: dict[str, Any]) -> list[dict[str, Any]]:
    m = dft_model(p)
    L, N, k = m["L"], m["N"], m["k"]
    samples = m["xs"].tolist()
    bp = {"samples": samples, "n_fft": N, "k": k}
    return [
        _r("N", "DFT length N", N, reason=f"{L} samples and {N - L} zeros of padding."),
        _r("dw", "Bin spacing 2π/N", TWO_PI / N, unit="rad", reason="X[k] samples the DTFT at Ω = 2πk/N."),
        _r("k", "Strongest non-DC bin k", k, solver="dft_spectrum", key="dominant_index",
           params={"samples": m["padded"].tolist(), "fs_hz": N}),
        _r("xk", f"|X[{k}]|", float(m["mags"][k]), solver="dft_bin", params=bp, rel_tol=1e-6),
        _r("pk", "(1/N)Σ|X[k]|²", float(np.sum(m["mags"] ** 2) / N), solver="dft_bin", key="parseval", params=bp, rel_tol=1e-6),
        _r("e", "Energy Σ|x[n]|²", float(np.sum(m["xs"] ** 2)), reason="Parseval: equals (1/N)Σ|X[k]|², padding or not."),
    ]


# --- LTI system view (lti.js, LtiView.jsx) ---

_LTI_STEPS = (1000, 500, 200, 100, 50, 20, 10, 5)
LTI_N0 = -5


def lti_ct_model(p: dict[str, Any]) -> dict[str, Any]:
    """One continuous LTI story: x on a node grid t = k/m, h on the same spacing, y = x * h.

    [lo, hi] is what is drawn; it stretches to hold the cursor t. The grids of x and h reach as far
    as y needs anywhere on it, so a signal that never ends is not cut short. ``why`` is set when no
    grid can: the past that still matters goes back too far.

    Jumps take their midpoint value (u(0) = ½, and h(0) = ½·h(0⁺) for a typed H(s)), so the
    Riemann sum y(q/m) = (1/m)·Σ x_k h_(q−k) is as good as a trapezoid rule across them.
    """
    x = _vectorize(p["x"])
    (xa, xb), _ = expr_extent(p["x"])
    rx = reach(p["x"])
    direct, sys, zeros, poles = 0.0, None, [], []
    if p["system"] == "h":
        hfn = _vectorize(p["h"])
        (ha, hb), h_endless = expr_extent(p["h"])
        rh = reach(p["h"])
        unstable = False
    else:
        sys = zd.s_system_from_text(p["hs"])
        zeros, poles = zd.roots(sys["num"]), zd.roots(sys["den"])
        gain = sys["gain"]
        direct = gain if len(sys["num"]) == len(sys["den"]) else 0.0
        decays = [-q.real for q in poles if -q.real > 1e-6]
        ha, h_endless = 0.0, False
        kind = stability(poles)
        unstable = kind == "unstable"
        if kind == "stable":
            hb = min(30.0, max(1.0, 7 / min(decays)))
        else:
            hb = min(30.0, 12 / max(0.5, *[abs(q) for q in poles]))
        rh = {"lo": 0.0, "hi": hb, "left": False, "right": kind != "stable" or 7 / min(decays) > 30}

        def hfn(t: np.ndarray) -> np.ndarray:
            t = np.asarray(t, dtype=float)
            v = impulse_at(zeros, poles, gain, t)
            return np.where(t == 0, 0.5 * v, v)

    lo, hi = min(xa, xa + ha), max(xb, xb + hb)
    if unstable:  # it only grows: draw one h(t) window of it
        hi = min(hi, xa + 2 * hb)
    hi = min(hi, lo + 40)
    hi = max(hi, min(float(p.get("t", 0.0)), lo + 400))
    why = ""
    if (rx["left"] and rh["right"]) or (rx["right"] and rh["left"]):
        why = "x(t) and h(t) overlap over an endless stretch of the past, so y(t) can't be added up on any window."
    m = next((s for s in _LTI_STEPS if (hi - lo) * s <= 6000), _LTI_STEPS[-1])
    # x is needed for τ from lo − (end of h) to hi − (start of h), and h likewise.
    x0 = lo - rh["hi"] if rx["left"] else min(xa, rx["lo"])
    x1 = max(hi, rx["hi"] if rh["left"] else hi - ha)
    h0 = lo - rx["hi"] if rh["left"] else min(ha, rh["lo"])
    h1 = max(hi, rh["hi"] if rx["left"] else hi - xa)
    kx0, kx1 = math.floor(x0 * m), math.ceil(x1 * m)
    kh0, kh1 = math.floor(h0 * m), math.ceil(h1 * m)
    xk = x(np.arange(kx0, kx1 + 1) / m)
    hk = hfn(np.arange(kh0, kh1 + 1) / m)
    q0, q1 = math.floor(lo * m), math.ceil(hi * m)
    return {"m": m, "kx0": kx0, "kx1": kx1, "kh0": kh0, "kh1": kh1, "xk": xk, "hk": hk, "q0": q0, "q1": q1, "span": xb - xa,
            "direct": direct, "sys": sys, "zeros": zeros, "poles": poles, "h_endless": h_endless, "why": why,
            "x_ft": signal_ft(p["x"], "x(t)"), "h_ft": signal_ft(p["h"], "h(t)") if sys is None else None}


def signal_ft(expr: str, name: str) -> Callable[[float], complex]:
    """X(jω) of a typed signal: closed form when the formula allows it, else a sum over the whole of a
    signal that ends. Raises ``exact.Endless`` with the reason when there is no finite answer."""
    ps = exact.pieces(expr)
    if ps is not None:
        return lambda w: exact.transform(ps, w, name)
    r = reach(expr)
    if r["left"] or r["right"]:

        def refuse(w: float) -> complex:
            raise exact.Endless(exact.why_cut(name))

        return refuse
    m = next((s for s in _LTI_STEPS if (r["hi"] - r["lo"]) * s <= 6000), _LTI_STEPS[-1])
    t = np.arange(math.floor(r["lo"] * m), math.ceil(r["hi"] * m) + 1) / m
    v = _vectorize(expr)(t)
    return lambda w: complex(np.sum(v * np.exp(-1j * w * t)) / m)


def lti_y(md: dict[str, Any], qs: np.ndarray) -> np.ndarray:
    """y at nodes q (t = q/m)."""
    full = np.convolve(md["xk"], md["hk"]) / md["m"]
    idx = np.asarray(qs) - md["kx0"] - md["kh0"]
    y = np.where((idx >= 0) & (idx < full.size), full[np.clip(idx, 0, full.size - 1)], 0.0)
    if md["direct"]:
        ix = np.asarray(qs) - md["kx0"]
        y = y + md["direct"] * np.where((ix >= 0) & (ix < md["xk"].size), md["xk"][np.clip(ix, 0, md["xk"].size - 1)], 0.0)
    return y


def _finite(fn: Callable[[], complex]) -> complex:
    try:
        return fn()
    except exact.Endless:
        return complex(math.nan, math.nan)


def lti_h(md: dict[str, Any], w: float) -> complex:
    """H(jω): the typed H(s) on the jω axis, or the transform of a typed h(t)."""
    if md["sys"] is None:
        return md["h_ft"](w)
    H = zd.freq_s(md["sys"]["num"], md["sys"]["den"], w)
    if not math.isfinite(abs(H)) or any(abs(1j * w - q) < 1e-9 for q in md["poles"]):
        raise exact.Endless("H(s) has a pole at exactly this frequency, so |H| is infinite here.")
    return H


def lti_spectra(md: dict[str, Any], w: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """X(jω) and H(jω); NaN where there is no finite value."""
    ws = [float(v) for v in np.atleast_1d(np.asarray(w, dtype=float))]
    return np.array([_finite(lambda v=v: md["x_ft"](v)) for v in ws]), np.array([_finite(lambda v=v: lti_h(md, v)) for v in ws])


def lti_dt_model(p: dict[str, Any]) -> dict[str, Any]:
    sys = zd.z_system_from_text("diff", p["diff_eq"])
    n1 = int(p["n1"])
    ns = np.arange(LTI_N0, n1 + 1)
    xfn = _vectorize(p["xn"], "n")
    xv = xfn(ns)
    poles = zd.roots(sys["den"])
    past = bool(np.any(xfn(np.arange(LTI_N0 - 100, LTI_N0)) != 0))
    return {**sys, "ns": ns, "past": past, "xfn": lambda n: float(xfn(n)), "pieces": exact.pieces(p["xn"], "n"), "n1": n1, "x": xv, "y": np.array(zd.lfilter(sys["b"], sys["a"], xv.tolist())),
            "h": np.array(zd.lfilter(sys["b"], sys["a"], [1.0 if n == 0 else 0.0 for n in ns])), "poles": poles,
            "rmax": zd.radius(poles)}


def lti_dt_x(md: dict[str, Any], omega: float) -> complex:
    """X(e^jΩ) of the whole input, not only of the samples drawn."""
    if md["past"]:
        raise exact.Endless(DT_PAST)
    return exact.dtft(md["pieces"], md["xfn"], LTI_N0, md["n1"], omega)


def lti_dt_h(md: dict[str, Any], omega: float) -> complex:
    z = complex(math.cos(omega), math.sin(omega))
    if any(abs(z - q) < 1e-9 for q in md["poles"]):
        raise exact.Endless("H(z) has a pole at exactly this frequency, so |H| is infinite here.")
    return zd.freq_z(md["b"], md["a"], omega)


def dtft_at(ns: np.ndarray, xs: np.ndarray, omega: float) -> complex:
    return complex(np.sum(xs * np.exp(-1j * omega * ns)))


def _stab_z(rmax: float) -> str:
    return "stable" if rmax < 1 - 1e-9 else "marginal" if rmax <= 1 + 1e-9 else "unstable"


UNSTABLE_Y = "The system is unstable, so y(t) grows without limit and has no Fourier transform."
DT_PAST = "x[n] was already on before n = −5, where the studio starts it, so its past is missing here. Multiply it by u(n) to start it at 0."


def _spectrum_rows(names: tuple[str, str, str], X: Any, H: Any, unstable: bool, checks: tuple[dict, dict, dict]) -> list[dict[str, Any]]:
    """|X|, |H| and |Y| = |X|·|H|: each a finite value with its check, or a dash with the reason."""
    vals: list[float | None] = []
    whys: list[str] = []
    for fn in (X, H):
        try:
            vals.append(abs(fn()))
            whys.append("")
        except exact.Endless as exc:
            vals.append(None)
            whys.append(str(exc))
    vals.append(vals[0] * vals[1] if vals[0] is not None and vals[1] is not None and not unstable else None)
    whys.append(UNSTABLE_Y if unstable else whys[0] or whys[1])
    return [
        _r(rid, label, v, **check) if v is not None else _r(rid, label, math.nan, text="—", reason=why)
        for rid, label, v, why, check in zip(("xw", "hw", "yw"), names, vals, whys, checks)
    ]


def _lti(p: dict[str, Any]) -> list[dict[str, Any]]:
    if p["system"] == "diff":
        md = lti_dt_model(p)
        n = min(int(p["n"]), int(p["n1"]))
        om = float(p["omega"])
        zp = {"b": md["b"], "a": md["a"]}
        xp = {"expr": p["xn"], "omega": om, "n_start": LTI_N0}
        stab = _stab_z(md["rmax"])
        label = f"y[{n}]"
        if md["past"]:
            y_row = _r("y", label, math.nan, text="—", reason=DT_PAST)
        else:
            y_row = _r("y", label, float(md["y"][n - LTI_N0]), solver="z_system_response", key="y_n", rel_tol=1e-6,
                       params={**zp, "x": md["x"].tolist(), "n_start": LTI_N0, "n_eval": n})
        return [
            y_row,
            *_spectrum_rows(
                (f"|X(e^jΩ)| at Ω = {_fmt(om)}", "|H(e^jΩ)|", "|Y| = |X|·|H|"),
                lambda: lti_dt_x(md, om), lambda: lti_dt_h(md, om), stab == "unstable",
                ({"solver": "dtft_at", "key": "X_mag", "params": xp, "rel_tol": 1e-5},
                 {"solver": "z_system_response", "key": "H_mag", "params": {**zp, "omega": om}, "rel_tol": 1e-6},
                 {"solver": "dtft_at", "key": "Y_mag", "params": {**xp, **zp}, "rel_tol": 1e-5}),
            ),
            _r("dc", "H(1), DC gain", zd.dc_gain_z(md["b"], md["a"]), reason="Σb / Σa: the gain for a constant input."),
            _r("stability", "Stability", stab, text=stab, reason="Every pole of H(z) inside |z| = 1: stable."),
        ]
    md = lti_ct_model(p)
    m = md["m"]
    qt = min(md["q1"], max(md["q0"], math.floor(float(p["t"]) * m + 0.5)))
    t_used, w = qt / m, float(p["w"])
    xp = {"x_expr": p["x"]}
    if md["sys"] is None:
        hp: dict[str, Any] = {"h_expr": p["h"]}
        dc_c = _finite(lambda: md["h_ft"](0.0))
        dc, dc_reason = float(dc_c.real), "∫h dt over all time: H(jω) at ω = 0."
        if math.isnan(dc):
            dc_reason = "h(t) never dies out, so ∫h dt has no finite value."
        stab = "unknown" if md["h_endless"] else "stable"
        stab_reason = ("h(t) has not died out within 20 s, so ∫|h| dt can't be judged here." if md["h_endless"]
                       else "h(t) dies out, so ∫|h| dt is finite: BIBO stable.")
    else:
        hp = {"num": md["sys"]["num"], "den": md["sys"]["den"]}
        dc0 = zd.freq_s(md["sys"]["num"], md["sys"]["den"], 0.0)
        dc = float(dc0.real) if math.isfinite(dc0.real) else math.inf
        dc_reason = "H(s) at s = 0: the gain for a constant input."
        stab = stability(md["poles"])
        stab_reason = "Every pole of H(s) in the open left half-plane: stable."
    if md["why"]:
        y_row = _r("y", f"y({_fmt(t_used)})", math.nan, text="—", reason=md["why"])
    else:
        y_row = _r("y", f"y({_fmt(t_used)})", float(lti_y(md, np.array([qt]))[0]), solver="lti_response_at", key="y_t", rel_tol=5e-3,
                   params={**xp, **hp, "part": "y", "t_eval": t_used})
    solver = {"solver": "lti_response_at", "rel_tol": 5e-3}
    return [
        y_row,
        *_spectrum_rows(
            (f"|X(jω)| at ω = {_fmt(w)}", "|H(jω)|", "|Y| = |X|·|H|"),
            lambda: md["x_ft"](w), lambda: lti_h(md, w), stab == "unstable",
            ({**solver, "key": "X_mag", "params": {**xp, "part": "X", "w": w}},
             {**solver, "key": "H_mag", "params": {**hp, "part": "H", "w": w}},
             {**solver, "key": "Y_mag", "params": {**xp, **hp, "part": "Y", "w": w}, "rel_tol": 1e-2}),
        ),
        _r("dc", "H(0), DC gain", dc, reason=dc_reason),
        _r("stability", "Stability", stab, text=stab, reason=stab_reason),
    ]


_VIEWS: dict[str, Callable[[dict[str, Any]], list[dict[str, Any]]]] = {
    "convolution": _convolution,
    "series": _series,
    "transform": _transform,
    "laplace": _laplace,
    "sampling": _sampling,
    "filters": _filters,
    "discrete": _discrete,
    "lti": _lti,
}
assert set(_VIEWS) == set(VIEWS), "every Signals view needs a headless compute"


def raw_readouts(view: str, params: dict[str, Any]) -> list[dict[str, Any]]:
    """Readouts before solver checks, with solver/params attached where the browser has them."""
    if view not in _VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    merged = {**DEFAULTS[view], **(params or {})}
    try:
        return _VIEWS[view](merged)
    except (ValueError, ZeroDivisionError, FloatingPointError) as exc:
        if isinstance(exc, SignalsStudioError):
            raise
        raise SignalsStudioError(f"{view}: {exc}") from None


def readouts(view: str, params: dict[str, Any]) -> list[dict[str, Any]]:
    """Readouts as agents get them: each with ``status`` verified or unchecked and a reason."""
    out: list[dict[str, Any]] = []
    for r in raw_readouts(view, params):
        value = jsonable(r["value"])
        item: dict[str, Any] = {"id": r["id"], "label": r["label"], "value": value}
        for k in ("unit", "text"):
            if r.get(k) is not None:
                item[k] = r[k]
        if r.get("solver"):
            c = check_signal({**r, "value": value})
            item["solver"] = r["solver"]
            item["status"] = c["status"]
            item["reason"] = f"Matches {c['solver']}" if c["status"] == "verified" else c.get("reason")
        else:
            item["status"] = "unchecked"
            item["reason"] = r.get("reason")
        if value is None and item["status"] == "unchecked" and not r.get("text"):
            item["reason"] = (item.get("reason") or "") + " Not defined for these inputs."
        out.append(item)
    return out
