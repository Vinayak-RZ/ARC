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
from typing import Any

import numpy as np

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


def expr_extent(expr: str, vars: dict[str, float] | None = None) -> tuple[tuple[float, float], bool]:
    """Where a typed signal is worth drawing, stretched to hold its impulses (exprExtent in expr.js)."""
    g = _vectorize(expr, vars=vars or {}, impulses=True)
    us = -50 + np.arange(10001) / 100
    vals = np.abs(g(us))
    peak = float(vals.max()) if vals.size else 0.0
    at = [t for t, _ in g.impulses]  # type: ignore[attr-defined]
    if not peak > 0 and not at:
        return (-1.0, 1.0), False
    lo, hi = math.inf, -math.inf
    if peak > 0:
        big = np.nonzero(vals > 1e-3 * peak)[0]
        lo, hi = -50 + big[0] / 100, -50 + big[-1] / 100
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


def _convolution(p: dict[str, Any]) -> list[dict[str, Any]]:
    if p.get("mode") == "dt":
        x = [float(v) for v in p["x_values"]]
        h = [float(v) for v in p["h_values"]]
        x0, h0 = int(p["x_start"]), int(p["h_start"])
        y = np.convolve(x, h).tolist() if x and h else []
        start = x0 + h0
        end = start + max(0, len(y) - 1)
        lo = min(x0, h0, start) - 2
        hi = max(x0 + len(x), h0 + len(h), end) + 2
        n = min(hi, max(lo, int(p["n"])))
        yn = y[n - start] if 0 <= n - start < len(y) else 0.0
        return [
            _r("yn", f"y[{n}]", yn, reason="Shown for the cursor; the full sequence is checked."),
            _r("yseq", f"y[{start}…{end}]", y, text=", ".join(_fmt(v) for v in y), solver="dt_convolution", key="y",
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
    return [
        _r("h", f"h({_fmt(t_cur)})", h_now, **h_extra),
        _r("dc", "H(0)", dc, reason="H(s) evaluated at s = 0."),
        _r("fv", "Step final value", final,
           reason="Final value theorem: lim s→0 of s·H(s)/s." if stab == "stable" else "No final value: the system is not stable."),
        _r("os", "Step overshoot", overshoot, unit="%", reason="Read from the step response."),
        _r("roc", "ROC", 0, text=roc, reason="Bounded by the outermost pole on the chosen side."),
        _r("stability", "Stability", stab, text=stab, reason="Poles in the open left half-plane: stable; any in the right: unstable."),
    ]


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


def _sampling(p: dict[str, Any]) -> list[dict[str, Any]]:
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


def _filters(p: dict[str, Any]) -> list[dict[str, Any]]:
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
    ]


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


_VIEWS: dict[str, Callable[[dict[str, Any]], list[dict[str, Any]]]] = {
    "convolution": _convolution,
    "series": _series,
    "transform": _transform,
    "laplace": _laplace,
    "sampling": _sampling,
    "filters": _filters,
    "discrete": _discrete,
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
