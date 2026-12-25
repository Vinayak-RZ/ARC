"""Signals SolverSpec table."""

from __future__ import annotations

import cmath
import itertools
import math
import warnings

import numpy as np
import scipy  # signal and integrate load on first use: they take two seconds, and every command imports this file

from electrical_engineer.engines.solvers.spec import Param, SolverSpec

_PI = math.pi
_TWO_PI = 2.0 * _PI


def _harmonic_cn(an: float, bn: float) -> float:
    return math.hypot(an, bn)


def fourier_series_std(
    waveform: str,
    amplitude: float,
    f0_hz: float,
    n_harmonics: float = 9,
) -> dict:
    """Trigonometric series a0 + Σ an·cos(nω0t) + bn·sin(nω0t), n = 1..n_harmonics.

    Rectified sines are A·max(sin ω0t, 0) and A·|sin ω0t|, with ω0 the source
    frequency, so the full-wave form has no n = 1 term and only even harmonics.
    """
    n_max = int(n_harmonics)
    a0 = 0.0
    if waveform == "half_rect_sine":
        a0 = amplitude / _PI
    elif waveform == "full_rect_sine":
        a0 = 2.0 * amplitude / _PI
    harmonics: list[dict[str, float]] = []
    for n in range(1, n_max + 1):
        an, bn = 0.0, 0.0
        if waveform == "square":
            if n % 2 == 1:
                bn = 4.0 * amplitude / (n * _PI)
        elif waveform == "triangle":
            if n % 2 == 1:
                bn = (8.0 * amplitude / (n * n * _PI * _PI)) * ((-1) ** ((n - 1) // 2))
        elif waveform == "sawtooth":
            bn = -2.0 * amplitude / (n * _PI) * (-1) ** n
        elif waveform == "half_rect_sine":
            if n == 1:
                bn = amplitude / 2.0
            elif n % 2 == 0:
                an = -2.0 * amplitude / (_PI * (n * n - 1))
        elif waveform == "full_rect_sine":
            if n % 2 == 0:
                an = -4.0 * amplitude / (_PI * (n * n - 1))
        else:
            raise ValueError(
                f"waveform must be square, triangle, sawtooth, half_rect_sine, or full_rect_sine, got {waveform!r}"
            )
        harmonics.append({"n": float(n), "an": an, "bn": bn, "cn": _harmonic_cn(an, bn)})
    c1 = harmonics[0]["cn"]
    fund = harmonics[0]["cn"]
    if fund > 0:
        thd_pct = 100.0 * math.sqrt(sum(h["cn"] ** 2 for h in harmonics[1:])) / fund
    else:
        thd_pct = 0.0
    return {
        "a0": a0,
        "c1": c1,
        "harmonics": harmonics,
        "thd_pct": thd_pct,
        "f0_hz": f0_hz,
        "waveform": waveform,
    }


def dt_convolution(
    x: list,
    h: list,
    x_start: float = 0.0,
    h_start: float = 0.0,
) -> dict:
    xv = np.asarray(x, dtype=float)
    hv = np.asarray(h, dtype=float)
    y = np.convolve(xv, hv)
    y_sum = float(np.sum(y))
    y_start = x_start + h_start
    return {
        "y_sum": y_sum,
        "y": [float(v) for v in y],
        "y_start": y_start,
        "x_sum": float(np.sum(xv)),
        "h_sum": float(np.sum(hv)),
    }


def dft_spectrum(samples: list, fs_hz: float) -> dict:
    if len(samples) > 4096:
        raise ValueError("samples length must be at most 4096")
    if len(samples) < 2:
        raise ValueError("need at least 2 samples")
    x = np.asarray(samples, dtype=float)
    mag = np.abs(np.fft.rfft(x))
    freqs = np.fft.rfftfreq(len(x), d=1.0 / fs_hz)
    if len(mag) > 1:
        idx = int(np.argmax(mag[1:]) + 1)
    else:
        idx = 0
    dominant_hz = float(freqs[idx])
    return {
        "dominant_hz": dominant_hz,
        "magnitude": [float(v) for v in mag],
        "freqs_hz": [float(v) for v in freqs],
        "dominant_index": idx,
    }


def sampling_alias(f_signal_hz: float, fs_hz: float) -> dict:
    alias_hz = abs(f_signal_hz - fs_hz * round(f_signal_hz / fs_hz))
    nyquist_ok = fs_hz >= 2.0 * abs(f_signal_hz)
    return {
        "alias_hz": alias_hz,
        "nyquist_ok": nyquist_ok,
        "f_signal_hz": f_signal_hz,
        "fs_hz": fs_hz,
    }


def _residue_powers(num: list[float], den: list[float]) -> tuple[np.ndarray, np.ndarray, list[int], np.ndarray]:
    """scipy residues with the power of each term: a repeated pole is listed once per power, in
    increasing order, so r_i/(s − p_i)^k_i ↔ r_i·t^(k_i−1)/(k_i−1)!·e^(p_i t)."""
    r, p, k = scipy.signal.residue(num, den)
    powers: list[int] = []
    for i in range(len(p)):
        powers.append(powers[-1] + 1 if i and p[i] == p[i - 1] else 1)
    return r, p, powers, np.atleast_1d(k) if k is not None else np.array([])


def _inverse_laplace_at_t(num: list[float], den: list[float], t_eval: float) -> float:
    r, p, powers, k = _residue_powers(num, den)
    f_t = float(np.sum(np.real(k))) if k.size else 0.0
    for ri, pi, m in zip(r, p, powers):
        f_t += float(np.real(ri * t_eval ** (m - 1) / math.factorial(m - 1) * np.exp(pi * t_eval)))
    return f_t


def laplace_inverse_pf(num: list, den: list, t_eval: float = 1.0) -> dict:
    num_f = np.trim_zeros([float(x) for x in num], "f")
    den_f = np.trim_zeros([float(x) for x in den], "f")
    if len(num_f) > len(den_f):
        raise ValueError("improper F(s), degree of num above den: not supported (CD-LAPLACE-IMPROPER)")
    r, p, k = scipy.signal.residue(num_f, den_f)
    # Equal degrees add direct_terms[0]*delta(t), which is 0 for t > 0: invert the strictly proper rest.
    f_t = _inverse_laplace_at_t(list(np.polydiv(num_f, den_f)[1]), den_f, t_eval)
    return {
        "f_t": f_t,
        "residues": [complex(x) for x in r],
        "poles": [complex(x) for x in p],
        "direct_terms": [] if k is None else list(np.atleast_1d(k)),
        "t_eval_s": t_eval,
    }


def rational_tf(num: list, den: list, w: float = 1.0) -> dict:
    """A rational H(s) checked with scipy: DC gain, Bode magnitude and phase at ω, stability, the
    step's final value and the partial-fraction residue magnitudes (largest first)."""
    n = np.trim_zeros(np.asarray(num, dtype=float), "f")
    d = np.trim_zeros(np.asarray(den, dtype=float), "f")
    if not n.size or d.size < 2:
        raise ValueError("H(s) needs a non-zero numerator and at least one pole")
    poles = np.roots(d)
    d0 = float(np.polyval(d, 0.0))
    dc = float(np.polyval(n, 0.0)) / d0 if d0 != 0 else math.inf
    _, H = scipy.signal.freqs(n, d, worN=[float(w)])
    mag = abs(H[0])
    stable = bool(np.all(poles.real < -1e-9))
    r, _, _ = scipy.signal.residue(n, d)
    return {
        "dc_gain": dc,
        "mag_db": 20 * math.log10(mag) if mag > 0 else -math.inf,
        "phase_deg": math.degrees(math.atan2(H[0].imag, H[0].real)),
        "stable": stable,
        "final_value": dc if stable else math.nan,
        "residue_mags": sorted((float(abs(x)) for x in r), reverse=True),
        "w_rad_s": float(w),
    }


def _typed(expr: str):
    from electrical_engineer.signals_studio.expr import ExprError, compile_expr

    try:
        g = compile_expr(expr, "t")
    except ExprError as exc:
        raise ValueError(str(exc)) from None

    def x(t: float) -> float:
        try:
            v = float(g(t))
        except (OverflowError, ZeroDivisionError, ValueError):
            return 0.0
        return v if math.isfinite(v) else 0.0

    return x


def laplace_transform_at(expr: str, s0: float, t_max: float = 80.0) -> dict:
    """X(s₀) = ∫₀^∞ x(t)·e^(−s₀t) dt for a typed x(t) at a real s₀ inside the ROC, by adaptive
    quadrature over [0, t_max] in unit pieces (the tail is below e^(−t_max) for s₀ one past the
    abscissa)."""
    x = _typed(expr)
    edges = np.linspace(0.0, float(t_max), int(max(8, t_max)) + 1)
    total = 0.0
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", scipy.integrate.IntegrationWarning)
        for a, b in itertools.pairwise(edges):
            total += scipy.integrate.quad(lambda t: x(t) * math.exp(-s0 * t), a, b, limit=200)[0]
    return {"X": total, "s0": float(s0)}


def laplace_response_at(num: list, den: list, expr: str, t_eval: float) -> dict:
    """y(t) = ∫₀^t h(τ)·x(t − τ) dτ (+ D·x(t) when H is biproper), h from scipy's residues, by
    adaptive quadrature: the response of H(s) to a typed input that has no library transform."""
    r, p, powers, k = _residue_powers([float(v) for v in num], [float(v) for v in den])
    x = _typed(expr)

    def h(tau: float) -> float:
        return float(sum(np.real(ri * tau ** (m - 1) / math.factorial(m - 1) * np.exp(pi * tau)) for ri, pi, m in zip(r, p, powers)))

    t = float(t_eval)
    y = 0.0
    if t > 0:
        edges = np.linspace(0.0, t, 33)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", scipy.integrate.IntegrationWarning)
            for a, b in itertools.pairwise(edges):
                y += scipy.integrate.quad(lambda tau: h(tau) * x(t - tau), a, b, limit=200)[0]
    if k.size:
        y += float(np.real(k[0])) * x(t)
    return {"y_t": y, "t_eval_s": t}


def sampling_alias_tones(f_hz: list, fs_hz: float) -> dict:
    """Apparent frequency of each tone sampled at fₛ, and whether fₛ > 2·(highest tone)."""
    fs = float(fs_hz)
    fl = [abs(float(f)) for f in f_hz]
    aliases = [abs(f - fs * round(f / fs)) for f in fl]
    return {"aliases": aliases, "nyquist_ok": fs >= 2.0 * max(fl), "f_max_hz": max(fl)}


# --- Continuous-time checks by adaptive quadrature ---------------------------------------------
# The Signals Studio computes these on fixed grids (trapezoid sums, sampled transforms). These
# solvers integrate the same definitions with scipy's adaptive quad instead, so agreement is a
# check on the studio's numbers, not a copy of them. Only shapes with a finite, exactly known
# support are covered; the studio truncates sinc, step and ramp, so those stay unchecked.

_FINITE_SHAPES = ("rect", "tri", "gaussian", "exp")
_QUAD = {"limit": 400, "epsabs": 1e-12, "epsrel": 1e-10}


def _shape_value(shape: str, u: float) -> float:
    if shape == "rect":
        return 1.0 if abs(u) < 0.5 else 0.5 if abs(u) == 0.5 else 0.0
    if shape == "tri":
        return max(0.0, 1.0 - abs(u))
    if shape == "gaussian":
        return math.exp(-_PI * u * u)
    if shape == "exp":
        return math.exp(-u) if u > 0 else 0.5 if u == 0 else 0.0
    raise ValueError(f"no quadrature check for shape {shape!r}; covered: {', '.join(_FINITE_SHAPES)}")


def _unit_support(shape: str) -> tuple[float, float, tuple[float, ...]]:
    """Where the unit shape is non-negligible (to 1e-16), and its kinks."""
    return {
        "rect": (-0.5, 0.5, ()),
        "tri": (-1.0, 1.0, (0.0,)),
        "gaussian": (-3.5, 3.5, (0.0,)),
        "exp": (0.0, 37.0, ()),
    }[shape]


class _Sig:
    """x(t) = A·g(σ(t − t0)/w), the studio's signal model, evaluated pointwise."""

    def __init__(self, spec: dict) -> None:
        self.shape = str(spec.get("shape"))
        if self.shape not in _FINITE_SHAPES:
            raise ValueError(f"no quadrature check for shape {self.shape!r}; covered: {', '.join(_FINITE_SHAPES)}")
        self.amp = float(spec.get("amp", 1.0))
        self.width = float(spec.get("width", 1.0))
        self.shift = float(spec.get("shift", 0.0))
        self.sigma = -1.0 if spec.get("reverse") else 1.0
        if not self.width > 0:
            raise ValueError("width must be positive")
        u0, u1, kinks = _unit_support(self.shape)
        ends = sorted(self.shift + self.sigma * u * self.width for u in (u0, u1))
        self.lo, self.hi = ends
        self.kinks = tuple(self.shift + self.sigma * u * self.width for u in (u0, u1, *kinks))

    def __call__(self, t: float) -> float:
        return self.amp * _shape_value(self.shape, self.sigma * (t - self.shift) / self.width)


def _quad(fn, a: float, b: float, points: tuple[float, ...] = ()) -> float:
    if not b > a:
        return 0.0
    inner = sorted({p for p in points if a < p < b})
    return float(scipy.integrate.quad(fn, a, b, points=inner or None, **_QUAD)[0])


def ct_convolution_at(x: dict, h: dict, t_eval: float) -> dict:
    """y(t) = ∫ x(τ) h(t − τ) dτ at one t, by adaptive quadrature over the overlap."""
    xs, hs = _Sig(x), _Sig(h)
    a, b = max(xs.lo, t_eval - hs.hi), min(xs.hi, t_eval - hs.lo)
    points = (*xs.kinks, *(t_eval - k for k in hs.kinks))
    y = _quad(lambda tau: xs(tau) * hs(t_eval - tau), a, b, points)
    return {"y_t": y, "t_eval_s": float(t_eval), "overlap_s": [a, b] if b > a else []}


def ct_transform_at(signal: dict, f_hz: float = 0.0, modulate: float = 0.0, fc_hz: float = 0.0) -> dict:
    """X(f) = ∫ x(t)·m(t)·e^(−j2πft) dt and the energy ∫ |x·m|² dt, m(t) = cos(2πf_c t) when modulated."""
    xs = _Sig(signal)

    def m(t: float) -> float:
        return math.cos(_TWO_PI * fc_hz * t) if modulate else 1.0

    re = _quad(lambda t: xs(t) * m(t) * math.cos(_TWO_PI * f_hz * t), xs.lo, xs.hi, xs.kinks)
    im = -_quad(lambda t: xs(t) * m(t) * math.sin(_TWO_PI * f_hz * t), xs.lo, xs.hi, xs.kinks)
    energy = _quad(lambda t: (xs(t) * m(t)) ** 2, xs.lo, xs.hi, xs.kinks)
    return {"X_re": re, "X_im": im, "X_mag": math.hypot(re, im), "energy": energy, "f_hz": float(f_hz)}


def _ideal_h(kind: str, W: float, f0: float, td: float):
    def sinc(x: float) -> float:
        return 1.0 if x == 0 else math.sin(_PI * x) / (_PI * x)

    if kind == "lowpass":
        return lambda t: 2 * W * sinc(2 * W * (t - td))
    if kind == "highpass":
        return lambda t: -2 * W * sinc(2 * W * (t - td))
    if kind == "bandpass":
        return lambda t: 4 * W * sinc(2 * W * (t - td)) * math.cos(_TWO_PI * f0 * (t - td))
    raise ValueError(f"filter type must be lowpass, highpass or bandpass, got {kind!r}")


def windowed_filter_response(
    kind: str, W: float, f0: float, delay: float, length: float, taper: str, n_points: float = 801
) -> dict:
    """The studio's practical filter: ideal h(t) cut to |t − t_d| ≤ L/2 (rect or Hamming window).

    H(f) at n_points from 0 to 2.5 × the band edge, each by adaptive quadrature with the Fourier
    kernel as a weight (QAWO). Reports the passband ripple and stopband peak the studio shows.
    """
    if taper not in ("rect", "hamming"):
        raise ValueError("taper must be rect or hamming")
    if not length > 0 or not W > 0:
        raise ValueError("W and length must be positive")
    h = _ideal_h(kind, W, f0, delay)
    a, b = delay - length / 2, delay + length / 2

    def hw(t: float) -> float:
        u = (t - delay) / length
        w = 0.54 + 0.46 * math.cos(_TWO_PI * u) if taper == "hamming" else 1.0
        return h(t) * w

    band = f0 + W if kind == "bandpass" else W
    fs = np.linspace(0.0, 2.5 * band, int(n_points))
    gain = np.empty_like(fs)
    opts = {"limit": 200, "epsabs": 1e-9, "epsrel": 1e-8}
    for i, f in enumerate(fs):
        w = _TWO_PI * f
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", scipy.integrate.IntegrationWarning)  # roundoff near 1e-9 is fine here
            if w == 0:
                re, im = scipy.integrate.quad(hw, a, b, **opts)[0], 0.0
            else:
                re = scipy.integrate.quad(hw, a, b, weight="cos", wvar=w, **opts)[0]
                im = -scipy.integrate.quad(hw, a, b, weight="sin", wvar=w, **opts)[0]
        if kind == "highpass":  # δ(t − t_d) minus the low-pass part
            re += math.cos(w * delay)
            im -= math.sin(w * delay)
        gain[i] = math.hypot(re, im)
    edge = 2 / length
    if kind == "lowpass":
        in_pass, in_stop = fs < W - edge, fs > W + edge
    elif kind == "highpass":
        in_pass, in_stop = fs > W + edge, fs < W - edge
    else:
        in_pass, in_stop = np.abs(fs - f0) < W - edge, np.abs(fs - f0) > W + edge
    ripple = float(np.max(np.where(in_pass, np.abs(gain - 1), 0.0), initial=0.0))
    stop = float(np.max(np.where(in_stop, gain, 0.0), initial=0.0))
    return {"ripple": ripple, "stop_peak": stop, "causal": bool(delay - length / 2 >= -1e-9)}


def fourier_series_numeric(
    waveform: str, amplitude: float, period_s: float, duty: float = 0.5, expr: str = "", n_harmonics: float = 1, vars: dict | None = None
) -> dict:
    """a₀ and |c₁| of one period by adaptive quadrature: a typed wave x(t) = A·g(t) on [0, T),
    or a pulse train (closed form: a₀ = A·d, |c₁| = (2A/π)·|sin(πd)|). ``vars`` holds the typed
    wave's named parameters; impulses w·δ(t − t0) in the period add their exact sifted terms."""
    T, A = float(period_s), float(amplitude)
    if not T > 0:
        raise ValueError("period_s must be positive")
    if waveform == "pulse_train":
        return {"a0": A * duty, "c1": abs(2 * A / _PI * math.sin(_PI * duty))}
    if waveform != "custom":
        raise ValueError("waveform must be custom or pulse_train")
    from electrical_engineer.signals_studio.expr import ExprError, compile_expr

    try:
        g = compile_expr(expr, "t", dict(vars or {}), impulses=True)
    except ExprError as exc:
        raise ValueError(str(exc)) from None
    imps = [(t0, A * w) for t0, w in g.impulses if 0 <= t0 < T]  # type: ignore[attr-defined]

    def x(t: float) -> float:
        try:
            v = float(g(t))
        except (OverflowError, ZeroDivisionError, ValueError):
            return 0.0
        return A * v if math.isfinite(v) else 0.0

    w0 = _TWO_PI / T
    a0 = _quad(x, 0.0, T) / T + sum(w for _, w in imps) / T
    a1 = 2 / T * (float(scipy.integrate.quad(x, 0.0, T, weight="cos", wvar=w0, limit=400)[0]) + sum(w * math.cos(w0 * t0) for t0, w in imps))
    b1 = 2 / T * (float(scipy.integrate.quad(x, 0.0, T, weight="sin", wvar=w0, limit=400)[0]) + sum(w * math.sin(w0 * t0) for t0, w in imps))
    return {"a0": a0, "c1": math.hypot(a1, b1), "a1": a1, "b1": b1}


# --- Z-transform, DFT and LTI checks (Discrete and LTI views) ----------------------------------
# The studio finds poles with its own Aberth iteration, runs its own recursion for h[n] and sums
# H(e^jΩ) and X[k] directly. These use numpy/scipy's routines instead.


def z_system_response(
    b: list, a: list, x: list | None = None, n_start: float = 0.0, n_eval: float = 0.0, omega: float = 0.0
) -> dict:
    """H(z) = Σ b_k z^-k / Σ a_k z^-k: h[n], step and y[n] by scipy.signal.lfilter, poles by np.roots,
    H(e^jΩ) by scipy.signal.freqz. ``x`` (optional) are input samples starting at n = n_start."""
    bv, av = np.asarray(b, dtype=float), np.asarray(a, dtype=float)
    if not av.size or av[0] == 0:
        raise ValueError("a[0] must be non-zero")
    n = int(n_eval)
    length = max(n + 1, 1)
    imp = np.zeros(length)
    imp[0] = 1.0
    h = scipy.signal.lfilter(bv, av, imp)
    step = scipy.signal.lfilter(bv, av, np.ones(length))
    poles = np.roots(av) if av.size > 1 else np.array([])
    rmax = float(np.max(np.abs(poles))) if poles.size else 0.0
    _, H = scipy.signal.freqz(bv, av, worN=[float(omega)])
    out = {
        "h_n": float(h[n]) if n >= 0 else 0.0,
        "step_n": float(step[n]) if n >= 0 else 0.0,
        "H_mag": float(abs(H[0])),
        "H_re": float(H[0].real),
        "H_im": float(H[0].imag),
        "pole_radius": rmax,
        "stable": bool(rmax < 1 - 1e-9),
    }
    if x:
        xv = np.asarray(x, dtype=float)
        y = scipy.signal.lfilter(bv, av, xv)
        i = n - int(n_start)
        out["y_n"] = float(y[i]) if 0 <= i < y.size else 0.0
        ns = int(n_start) + np.arange(xv.size)
        X = complex(np.sum(xv * np.exp(-1j * omega * ns)))
        out["X_mag"] = abs(X)
        out["Y_mag"] = abs(X) * out["H_mag"]
    return out


def dft_bin(samples: list, n_fft: float, k: float = 0.0) -> dict:
    """X[k] of ``samples`` zero-padded to n_fft points, by np.fft.fft; Parseval sum (1/N)Σ|X[k]|²."""
    N = int(n_fft)
    x = np.asarray(samples, dtype=float)
    if N < x.size or N > 4096:
        raise ValueError("n_fft must be at least len(samples) and at most 4096")
    X = np.fft.fft(x, n=N)
    return {"mag": float(abs(X[int(k) % N])), "parseval": float(np.sum(np.abs(X) ** 2) / N), "energy": float(np.sum(x**2))}


# --- Signals that may never end ------------------------------------------------------------------
# These solvers find for themselves how far a signal goes; no caller hands them a window. A signal
# that is still on at |t| = 60 is followed further out: its transform there is the limit, as ε → 0,
# of the transform of x(t)·e^(−ε|t|) (Abel summation), found by rational extrapolation from ε > 0.

_FAR = 60


def _panels(fn, a: float, b: float, **kw) -> float:
    """∫_a^b by adaptive quad on unit panels, so no short pulse in a long stretch is missed."""
    edges = np.concatenate([[a], np.arange(math.floor(a) + 1, math.ceil(b)), [b]])
    total = 0.0
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", scipy.integrate.IntegrationWarning)
        for lo, hi in itertools.pairwise(edges):
            total += scipy.integrate.quad(fn, lo, hi, limit=100, **kw)[0]
    return total


def _to_zero(eps: list[float], vals: list[complex]) -> complex:
    """Thiele rational extrapolation of f(ε) to ε = 0 (exact for the rational f of exponentials and powers)."""
    n = len(eps)
    prev, cur = [0j] * n, list(vals)
    out = [cur[0]]
    for k in range(1, n):
        nxt = []
        for i in range(n - k):
            d = cur[i + 1] - cur[i]
            if abs(d) < 1e-14 * max(1e-3, abs(cur[i])):
                break
            nxt.append((eps[i + k] - eps[i]) / d + prev[i + 1])
        if not nxt or len(nxt) < n - k:
            break
        prev, cur = cur, nxt
        out.append(cur[0])
    # f(0) = ρ0 + (0 − ε0)/(ρ1 + (0 − ε1)/(ρ2 − ρ0 + ...))
    acc = 0j
    for k in range(len(out) - 1, 0, -1):
        c = out[k] - (out[k - 2] if k >= 2 else 0)
        den = c + acc
        acc = -eps[k - 1] / den if den != 0 else 0j
    return out[0] + acc


_EPS = [0.05, 0.08, 0.12, 0.17, 0.23, 0.3, 0.38, 0.5]


def _settled(eps: list[float], vals: list[complex]) -> complex:
    """The extrapolated limit, refused unless leaving one point out gives the same."""
    full, less = _to_zero(eps, vals), _to_zero(eps[1:], vals[1:])
    if not np.isfinite(abs(full)) or abs(full - less) > 1e-3 * max(abs(full), 1e-9):
        raise ValueError("the integral over all time does not settle to a value")
    return full


def _tail_ft(x, w: float) -> complex:
    """∫_60^∞ x(t)·e^(−jωt) dt for an x that has no more jumps out there."""
    if not any(x(_FAR + k * 0.37) for k in range(200)):
        return 0j
    nodes, wts = np.polynomial.legendre.leggauss(min(200, 16 + int(abs(w))))
    panels = np.arange(700)
    s = (panels[:, None] + (nodes + 1) / 2).ravel()  # time past 60
    v = np.array([x(_FAR + si) for si in s]) * np.exp(-1j * w * s) * np.tile(wts / 2, panels.size)
    if abs(v[-nodes.size:]).max() > 1e6 * max(1e-9, abs(v[: nodes.size]).max()):
        raise ValueError("the signal grows without limit")
    return complex(np.exp(-1j * w * _FAR)) * _settled(_EPS, [complex(np.sum(v * np.exp(-e * s))) for e in _EPS])


def _fourier(x, w: float) -> complex:
    """X(jω) = ∫ x(t)·e^(−jωt) dt over all time."""
    if w == 0:
        mid = complex(_panels(x, -_FAR, _FAR))
    else:
        mid = complex(_panels(x, -_FAR, _FAR, weight="cos", wvar=w), -_panels(x, -_FAR, _FAR, weight="sin", wvar=w))
    return mid + _tail_ft(x, w) + _tail_ft(lambda t: x(-t), -w)


def _residue_h(num: list, den: list):
    """h(t) of num/den for t ≥ 0 from scipy.signal.residue (repeated poles included), and its δ(t) weight."""
    r, p, k = scipy.signal.residue([float(c) for c in num], [float(c) for c in den])
    powers, prev = [], None
    for pi in p:
        powers.append(powers[-1] + 1 if prev is not None and abs(pi - prev) < 1e-3 * max(1.0, abs(pi)) else 0)
        prev = pi
    terms = [(complex(ri), complex(pi), m, math.factorial(m)) for ri, pi, m in zip(r, p, powers)]

    def h(t: float) -> float:
        return 0.0 if t < 0 else sum((ri * t**m / f * cmath.exp(pi * t)).real for ri, pi, m, f in terms)

    return h, float(np.real(np.sum(k))) if k is not None and len(k) else 0.0


def lti_response_at(
    x_expr: str = "", part: str = "y", t_eval: float = 0.0, w: float = 0.0, h_expr: str = "", num: list | None = None, den: list | None = None
) -> dict:
    """One number of an LTI story, over all time. ``part``: y = ∫ x(τ) h(t − τ) dτ at t_eval; X = |X(jω)|,
    H = |H(jω)|, Y = |X||H| at ω. h is typed, or the inverse Laplace transform of num/den.

    y is adaptive quadrature from 60 s before either signal could matter; it is refused when the
    integrand is still not zero there. The transforms follow a signal that never ends to its limit.
    """
    x = _typed(x_expr) if x_expr else None
    out = {"y_t": math.nan, "X_mag": math.nan, "H_mag": math.nan, "Y_mag": math.nan}
    if part == "y":
        t = float(t_eval)
        direct = 0.0
        if num:
            h, direct = _residue_h(num, den or [1.0])
            hi = t
        else:
            h = _typed(h_expr)
            hi = _FAR + abs(t)
        lo = -_FAR - abs(t)

        def f(tau: float) -> float:
            return x(tau) * h(t - tau)

        ends = [lo, *([] if num else [hi])]
        scale = max(1e-300, max(abs(f(lo + (hi - lo) * i / 997)) for i in range(998)))
        if any(abs(f(e + s * k * 0.37)) > 1e-9 * scale for e, s in zip(ends, (-1, 1)) for k in range(20)):
            raise ValueError("x(t) and h(t) overlap without end, so y(t) can't be added up")
        out["y_t"] = _panels(f, lo, hi) + direct * x(t)
        return out
    if part in ("X", "Y"):
        out["X_mag"] = abs(_fourier(x, float(w)))
    if part in ("H", "Y"):
        if num:
            _, Hw = scipy.signal.freqs([float(c) for c in num], [float(c) for c in den or [1.0]], worN=[float(w)])
            out["H_mag"] = float(abs(Hw[0]))
        else:
            out["H_mag"] = abs(_fourier(_typed(h_expr), float(w)))
    out["Y_mag"] = out["X_mag"] * out["H_mag"]
    return out


def dtft_at(expr: str, omega: float, n_start: float = 0.0, b: list | None = None, a: list | None = None) -> dict:
    """|X(e^jΩ)| of a typed x[n] from n_start on, all of it: samples added one by one, and when they
    never die out the limit of Σ x[n]·e^(−εn)·e^(−jΩn) as ε → 0. With b, a also |Y| = |X|·|H|."""
    from electrical_engineer.signals_studio.expr import ExprError, compile_expr

    try:
        g = compile_expr(expr, "n")
    except ExprError as exc:
        raise ValueError(str(exc)) from None

    def x(n: int) -> float:
        try:
            v = float(g(float(n)))
        except (OverflowError, ZeroDivisionError, ValueError):
            return 0.0
        return v if math.isfinite(v) else 0.0

    head = np.arange(int(n_start), int(n_start) + 600)
    tail = head[-1] + 1 + np.arange(1200)
    X = complex(np.sum(np.array([x(n) for n in head]) * np.exp(-1j * omega * head)))
    tv = np.array([x(n) for n in tail])
    if np.any(np.abs(tv) > 1e-14):
        if abs(tv[-50:]).max() > 1e6 * max(1e-9, abs(tv[:50]).max()):
            raise ValueError("the signal grows without limit")
        m = np.arange(tail.size)
        v = tv * np.exp(-1j * omega * tail)
        X += _settled(_EPS, [complex(np.sum(v * np.exp(-e * m))) for e in _EPS])
    out = {"X_mag": abs(X), "Y_mag": math.nan}
    if b and a:
        out["Y_mag"] = abs(X) * float(abs(scipy.signal.freqz(np.asarray(b, dtype=float), np.asarray(a, dtype=float), worN=[float(omega)])[1][0]))
    return out


def _jumps(x) -> list[float]:
    """Where x(t) starts, stops or jumps in [−60, 60], found by looking (1/100 s apart) and bisecting."""
    ts = np.linspace(-_FAR, _FAR, 12001)
    v = np.array([x(t) for t in ts])
    d = np.abs(np.diff(v))
    out = []
    for i in np.nonzero(d > 0)[0]:
        near = max(d[i - 1] if i else 0.0, d[i + 1] if i + 1 < d.size else 0.0)
        edge = (v[i] == 0) != (v[i + 1] == 0)
        if not (edge or d[i] > 3 * near or (i and d[i] > 0.2 * d.max() and abs(d[i] - d[i - 1]) < 1e-9 * d[i])):
            continue
        lo, hi = float(ts[i]), float(ts[i + 1])
        for _ in range(60):
            mid = (lo + hi) / 2
            if (x(mid) == 0) == (v[i] == 0) if edge else abs(x(mid) - v[i]) < abs(x(mid) - v[i + 1]):
                lo = mid
            else:
                hi = mid
        out.append((lo + hi) / 2)
    return [t for i, t in enumerate(out) if not i or t - out[i - 1] > 1e-6]


def _simulate(z, p, k, x) -> tuple[float, float]:
    """Peak |y| and ∫y² dt of the filter from rest, by an adaptive ODE solver run until both settle.
    Energy is nan when it does not."""
    if any(x(-_FAR - 0.37 * i) for i in range(60)):
        raise ValueError("x(t) was already on 60 s before t = 0")
    sos = scipy.signal.zpk2sos(z, p, k, analog=True)
    # Second-order sections in a row, each in its own time scale: u → (b0 s² + b1 s + b2)/(s² + a1 s + a2) → next.
    secs = []
    for b0, b1, b2, a0, a1, a2 in sos:
        # An odd order leaves one first-order section, (b1 s + b2)/(a1 s + a2).
        secs.append((b1 / a1, b2 / a1, 0.0, a2 / a1, 0.0) if a0 == 0 else (b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0))
    fast = max(abs(q) for q in p)

    def inside(t: float, a: float, b: float) -> float:  # x just inside the interval, not on its jump
        return x(min(max(t, a + 1e-12 * max(1, abs(a))), b - 1e-12 * max(1, abs(b))))

    def rate(t: float, s, a: float, b: float) -> list[float]:
        u, ds = inside(t, a, b), []
        for i, (b0, b1, b2, a1, a2) in enumerate(secs):  # observable form: y = s1 + b0·u
            y = s[2 * i] + b0 * u
            ds += [fast * s[2 * i + 1] + b1 * u - a1 * y, (b2 * u - a2 * y) / fast]
            u = y
        ds.append(u * u)
        return ds

    marks = _jumps(x)
    if not marks:
        marks = [0.0] if x(0.0) else []
    if not marks:
        return 0.0, 0.0
    slow = min(-q.real for q in p)
    step = max(5.0, 6 / slow)
    edges = [*marks]
    state = np.zeros(2 * len(secs) + 1)
    atol = np.array([1e-10] * (state.size - 1) + [1e-14])
    peak, last_e, prev_e, calls = 0.0, 0.0, 0.0, 0
    i = 0
    while True:
        a = edges[i]
        final = i + 1 >= len(marks)
        if final:
            edges.append(a + step)
        b = edges[i + 1]
        sol = scipy.integrate.solve_ivp(lambda t, s, a=a, b=b: rate(t, s, a, b), (a, b), state, method="LSODA", rtol=1e-6, atol=atol,
                                  max_step=min(0.25, b - a), dense_output=True)
        calls += sol.nfev
        if not sol.success or calls > 400_000:
            raise ValueError("the output takes too long to settle to be checked")
        ts = np.unique((sol.t[:-1, None] + np.diff(sol.t)[:, None] * np.arange(5) / 5).ravel())
        states, u = sol.sol(ts), np.array([inside(t, a, b) for t in ts])
        for i_sec, sec in enumerate(secs):
            u = states[2 * i_sec] + sec[0] * u
        here = float(np.abs(u).max())
        state = sol.y[:, -1]
        e = state[-1] - last_e
        done_peak = here <= peak * (1 + 1e-5)
        peak = max(peak, here)
        if i >= len(marks):
            if e <= 1e-7 * state[-1]:
                return peak, float(state[-1])
            if done_peak and i > len(marks) + 1 and e > 0.97 * prev_e:
                return peak, math.nan
        prev_e, last_e = e, float(state[-1])
        i += 1
        if i > len(marks) + 60:
            raise ValueError("the output takes too long to settle to be checked")


def _analog_zpk(design: str, kind: str, W: float, f0: float, order: int, ripple_db: float, by: str, Q: float, R: float, L: float, C: float):
    """The filter designed with scipy.signal, and where its |H| readout is taken (Hz)."""
    if design in ("butterworth", "chebyshev1"):
        N = int(order)
        if kind == "bandpass":
            if not W < f0:
                raise ValueError("band-pass edges f0 ± W need W < f0")
            wn: float | list[float] = [_TWO_PI * (f0 - W), _TWO_PI * (f0 + W)]
            f_ref = f0 + W
        else:
            wn, f_ref = _TWO_PI * W, W
        if design == "butterworth":
            z, p, k = scipy.signal.butter(N, wn, btype=kind, analog=True, output="zpk")
        else:
            z, p, k = scipy.signal.cheby1(N, ripple_db, wn, btype=kind, analog=True, output="zpk")
        return z, p, k, f_ref
    if design == "rc":
        wc = _TWO_PI * W if by == "fc" else 1 / (R * C)
        if kind == "lowpass":
            b, a = [wc], [1.0, wc]
        elif kind == "highpass":
            b, a = [1.0, 0.0], [1.0, wc]
        else:
            raise ValueError("a first-order RC has no band-pass")
        return (*scipy.signal.tf2zpk(b, a), wc / _TWO_PI)
    if design == "rlc":
        if by == "fc":
            w0, a1 = _TWO_PI * (f0 if kind == "bandpass" else W), _TWO_PI * (f0 if kind == "bandpass" else W) / Q
        else:
            w0, a1 = 1 / math.sqrt(L * C), R / L  # series RLC: s² + (R/L)s + 1/(LC)
        den = [1.0, a1, w0 * w0]
        num = {"lowpass": [w0 * w0], "highpass": [1.0, 0.0, 0.0], "bandpass": [a1, 0.0]}[kind]
        return (*scipy.signal.tf2zpk(num, den), w0 / _TWO_PI)
    raise ValueError(f"design must be butterworth, chebyshev1, rc or rlc, got {design!r}")


def analog_filter_response(
    design: str,
    kind: str,
    W: float,
    f0: float = 3.0,
    order: float = 4,
    ripple_db: float = 1.0,
    by: str = "fc",
    Q: float = 0.707,
    R_ohm: float = 100.0,
    L_henry: float = 0.01,
    C_farad: float = 1e-6,
    f_test: float = 0.0,
    expr: str = "",
) -> dict:
    """A practical analog filter by scipy.signal: |H| in dB where the studio reads it, group delay at
    f_test by differencing the unwrapped phase, the −3 dB (RC) or ±90° / 0° phase (RLC) frequency by
    root finding, and, given a typed x(t), the output's peak and energy over all time (``_simulate``)."""
    z, p, k, f_ref = _analog_zpk(design, kind, W, f0, order, ripple_db, by, Q, R_ohm, L_henry, C_farad)

    def H(f_hz):
        return scipy.signal.freqs_zpk(z, p, k, _TWO_PI * np.atleast_1d(np.asarray(f_hz, dtype=float)))[1]

    out: dict = {"gain_db": float(20 * math.log10(abs(H(f_ref)[0]))), "f_ref_hz": float(f_ref)}
    wref = _TWO_PI * f_ref
    dw = 1e-6 * wref
    wt = max(_TWO_PI * f_test, 2 * dw)  # a zero at s = 0 jumps the phase at DC; step just off it
    ph = np.unwrap(np.angle(scipy.signal.freqs_zpk(z, p, k, [wt - dw, wt + dw])[1]))
    out["group_delay_s"] = float(-(ph[1] - ph[0]) / (2 * dw))
    if design == "rc":
        from scipy.optimize import brentq

        out["f3db_hz"] = float(brentq(lambda f: abs(H(f)[0]) ** 2 - 0.5, f_ref / 100, f_ref * 100, xtol=1e-14 * f_ref, rtol=1e-14))
    if design == "rlc":
        from scipy.optimize import brentq

        target = {"lowpass": -_PI / 2, "highpass": _PI / 2, "bandpass": 0.0}[kind]
        out["f_res_hz"] = float(brentq(lambda f: float(np.angle(H(f)[0])) - target, f_ref / 100, f_ref * 100, xtol=1e-14 * f_ref, rtol=1e-14))
    if expr:
        out["y_peak"], out["y_energy"] = _simulate(z, p, k, _typed(expr))
    return out


SPECS: dict[str, SolverSpec] = {
    "fourier_series_std": SolverSpec(
        fn=fourier_series_std,
        params=(
            Param(
                "waveform",
                kind="str",
                choices=("square", "triangle", "sawtooth", "half_rect_sine", "full_rect_sine"),
            ),
            Param("amplitude"),
            Param("f0_hz"),
            Param("n_harmonics", default=9.0),
        ),
        value_key="c1",
        unit="1",
    ),
    "dt_convolution": SolverSpec(
        fn=dt_convolution,
        params=(
            Param("x", kind="list"),
            Param("h", kind="list"),
            Param("x_start", default=0.0),
            Param("h_start", default=0.0),
        ),
        value_key="y_sum",
        unit="1",
    ),
    "dft_spectrum": SolverSpec(
        fn=dft_spectrum,
        params=(
            Param("samples", kind="list"),
            Param("fs_hz"),
        ),
        value_key="dominant_hz",
        unit="Hz",
    ),
    "sampling_alias": SolverSpec(
        fn=sampling_alias,
        params=(
            Param("f_signal_hz"),
            Param("fs_hz"),
        ),
        value_key="alias_hz",
        unit="Hz",
    ),
    "laplace_inverse_pf": SolverSpec(
        fn=laplace_inverse_pf,
        params=(
            Param("num", kind="list"),
            Param("den", kind="list"),
            Param("t_eval", default=1.0),
        ),
        value_key="f_t",
        unit="1",
    ),
    "rational_tf": SolverSpec(
        fn=rational_tf,
        params=(Param("num", kind="list"), Param("den", kind="list"), Param("w", default=1.0)),
        value_key="dc_gain",
        unit="1",
    ),
    "laplace_transform_at": SolverSpec(
        fn=laplace_transform_at,
        params=(Param("expr", kind="str"), Param("s0"), Param("t_max", default=80.0)),
        value_key="X",
        unit="1",
    ),
    "laplace_response_at": SolverSpec(
        fn=laplace_response_at,
        params=(Param("num", kind="list"), Param("den", kind="list"), Param("expr", kind="str"), Param("t_eval")),
        value_key="y_t",
        unit="1",
    ),
    "sampling_alias_tones": SolverSpec(
        fn=sampling_alias_tones,
        params=(Param("f_hz", kind="list"), Param("fs_hz")),
        value_key="f_max_hz",
        unit="Hz",
    ),
    "ct_convolution_at": SolverSpec(
        fn=ct_convolution_at,
        params=(Param("x", kind="matrix"), Param("h", kind="matrix"), Param("t_eval")),
        value_key="y_t",
        unit="1",
    ),
    "ct_transform_at": SolverSpec(
        fn=ct_transform_at,
        params=(Param("signal", kind="matrix"), Param("f_hz", default=0.0), Param("modulate", default=0.0), Param("fc_hz", default=0.0)),
        value_key="X_re",
        unit="1",
    ),
    "windowed_filter_response": SolverSpec(
        fn=windowed_filter_response,
        params=(
            Param("kind", kind="str", choices=("lowpass", "highpass", "bandpass")),
            Param("W"),
            Param("f0", default=0.0),
            Param("delay"),
            Param("length"),
            Param("taper", kind="str", choices=("rect", "hamming")),
            Param("n_points", default=801.0),
        ),
        value_key="ripple",
        unit="1",
    ),
    "analog_filter_response": SolverSpec(
        fn=analog_filter_response,
        params=(
            Param("design", kind="str", choices=("butterworth", "chebyshev1", "rc", "rlc")),
            Param("kind", kind="str", choices=("lowpass", "highpass", "bandpass")),
            Param("W"),
            Param("f0", default=3.0),
            Param("order", default=4.0),
            Param("ripple_db", default=1.0),
            Param("by", kind="str", choices=("fc", "parts"), default="fc"),
            Param("Q", default=0.707),
            Param("R_ohm", default=100.0),
            Param("L_henry", default=0.01),
            Param("C_farad", default=1e-6),
            Param("f_test", default=0.0),
            Param("expr", kind="str", default=""),
        ),
        value_key="gain_db",
        unit="dB",
    ),
    "fourier_series_numeric": SolverSpec(
        fn=fourier_series_numeric,
        params=(
            Param("waveform", kind="str", choices=("custom", "pulse_train")),
            Param("amplitude"),
            Param("period_s"),
            Param("duty", default=0.5),
            Param("expr", kind="str", default=""),
            Param("n_harmonics", default=1.0),
            Param("vars", kind="matrix", default=None),
        ),
        value_key="c1",
        unit="1",
    ),
    "z_system_response": SolverSpec(
        fn=z_system_response,
        params=(
            Param("b", kind="list"),
            Param("a", kind="list"),
            Param("x", kind="list", default=[]),
            Param("n_start", default=0.0),
            Param("n_eval", default=0.0),
            Param("omega", default=0.0),
        ),
        value_key="h_n",
        unit="1",
    ),
    "dft_bin": SolverSpec(
        fn=dft_bin,
        params=(Param("samples", kind="list"), Param("n_fft"), Param("k", default=0.0)),
        value_key="mag",
        unit="1",
    ),
    "lti_response_at": SolverSpec(
        fn=lti_response_at,
        params=(
            Param("x_expr", kind="str", default=""),
            Param("part", kind="str", choices=("y", "X", "H", "Y"), default="y"),
            Param("t_eval", default=0.0),
            Param("w", default=0.0),
            Param("h_expr", kind="str", default=""),
            Param("num", kind="list", default=[]),
            Param("den", kind="list", default=[]),
        ),
        value_key="y_t",
        unit="1",
    ),
    "dtft_at": SolverSpec(
        fn=dtft_at,
        params=(
            Param("expr", kind="str"),
            Param("omega"),
            Param("n_start", default=0.0),
            Param("b", kind="list", default=[]),
            Param("a", kind="list", default=[]),
        ),
        value_key="X_mag",
        unit="1",
    ),
}
