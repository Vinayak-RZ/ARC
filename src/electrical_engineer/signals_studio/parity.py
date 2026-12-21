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
from electrical_engineer.signals_studio import sdomain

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


H_CASES = ["(s+1)/(s^2+2s+5)", "10/(s(s+2))", "5/((s+1)(s+3))", "1/(s+1)^2", "(s-1)/(s^3+3s^2+3s+1)"]
X_CASES = ["exp(-t)*u(t)", "u(t)", "t*u(t)", "cos(2t)*u(t)", "exp(-t)*sin(2t)*u(t)", "t^2*exp(-3t)", "1-exp(-2t)", "3cos(2t+1)"]
BW_CASES = ["sinc(4t)", "cos(2*pi*3t)+0.5*sin(2*pi*5t)", "sinc(2t)^2*cos(2*pi*10t)", "exp(-abs(t))", "rect(t)"]


def _h_case(text: str) -> dict[str, Any]:
    h = sdomain.parse_h(text)
    terms, direct = sdomain.pfe(h["num"], h["poles"])
    return {
        "num": h["num"],
        "den": h["den"],
        "gain": h["gain"],
        "poles": sorted([[z.real, z.imag] for z in h["poles"]]),
        "residue_mags": sorted((abs(cc) for _, _, cc in terms), reverse=True),
        "direct": direct,
        "h1": float(sdomain.pfe_at(terms, np.array([1.0]))[0]),
    }


def _y_case(H: str, x: str, t: float) -> float:
    p = {**c.DEFAULTS["laplace"], "input": "typed", "x": x}
    h = sdomain.parse_h(H)
    sysy = c.response_system(p, h["num"], h["poles"])
    if sysy["exact"]:
        return float(sdomain.pfe_at(sysy["terms"], np.array([t]))[0])
    return c.convolve_at(sysy["terms"], sysy["direct"], c._vectorize(x), t)


def _typed_sampling(expr: str, fs: float, recon: str = "ideal", anti_alias: bool = False) -> dict[str, float]:
    a = c.typed_sampling({**c.DEFAULTS["sampling"], "mode": "typed", "expr": expr, "fs": fs, "recon": recon, "anti_alias": anti_alias})
    return {"band": a["band"], "err": a["err"]}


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
        "typed_h": {h: _h_case(h) for h in H_CASES},
        "laplace_of": {x: {k: v for k, v in sdomain.laplace_of(x).items() if k in ("num", "den")} for x in X_CASES},
        "response": {
            "exp_into_1_over_s2": _y_case("1/(s+2)", "exp(-t)*u(t)", 1.0),
            "cos2t_into_1_over_s1": _y_case("1/(s+1)", "cos(2t)*u(t)", 2.0),
            "rect_into_1_over_s1": _y_case("1/(s+1)", "rect(t-1)", 1.5),
        },
        "bandwidth": {x: sdomain.bandwidth_of(x).get("B") for x in BW_CASES},
        "typed_sampling": {
            "exp_abs_4": _typed_sampling("exp(-abs(t))", 4.0),
            "sinc2_2t_3": _typed_sampling("sinc(2t)^2", 3.0),
            "exp_abs_4_zoh_aa": _typed_sampling("exp(-abs(t))", 4.0, "zoh", True),
        },
        "tones": {
            "err_1_3_at_4": c.tones_sampling({**c.DEFAULTS["sampling"], "mode": "tones", "fs": 4.0})["err"],
            "err_1_3_at_10_foh": c.tones_sampling({**c.DEFAULTS["sampling"], "mode": "tones", "fs": 10.0, "recon": "foh"})["err"],
        },
    }


if __name__ == "__main__":
    print(json.dumps(cases(), indent=2))
