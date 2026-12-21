"""Signals Studio parameters: defaults, validation and course examples.

The browser studio and the MCP tools share one state document. Everything that reaches it,
from a student's edit or an agent's tool call, goes through ``validate_patch`` here, so both
sides obey the same limits as the UI's number boxes (a positive width, a whole-number N,
at least as many poles as zeros, ...).

The defaults mirror the initial values in ``ui/src/slots/signals_studio/*View.jsx``.
"""

from __future__ import annotations

import copy
import math
import re
from typing import Any

import numpy as np

from electrical_engineer.signals_studio.expr import FUNCTION_NAMES, ExprError, check_expr
from electrical_engineer.studio_kernel.rational import TfParseError, tf_high_first

VIEWS = ("convolution", "series", "transform", "laplace", "sampling", "filters", "discrete")

CONV_SHAPES = ("rect", "tri", "gaussian", "exp", "sinc", "step", "ramp", "custom")
FT_SHAPES = ("rect", "tri", "gaussian", "exp", "sinc", "custom")
WAVES = ("square", "triangle", "sawtooth", "half_rect_sine", "full_rect_sine", "pulse_train", "custom")
SYSTEMS = ("none", "lowpass", "highpass")
RECON = ("ideal", "zoh", "foh")
FILTER_TYPES = ("lowpass", "highpass", "bandpass")
TAPERS = ("rect", "hamming")
DEFAULT_EXPR = "exp(-2t)*u(t)"
MAX_DISCRETE_SPAN = 400
SCALES = ("2", "5", "10", "50")
MAX_SEQ = 32
MAX_ROOTS = 8


class SignalsStudioError(ValueError):
    """A value the studio can't take, with a message a student or agent can act on."""


