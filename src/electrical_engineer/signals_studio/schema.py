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
from typing import Any

VIEWS = ("convolution", "series", "transform", "laplace", "sampling")

CONV_SHAPES = ("rect", "tri", "gaussian", "exp", "sinc", "step", "ramp")
FT_SHAPES = ("rect", "tri", "gaussian", "exp", "sinc")
WAVES = ("square", "triangle", "sawtooth", "half_rect_sine", "full_rect_sine")
SCALES = ("2", "5", "10", "50")
MAX_SEQ = 32
MAX_ROOTS = 8


class SignalsStudioError(ValueError):
    """A value the studio can't take, with a message a student or agent can act on."""


def _signal(shape: str) -> dict[str, Any]:
    return {"shape": shape, "amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False}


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
    "series": {"wave": "square", "amp": 1.0, "T": 1.0, "N": 5, "show_phase": False},
    "transform": {"signal": _signal("rect"), "modulate": False, "fc": 3.0},
    "laplace": {
        "roots": [{"kind": "pole", "re": -0.5, "im": 0.866}],
        "gain": 1.0,
        "scale": "2",
        "side": "causal",
        "t": 1.0,
    },
    "sampling": {"mode": "tone", "f": 3.0, "B": 2.0, "fs": 4.0},
}

# What each field means, for tool descriptions and error messages.
FIELDS: dict[str, dict[str, str]] = {
    "convolution": {
        "mode": '"ct" (continuous) or "dt" (discrete)',
        "x": "input signal {shape, amp, width (s, > 0), shift (s), reverse}; for shape exp you may give rate a instead of width",
        "h": "impulse response, same fields as x",
        "t": "cursor time in seconds (continuous mode)",
        "x_values": "discrete x[k] samples, up to 32 numbers",
        "h_values": "discrete h[k] samples, up to 32 numbers",
        "x_start": "index k of the first x sample (whole number)",
        "h_start": "index k of the first h sample (whole number)",
        "n": "output index n shown (whole number)",
    },
    "series": {
        "wave": " | ".join(WAVES),
        "amp": "amplitude A",
        "T": "period in seconds (> 0)",
        "N": "number of harmonics, 1 to 300",
        "show_phase": "show the phase spectrum",
    },
    "transform": {
        "signal": f"{{shape ({' | '.join(FT_SHAPES)}), amp, width (s, > 0), shift (s), reverse}}; exp may use rate a",
        "modulate": "multiply by cos(2π f_c t)",
        "fc": "carrier frequency f_c in Hz (> 0)",
    },
    "laplace": {
        "roots": 'list of {kind: "pole" | "zero", re, im (≥ 0)}; im > 0 means a conjugate pair; at least one pole, and no more zeros than poles',
        "gain": "gain K in H(s) = K·Π(s − z)/Π(s − p)",
        "scale": "s-plane half-width shown: 2, 5, 10 or 50 (it grows on its own to fit roots)",
        "side": '"causal" (right-sided ROC) or "anticausal" (left-sided)',
        "t": "cursor time in seconds (≥ 0)",
    },
    "sampling": {
        "mode": '"tone" (a cosine) or "pulse" (sinc²(Bt), bandwidth B)',
        "f": "tone frequency in Hz (> 0)",
        "B": "pulse bandwidth in Hz (> 0)",
        "fs": "sampling rate in Hz (> 0)",
    },
}

_TWO_PI = 2 * math.pi

# Worked examples from the course notes, as parameter patches. The UI's example menus offer the
# same cases; keep the two in step when adding one.
EXAMPLES: dict[str, dict[str, dict[str, Any]]] = {
    "transform": {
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
    unknown = set(patch) - {"shape", "amp", "width", "shift", "reverse", "rate"}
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
    return out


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
            elif key == "T":
                out[key] = _num(view, key, v, positive=True)
            elif key == "N":
                out[key] = _int(view, key, v, lo=1, hi=300)
            else:
                out[key] = _bool(view, key, v)
        elif view == "transform":
            if key == "signal":
                out[key] = _signal_patch(view, key, out[key], v, FT_SHAPES)
            elif key == "modulate":
                out[key] = _bool(view, key, v)
            else:
                out[key] = _num(view, key, v, positive=True)
        elif view == "laplace":
            if key == "roots":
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
            else:
                out[key] = _num(view, key, v, positive=True)
    changed = {k: out[k] for k in patch if out[k] != current.get(k)}
    return out, changed
