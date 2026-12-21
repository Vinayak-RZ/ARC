"""Cases both the browser (JavaScript) and the server (``compute.py``) must agree on.

``cases()`` evaluates each case with the Python port. The values are frozen in
``ui/src/studio-engine/signals/parity.json``, which ``tests/unit/test_signals_studio_compute.py``
(Python) and ``ui/src/studio-engine/signals/parity.test.js`` (``npm run test:unit``) both check, so a
change to either side's maths shows up as a failing test on that side.

Regenerate after an intended change:
``uv run python -m electrical_engineer.signals_studio.parity > ui/src/studio-engine/signals/parity.json``
"""

from __future__ import annotations

import json
from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c

RECT = {"shape": "rect", "amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False}
EXP = {"shape": "exp", "amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False}


def _typed(expr: str) -> dict[str, Any]:
    return {"shape": "custom", "amp": 1.0, "width": 1.0, "shift": 0.0, "reverse": False, "expr": expr}


def _conv(x: dict[str, Any], h: dict[str, Any], t: float) -> float:
    _, taus, _, _ = c._conv_grids(x, h)
    return c.trapz(taus, c.make_signal(x)(taus) * c.make_signal(h)(t - taus))


def _series(wave: str, T: float, N: int, **kw: Any) -> dict[str, float]:
    x = c.make_periodic(wave, T=T, **kw)
    s = c.series_coeffs(x, T, N, max(8192, 64 * N) if wave == "custom" else None)
    return {"a0": s["a0"], "c1": float(s["amp"][0]), "c3": float(s["amp"][2])}


def _laplace(roots: list[dict[str, Any]], gain: float) -> dict[str, float]:
    p, z = c.expand_roots(roots, "pole"), c.expand_roots(roots, "zero")
    return {
        "h1": float(c.impulse_at(z, p, gain, np.array([1.0]))[0]),
        "step2": float(c.step_at(z, p, gain, np.array([2.0]))[0]),
    }


def _transform(sig: dict[str, Any], fs: list[float]) -> list[float]:
    return [float(v) for v in np.abs(c._scaled(c.TRANSFORMS[sig["shape"]], sig)(np.array(fs)))]


def _filter(kind: str, taper: str, fs: list[float]) -> list[float]:
    _, _, H = c.practical_filter(kind, 1.0, 3.0, 0.0, 8.0, taper)
    return [float(v) for v in np.abs(H(np.array(fs)))]


def _conv_impulses(x: dict[str, Any], h: dict[str, Any], t: float) -> float:
    terms, _ = c.conv_impulse_terms(c.make_signal(x), c.make_signal(h), c.signal_impulses(x), c.signal_impulses(h))
    return _conv(x, h, t) + float(terms(np.array([t]))[0])


def _series_typed(expr: str, T: float, N: int, vars_: dict[str, float]) -> dict[str, float]:
    m = c.series_model({"wave": "custom", "amp": 1.0, "T": T, "N": N, "duty": 0.5, "expr": expr, "vars": vars_})
    return {"a0": m["c"]["a0"], "c1": float(m["c"]["amp"][0]), "c3": float(m["c"]["amp"][2])}


def _typed_transform(sig: dict[str, Any], fs: list[float]) -> list[float]:
    return [float(v) for v in np.abs(c.transform_model({"signal": sig, "modulate": False})["X"](np.array(fs)))]


def typed_cases() -> dict[str, Any]:
    """Expression-language additions: parameters, impulses, piecewise."""
    return {
        "conv_rect_delta_shift_t1": _conv_impulses(RECT, _typed("delta(t-1)"), 1.0),
        "conv_rect_delta_shift_t0_7": _conv_impulses(RECT, _typed("delta(t-1)"), 0.7),
        "conv_param_exp_t1": _conv({**_typed("exp(-a t)*u(t)"), "vars": {"a": 2.0}}, RECT, 1.0),
        "series_impulse_train": _series_typed("delta(t)", 1.0, 5, {}),
        "series_param_ramp": _series_typed("k*t", 2.0, 5, {"k": 0.5}),
        "series_pw": _series_typed("pw(t<0.5, 1, 0)", 1.0, 5, {}),
        "transform_f": [0.0, 0.3, 1.1],
        "transform_delta_minus_exp": _typed_transform(_typed("delta(t) - exp(-t)*u(t)"), [0.0, 0.3, 1.1]),
        "transform_delta_shifted_scaled": _typed_transform({**_typed("2*delta(t-1)"), "width": 0.5, "shift": 0.25}, [0.0, 0.3, 1.1]),
        "extent_rect_delta_3": list(c.expr_extent("rect(t) + delta(t-3)")[0]),
    }


def cases() -> dict[str, Any]:
    pulse = c._vectorize("u(n)-u(n-3)", "n")(np.arange(8))
    return {
        "conv_ct": {
            "rect_exp_t0_5": _conv(RECT, EXP, 0.5),
            "rect_rect_t0": _conv(RECT, RECT, 0.0),
            "exp_t_exp_2t_t1": _conv(_typed("exp(-t)*u(t)"), _typed("exp(-2t)*u(t)"), 1.0),
        },
        "conv_dt": np.convolve([1, 2, 3], [1, 1, 1]).tolist(),
        "series": {
            "square": _series("square", 1.0, 5),
            "triangle": _series("triangle", 1.0, 5),
            "sawtooth": _series("sawtooth", 2.0, 5),
            "half_rect_sine": _series("half_rect_sine", 1.0, 5),
            "pulse_train_quarter": _series("pulse_train", 1.0, 5, duty=0.25),
            "custom_exp_pi": _series("custom", float(np.pi), 5, expr="exp(-t/2)"),
        },
        "laplace": {
            "rlc": _laplace([{"kind": "pole", "re": -0.5, "im": 0.866}], 1.0),
            "lead": _laplace([{"kind": "zero", "re": -1, "im": 0}, {"kind": "pole", "re": -4, "im": 0}], 4.0),
            "damped": _laplace([{"kind": "zero", "re": -1, "im": 0}, {"kind": "pole", "re": -1, "im": 2}], 1.0),
        },
        "alias": {"3_at_4": c.alias_of(3, 4)[0], "7_at_10": c.alias_of(7, 10)[0], "2_at_10": c.alias_of(2, 10)[0]},
        "dtfs_pulse_3_of_8": [float(v) for v in np.abs(np.fft.fft(pulse) / 8)],
        "transform": {
            "f": [0.0, 0.3, 1.1],
            "rect_w2_shift": _transform({**RECT, "width": 2.0, "shift": 0.5}, [0.0, 0.3, 1.1]),
            "exp_a2": _transform({**EXP, "width": 0.5}, [0.0, 0.3, 1.1]),
        },
        "filters": {
            "f": [0.2, 0.9, 1.5],
            "lowpass_rect": _filter("lowpass", "rect", [0.2, 0.9, 1.5]),
            "lowpass_hamming": _filter("lowpass", "hamming", [0.2, 0.9, 1.5]),
        },
        "extent_exp_2t": list(c.expr_extent("exp(-2t)*u(t)")[0]),
        "typed": typed_cases(),
    }


if __name__ == "__main__":
    print(json.dumps(cases(), indent=2))