def _signal(shape: str, expr: str = DEFAULT_EXPR) -> dict[str, Any]:
    return {"shape": shape, "amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False, "expr": expr}


DEFAULTS: dict[str, dict[str, Any]] = {
    "convolution": {
        "mode": "ct",
        "x": _signal("rect"),
        "h": _signal("exp"),
        "t": 0.5,
        "x_values": [1.0, 2.0, 3.0],
        "h_values": [1.0, 1.0, 1.0],
        "x_start": 0,
        "h_start": 0,
        "n": 1,
    },
    "series": {
        "wave": "square",
        "amp": 1.0,
        "T": 1.0,
        "N": 5,
        "show_phase": False,
        "duty": 0.5,
        "expr": "exp(-t/2)",
        "system": "none",
        "cutoff": 2.0,
        "show_error": False,
        "show_power": False,
    },
    "transform": {"signal": _signal("rect"), "modulate": False, "fc": 3.0, "compare": False},
    "laplace": {
        "roots": [{"kind": "pole", "re": -0.5, "im": 0.866}],
        "gain": 1.0,
        "scale": "2",
        "side": "causal",
        "t": 1.0,
        "H": "",
    },
    "sampling": {"mode": "tone", "f": 3.0, "B": 2.0, "fs": 4.0, "recon": "ideal", "anti_alias": False},
    "filters": {"type": "lowpass", "W": 1.0, "f0": 3.0, "delay": 0.0, "length": 8.0, "taper": "rect"},
    "discrete": {"expr": "0.8^n*u(n)", "n0": -5, "n1": 30, "periodic": False, "N0": 8, "omega0": math.pi / 4},
}

_TYPED = (
    "a typed signal, e.g. exp(-2t)*u(t), rect(t/4)*cos(10t), 3t*rect(t-0.5); "
    "functions: " + ", ".join(n for n in FUNCTION_NAMES if n not in ("delta", "d"))
)

# What each field means, for tool descriptions and error messages.
FIELDS: dict[str, dict[str, str]] = {
    "convolution": {
        "mode": '"ct" (continuous) or "dt" (discrete)',
        "x": (
            "input signal {shape (" + " | ".join(CONV_SHAPES) + "), amp, width (s, > 0), shift (s), reverse, expr}; "
            "for shape exp you may give rate a instead of width; shape custom draws expr, " + _TYPED
        ),
        "h": "impulse response, same fields as x",
        "t": "cursor time in seconds (continuous mode)",
        "x_values": "discrete x[k] samples, up to 32 numbers",
        "h_values": "discrete h[k] samples, up to 32 numbers",
        "x_start": "index k of the first x sample (whole number)",
        "h_start": "index k of the first h sample (whole number)",
        "n": "output index n shown (whole number)",
    },
    "series": {
        "wave": " | ".join(WAVES) + " (pulse_train uses duty; custom repeats expr over 0 ≤ t < T)",
        "amp": "amplitude A",
        "T": "period in seconds (> 0)",
        "N": "number of harmonics, 1 to 300",
        "show_phase": "show the phase spectrum",
        "duty": "pulse_train duty cycle d, 0 < d < 1 (pulse of width dT centred on t = 0)",
        "expr": "custom wave over one period 0 ≤ t < T, in seconds, e.g. exp(-t/2) with T = pi; " + _TYPED,
        "system": "pass the wave through a first-order RC filter: " + " | ".join(SYSTEMS),
        "cutoff": "filter cutoff in Hz (> 0)",
        "show_error": "plot x(t) minus the partial sum (Gibbs, convergence)",
        "show_power": "plot the power in each harmonic (Parseval)",
    },
    "transform": {
        "signal": f"{{shape ({' | '.join(FT_SHAPES)}), amp, width (s, > 0), shift (s), reverse, expr}}; exp may use rate a; shape custom draws expr, " + _TYPED,
        "modulate": "multiply by cos(2π f_c t)",
        "fc": "carrier frequency f_c in Hz (> 0)",
        "compare": "keep the unshifted, unscaled signal and its spectrum as a faded trace, to compare a property's effect",
    },
    "laplace": {
        "roots": 'list of {kind: "pole" | "zero", re, im (≥ 0)}; im > 0 means a conjugate pair; at least one pole, and no more zeros than poles',
        "gain": "gain K in H(s) = K·Π(s − z)/Π(s − p)",
        "scale": "s-plane half-width shown: 2, 5, 10 or 50 (it grows on its own to fit roots)",
        "side": '"causal" (right-sided ROC) or "anticausal" (left-sided)',
        "t": "cursor time in seconds (≥ 0)",
        "H": "type H(s) as a ratio of polynomials in s, e.g. (s+1)/(s^2+2s+5) or 10/(s(s+2)); sets roots and gain "
        "(at most 8 roots, no more zeros than poles). Dragging roots or changing gain clears it",
    },
    "sampling": {
        "mode": '"tone" (a cosine) or "pulse" (sinc²(Bt), bandwidth B)',
        "f": "tone frequency in Hz (> 0)",
        "B": "pulse bandwidth in Hz (> 0)",
        "fs": "sampling rate in Hz (> 0)",
        "recon": "reconstruction: " + " | ".join(RECON) + " (ideal low-pass, zero-order hold, first-order hold)",
        "anti_alias": "ideal low-pass at fs/2 before sampling",
    },
    "filters": {
        "type": " | ".join(FILTER_TYPES),
        "W": "cutoff in Hz for low-pass and high-pass; half the passband width for band-pass (> 0)",
        "f0": "band-pass centre frequency in Hz (> 0)",
        "delay": "delay t_d in seconds; a delay of at least length/2 makes the truncated filter causal",
        "length": "length L in seconds of the window that cuts h(t) to a practical filter (> 0)",
        "taper": "window: rect (plain truncation, more ripple) or hamming (smoother)",
    },
    "discrete": {
        "expr": "x[n] as a typed sequence in n, e.g. 0.8^n*u(n), cos(pi*n/4), u(n+2)-u(n-3), delta(n-1); u(0) = 1",
        "n0": "first n shown (whole number)",
        "n1": f"last n shown (whole number, n0 < n1, at most {MAX_DISCRETE_SPAN} samples)",
        "periodic": "repeat x[0..N0−1] with period N0 and show its DTFS instead of the DTFT",
        "N0": "period for the DTFS, 2 to 64",
        "omega0": "Ω₀ in rad/sample for the 'is cos(Ω₀n) periodic?' check",
    },
}

_TWO_PI = 2 * math.pi

# Worked examples from the course notes, as parameter patches. The UI's example menus offer the
# same cases; keep the two in step when adding one.
EXAMPLES: dict[str, dict[str, dict[str, Any]]] = {
    "convolution": {
        "exp_t_conv_exp_2t": {
            "label": "e^(−t)u(t) * e^(−2t)u(t)",
            "params": {"mode": "ct", "x": _signal("custom", "exp(-t)*u(t)"), "h": _signal("custom", "exp(-2t)*u(t)"), "t": 1.0},
        },
        "rect_conv_rect": {
            "label": "rect(t) * rect(t) = Λ(t)",
            "params": {"mode": "ct", "x": _signal("rect"), "h": _signal("rect"), "t": 0.0},
        },
    },
    "series": {
        "exp_half_period_pi": {
            "label": "e^(−t/2) over 0 ≤ t < π, repeated",
            "params": {"wave": "custom", "expr": "exp(-t/2)", "T": math.pi, "amp": 1.0, "system": "none"},
        },
        "pulse_duty_quarter": {"label": "Pulse train, duty ¼", "params": {"wave": "pulse_train", "duty": 0.25, "T": 1.0, "amp": 1.0}},
        "square_through_rc": {
            "label": "Square wave through a low-pass RC, f_c = 2 Hz",
            "params": {"wave": "square", "T": 1.0, "amp": 1.0, "system": "lowpass", "cutoff": 2.0},
        },
    },
    "filters": {
        "ideal_lowpass": {"label": "Ideal low-pass: h(t) starts before t = 0", "params": {"type": "lowpass", "W": 1.0, "delay": 0.0, "length": 8.0, "taper": "rect"}},
        "truncated_causal": {"label": "Truncated and delayed by L/2: causal", "params": {"type": "lowpass", "W": 1.0, "delay": 4.0, "length": 8.0, "taper": "rect"}},
        "hamming": {"label": "Hamming window: less ripple", "params": {"type": "lowpass", "W": 1.0, "delay": 4.0, "length": 8.0, "taper": "hamming"}},
    },
    "discrete": {
        "exp_0_8": {"label": "0.8ⁿ u[n]", "params": {"expr": "0.8^n*u(n)", "periodic": False, "n0": -5, "n1": 30}},
        "pulse_5": {"label": "5-sample pulse u[n+2] − u[n−3]", "params": {"expr": "u(n+2)-u(n-3)", "periodic": False, "n0": -10, "n1": 10}},
        "cos_pi_4": {"label": "cos(πn/4), period 8", "params": {"expr": "cos(pi*n/4)", "periodic": True, "N0": 8, "omega0": math.pi / 4}},
        "cos_1": {"label": "cos(n): not periodic", "params": {"expr": "cos(n)", "periodic": False, "n0": 0, "n1": 40, "omega0": 1.0}},
    },
    "transform": {
        "typed_exp_2": {
            "label": "Typed: e^(−2t)u(t)",
            "params": {"signal": _signal("custom", "exp(-2t)*u(t)"), "modulate": False},
        },
        "rect_tau_2": {"label": "rect(t/τ) with τ = 2", "params": {"signal": {**_signal("rect"), "width": 2.0}, "modulate": False}},
        "exp_a_2": {"label": "e^(−at)u(t) with a = 2", "params": {"signal": {**_signal("exp"), "width": 0.5}, "modulate": False}},
        "rect4_cos10t": {
            "label": "rect(t/4)·cos 10t",
            "params": {"signal": {**_signal("rect"), "width": 4.0}, "modulate": True, "fc": 10 / _TWO_PI},
        },
    },
    "sampling": {
        "sinc2_5t_nyquist": {"label": "sinc²(5t) at the Nyquist rate, 10 Hz", "params": {"mode": "pulse", "B": 5.0, "fs": 10.0}},
        "sinc2_5t_under": {"label": "sinc²(5t) undersampled at 5 Hz", "params": {"mode": "pulse", "B": 5.0, "fs": 5.0}},
        "sinc2_5t_over": {"label": "sinc²(5t) oversampled at 20 Hz", "params": {"mode": "pulse", "B": 5.0, "fs": 20.0}},
        "zero_order_hold": {
            "label": "sinc²(5t) at 20 Hz, zero-order hold",
            "params": {"mode": "pulse", "B": 5.0, "fs": 20.0, "recon": "zoh"},
        },
        "anti_alias_under": {
            "label": "sinc²(5t) at 5 Hz with an anti-aliasing filter",
            "params": {"mode": "pulse", "B": 5.0, "fs": 5.0, "anti_alias": True},
        },
    },
    "laplace": {
        "exp_2t": {"label": "e^(−2t)u(t) ↔ 1/(s+2)", "params": {"roots": [{"kind": "pole", "re": -2.0, "im": 0.0}], "gain": 1.0}},
        "cos_2t": {
            "label": "cos(2t)u(t) ↔ s/(s²+4)",
            "params": {"roots": [{"kind": "zero", "re": 0.0, "im": 0.0}, {"kind": "pole", "re": 0.0, "im": 2.0}], "gain": 1.0},
        },
        "damped_cos_2t": {
            "label": "e^(−t)cos(2t)u(t) ↔ (s+1)/((s+1)²+4)",
            "params": {"roots": [{"kind": "zero", "re": -1.0, "im": 0.0}, {"kind": "pole", "re": -1.0, "im": 2.0}], "gain": 1.0},
        },
        "rlc_zeta_0_5": {"label": "Series RLC, ζ = 0.5", "params": {"roots": [{"kind": "pole", "re": -0.5, "im": 0.866}], "gain": 1.0}},
        "unstable": {"label": "Unstable: pole +0.5", "params": {"roots": [{"kind": "pole", "re": 0.5, "im": 0.0}], "gain": 1.0}},
    },
}


def defaults() -> dict[str, dict[str, Any]]:
    return copy.deepcopy(DEFAULTS)


def _num(view: str, key: str, v: Any, *, positive: bool = False, lo: float | None = None, hi: float | None = None) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(float(v)):
        raise SignalsStudioError(f"{view}.{key} must be a finite number, got {v!r}")
    x = float(v)
    if positive and not x > 0:
        raise SignalsStudioError(f"{view}.{key} must be above 0, got {x:g}")
    if lo is not None and x < lo:
        raise SignalsStudioError(f"{view}.{key} must be at least {lo:g}, got {x:g}")
    if hi is not None and x > hi:
        raise SignalsStudioError(f"{view}.{key} must be at most {hi:g}, got {x:g}")
    return x


def _int(view: str, key: str, v: Any, *, lo: int | None = None, hi: int | None = None) -> int:
    x = _num(view, key, v, lo=lo, hi=hi)
    if not x.is_integer():
        raise SignalsStudioError(f"{view}.{key} must be a whole number, got {x:g}")
    return int(x)


def _bool(view: str, key: str, v: Any) -> bool:
    if not isinstance(v, bool):
        raise SignalsStudioError(f"{view}.{key} must be true or false, got {v!r}")
    return v


def _choice(view: str, key: str, v: Any, options: tuple[str, ...]) -> str:
    s = str(v)
    if s not in options:
        raise SignalsStudioError(f"{view}.{key} must be one of {', '.join(options)}; got {v!r}")
    return s


def _signal_patch(view: str, key: str, current: dict[str, Any], patch: Any, shapes: tuple[str, ...]) -> dict[str, Any]:
    if not isinstance(patch, dict):
        raise SignalsStudioError(f"{view}.{key} must be an object like {{\"shape\": \"rect\", \"width\": 2}}")
    unknown = set(patch) - {"shape", "amp", "width", "shift", "reverse", "rate", "expr"}
    if unknown:
        raise SignalsStudioError(f"{view}.{key} has unknown fields: {', '.join(sorted(unknown))}")
    out = dict(current)
    if "shape" in patch:
        out["shape"] = _choice(view, f"{key}.shape", patch["shape"], shapes)
    if "amp" in patch:
        out["amp"] = _num(view, f"{key}.amp", patch["amp"])
    if "width" in patch and "rate" in patch:
        raise SignalsStudioError(f"{view}.{key}: give width or rate, not both")
    if "width" in patch:
        out["width"] = _num(view, f"{key}.width", patch["width"], positive=True)
    if "rate" in patch:
        out["width"] = 1.0 / _num(view, f"{key}.rate", patch["rate"], positive=True)
    if "shift" in patch:
        out["shift"] = _num(view, f"{key}.shift", patch["shift"])
    if "reverse" in patch:
        out["reverse"] = _bool(view, f"{key}.reverse", patch["reverse"])
    if "expr" in patch:
        out["expr"] = _expr(view, f"{key}.expr", patch["expr"], "t")
        if "shape" not in patch:
            out["shape"] = "custom"  # giving a formula means "draw this formula"
    out.setdefault("expr", DEFAULT_EXPR)
    return out


def _expr(view: str, key: str, v: Any, variable: str) -> str:
    try:
        return check_expr(v, variable)
    except ExprError as exc:
        raise SignalsStudioError(f"{view}.{key}: {exc}") from None


def _seq(view: str, key: str, v: Any) -> list[float]:
    if isinstance(v, str):
        parts = [p for p in v.replace(";", ",").replace(" ", ",").split(",") if p]
        try:
            v = [float(p) for p in parts]
        except ValueError as exc:
            raise SignalsStudioError(f"{view}.{key} must be numbers separated by commas, got {v!r}") from exc
    if not isinstance(v, list) or not v:
        raise SignalsStudioError(f"{view}.{key} must be a non-empty list of numbers")
    if len(v) > MAX_SEQ:
        raise SignalsStudioError(f"{view}.{key} takes at most {MAX_SEQ} samples, got {len(v)}")
    return [_num(view, f"{key}[{i}]", x) for i, x in enumerate(v)]


def _roots(v: Any) -> list[dict[str, Any]]:
    if not isinstance(v, list) or not v:
        raise SignalsStudioError("laplace.roots must be a non-empty list of {kind, re, im}")
    if len(v) > MAX_ROOTS:
        raise SignalsStudioError(f"laplace.roots takes at most {MAX_ROOTS} entries, got {len(v)}")
    out = []
    for i, r in enumerate(v):
        if not isinstance(r, dict):
            raise SignalsStudioError(f"laplace.roots[{i}] must be an object {{kind, re, im}}")
        kind = _choice("laplace", f"roots[{i}].kind", r.get("kind"), ("pole", "zero"))
        re_ = _num("laplace", f"roots[{i}].re", r.get("re", 0.0))
        im = _num("laplace", f"roots[{i}].im", r.get("im", 0.0), lo=0.0)
        out.append({"kind": kind, "re": re_, "im": im})
    # A root with im > 0 stands for a conjugate pair, so count it twice.
    count = {"pole": 0, "zero": 0}
    for r in out:
        count[r["kind"]] += 2 if r["im"] > 0 else 1
    if count["pole"] < 1:
        raise SignalsStudioError("laplace.roots needs at least one pole")
    if count["zero"] > count["pole"]:
        raise SignalsStudioError(
            f"laplace.roots has {count['zero']} zeros but {count['pole']} poles; H(s) needs no more zeros than poles"
        )
    return out


_IMPLICIT = [
    (re.compile(r"(\d|\.)\s*(?=[s(])"), r"\1*"),  # 2s, 2(s+1)
    (re.compile(r"\)\s*(?=[\ds(])"), ")*"),  # (s+1)(s+2), (s+1)s
    (re.compile(r"s\s*(?=[\d(s])"), "s*"),  # s(s+2), ss
]


def parse_h(text: Any) -> tuple[list[dict[str, Any]], float]:
    """A typed H(s) as (roots, gain) in the studio's form: complex roots as one entry with im > 0."""
    if not isinstance(text, str) or not text.strip():
        raise SignalsStudioError("laplace.H: type H(s), e.g. (s+1)/(s^2+2s+5)")
    src = text.strip().lower().replace("·", "*").replace("−", "-").replace("**", "^")
    if len(src) > 200:
        raise SignalsStudioError("laplace.H: keep it under 200 characters")
    for pat, rep in _IMPLICIT:
        src = pat.sub(rep, src)
    try:
        num, den = tf_high_first(src)
    except (TfParseError, ValueError, ZeroDivisionError) as exc:
        raise SignalsStudioError(f"laplace.H: {exc}") from None
    num = np.trim_zeros(np.asarray(num, dtype=float), "f")
    den = np.trim_zeros(np.asarray(den, dtype=float), "f")
    if not num.size:
        raise SignalsStudioError("laplace.H: H(s) is zero everywhere")
    if den.size < 2:
        raise SignalsStudioError("laplace.H: H(s) needs at least one pole (an s in the denominator)")
    gain = float(num[0] / den[0])
    roots: list[dict[str, Any]] = []
    for kind, poly in (("pole", den), ("zero", num)):
        for r in np.roots(poly) if poly.size > 1 else []:
            re_, im = float(np.real(r)), float(np.imag(r))
            if abs(im) < 1e-9 * max(1.0, abs(r)):
                im = 0.0
            if im < 0:
                continue  # the conjugate of a root already listed
            roots.append({"kind": kind, "re": round(re_, 12) + 0.0, "im": round(im, 12) + 0.0})
    try:
        return _roots(roots), gain
    except SignalsStudioError as exc:
        raise SignalsStudioError(str(exc).replace("laplace.roots has", "laplace.H: H(s) has")) from None


def validate_patch(view: str, current: dict[str, Any], patch: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Apply ``patch`` to ``current`` for one view. Returns (new params, the fields that changed).

    Signal objects merge field by field; every other field replaces. Raises SignalsStudioError
    on the first bad value, leaving nothing applied.
    """
    if view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    if not isinstance(patch, dict) or not patch:
        raise SignalsStudioError("params must be a non-empty object of fields to change")
    unknown = set(patch) - set(DEFAULTS[view])
    if unknown:
        raise SignalsStudioError(
            f"{view} has no field {', '.join(sorted(unknown))}; its fields are {', '.join(DEFAULTS[view])}"
        )
    out = copy.deepcopy(current)
    for key, v in patch.items():
        if view == "convolution":
            if key == "mode":
                out[key] = _choice(view, key, v, ("ct", "dt"))
            elif key in ("x", "h"):
                out[key] = _signal_patch(view, key, out[key], v, CONV_SHAPES)
            elif key == "t":
                out[key] = _num(view, key, v)
            elif key in ("x_values", "h_values"):
                out[key] = _seq(view, key, v)
            else:
                out[key] = _int(view, key, v)
        elif view == "series":
            if key == "wave":
                out[key] = _choice(view, key, v, WAVES)
            elif key == "amp":
                out[key] = _num(view, key, v)
            elif key in ("T", "cutoff"):
                out[key] = _num(view, key, v, positive=True)
            elif key == "N":
                out[key] = _int(view, key, v, lo=1, hi=300)
            elif key == "duty":
                d = _num(view, key, v, positive=True)
                if d >= 1:
                    raise SignalsStudioError(f"series.duty must be below 1, got {d:g}")
                out[key] = d
            elif key == "expr":
                out[key] = _expr(view, key, v, "t")
            elif key == "system":
                out[key] = _choice(view, key, v, SYSTEMS)
            else:
                out[key] = _bool(view, key, v)
        elif view == "transform":
            if key == "signal":
                out[key] = _signal_patch(view, key, out[key], v, FT_SHAPES)
            elif key in ("modulate", "compare"):
                out[key] = _bool(view, key, v)
            else:
                out[key] = _num(view, key, v, positive=True)
        elif view == "filters":
            if key == "type":
                out[key] = _choice(view, key, v, FILTER_TYPES)
            elif key == "taper":
                out[key] = _choice(view, key, v, TAPERS)
            elif key == "delay":
                out[key] = _num(view, key, v)
            else:
                out[key] = _num(view, key, v, positive=True)
        elif view == "discrete":
            if key == "expr":
                out[key] = _expr(view, key, v, "n")
            elif key in ("n0", "n1"):
                out[key] = _int(view, key, v, lo=-10_000, hi=10_000)
            elif key == "periodic":
                out[key] = _bool(view, key, v)
            elif key == "N0":
                out[key] = _int(view, key, v, lo=2, hi=64)
            else:
                out[key] = _num(view, key, v)
        elif view == "laplace":
            if key == "H":
                if isinstance(v, str) and not v.strip():
                    out[key] = ""
                else:
                    out["roots"], out["gain"] = parse_h(v)
                    out[key] = str(v).strip()
            elif key == "roots":
                out[key] = _roots(v)
            elif key == "gain":
                out[key] = _num(view, key, v)
            elif key == "scale":
                out[key] = _choice(view, key, str(int(v)) if isinstance(v, (int, float)) and not isinstance(v, bool) and float(v).is_integer() else v, SCALES)
            elif key == "side":
                out[key] = _choice(view, key, v, ("causal", "anticausal"))
            else:
                out[key] = _num(view, key, v, lo=0.0)
        else:  # sampling
            if key == "mode":
                out[key] = _choice(view, key, v, ("tone", "pulse"))
            elif key == "recon":
                out[key] = _choice(view, key, v, RECON)
            elif key == "anti_alias":
                out[key] = _bool(view, key, v)
            else:
                out[key] = _num(view, key, v, positive=True)
    if view == "discrete":
        if out["n1"] <= out["n0"]:
            raise SignalsStudioError(f"discrete.n1 must be above n0 ({out['n0']}), got {out['n1']}")
        if out["n1"] - out["n0"] + 1 > MAX_DISCRETE_SPAN:
            raise SignalsStudioError(f"discrete shows at most {MAX_DISCRETE_SPAN} samples; n1 − n0 + 1 is {out['n1'] - out['n0'] + 1}")
    if view == "laplace":
        if "H" in patch and out["H"]:
            for k in ("roots", "gain"):  # report what H set
                if out[k] != current.get(k):
                    patch = {**patch, k: out[k]}
        elif ("roots" in patch or "gain" in patch) and "H" not in patch:
            out["H"] = ""  # the typed H no longer describes the roots
            patch = {**patch, "H": ""}
    changed = {k: out[k] for k in patch if out[k] != current.get(k)}
    return out, changed
