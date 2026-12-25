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
import math
from typing import Any

import numpy as np

from electrical_engineer.signals_studio import compute as c
from electrical_engineer.signals_studio import exact, sdomain
from electrical_engineer.signals_studio import zdomain as zd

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


def _cplx(zs: list[complex]) -> list[list[float]]:
    return [[z.real, z.imag] for z in zs]


def _zdomain() -> dict[str, Any]:
    two = zd.z_system_from_text("hz", "(1+z^-1)/(1-0.5z^-1+0.06z^-2)")
    res = zd.z_system_from_text("hz", "1/(1-1.2728z^-1+0.81z^-2)")
    b, a = zd.parse_difference("y[n] - 0.9y[n-1] = (x[n] + x[n-1])/2")
    H = zd.freq_z(res["b"], res["a"], math.pi / 4)
    dft = c.dft_model({"expr": "0.8^n*u(n)", "dft_L": 8, "dft_N": 32})
    return {
        "two_poles": {"num": two["num"], "den": two["den"], "b": two["b"], "a": two["a"], "poles": _cplx(zd.roots(two["den"]))},
        "resonator": {"radius": zd.radius(zd.roots(res["den"])), "h": c.impulse_z(res["b"], res["a"], 6), "H_pi_4": [H.real, H.imag]},
        "diff": {"b": b, "a": a},
        "quartic_roots": _cplx(zd.roots([1.0, 2.0, 3.0, 4.0, 5.0])),
        "s_system": {**zd.s_system_from_text("4/(s^2+2s+4)"), "H_j2": [zd.freq_s([4.0], [1.0, 2.0, 4.0], 2.0).real, zd.freq_s([4.0], [1.0, 2.0, 4.0], 2.0).imag]},
        "dft_exp_8_of_32": {"mags": [float(v) for v in dft["mags"][:4]], "k": dft["k"]},
    }


def _lti() -> dict[str, Any]:
    out: dict[str, Any] = {}
    for name, p in {
        "pulse_rc": {"system": "hs", "x": "u(t)-u(t-2)", "hs": "1/(s+1)", "t": 1.0, "w": 1.0},
        "second_order": {"system": "hs", "x": "u(t)", "hs": "4/(s^2+2s+4)", "t": 2.0, "w": 2.0},
        "exp_exp": {"system": "h", "x": "exp(-t)*u(t)", "h": "exp(-2t)*u(t)", "t": 1.0, "w": 1.0},
    }.items():
        md = c.lti_ct_model(p)
        q = math.floor(p["t"] * md["m"] + 0.5)
        X, H = (complex(v[0]) for v in c.lti_spectra(md, np.array([p["w"]])))
        out[name] = {"m": md["m"], "y": float(c.lti_y(md, np.array([q]))[0]), "X": [X.real, X.imag], "H": [H.real, H.imag]}
    dt = c.lti_dt_model({"diff_eq": "y[n] = 0.5y[n-1] + x[n]", "xn": "u(n)", "n1": 10})
    out["diff_step"] = [float(v) for v in dt["y"]]
    return out


ANALOG_F = [0.0, 0.4, 1.0, 2.7]
ANALOG = {
    "butter_lp4": {"design": "butterworth", "type": "lowpass", "order": 4},
    "butter_hp3": {"design": "butterworth", "type": "highpass", "order": 3},
    "butter_bp2": {"design": "butterworth", "type": "bandpass", "order": 2, "f0": 3.0, "W": 1.0},
    "cheby_lp5": {"design": "chebyshev1", "type": "lowpass", "order": 5, "ripple_db": 0.5},
    "cheby_hp4": {"design": "chebyshev1", "type": "highpass", "order": 4, "ripple_db": 2.0},
    "rc_lp_parts": {"design": "rc", "type": "lowpass", "by": "parts", "R_ohm": 1000.0, "C_farad": 159e-6},
    "rlc_bp_q5": {"design": "rlc", "type": "bandpass", "by": "fc", "f0": 3.0, "Q": 5.0},
    "rlc_lp_critical": {"design": "rlc", "type": "lowpass", "by": "fc", "W": 1.0, "Q": 0.5},
}
ANALOG_INPUT = "(u(t)-u(t-2))*(1+0.5*sin(3t))"


def _analog(spec: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.signals_studio.schema import DEFAULTS

    p = {**DEFAULTS["filters"], **spec, "input": ANALOG_INPUT}
    d = c.analog_design(p)
    ts = c.analog_window(d, ANALOG_INPUT)
    y = c.analog_output(d["zeros"], d["poles"], d["gain"], ts, c._vectorize(ANALOG_INPUT)(ts))
    return {
        "mag": [float(v) for v in np.abs(c.zpk_response(d["zeros"], d["poles"], d["gain"], np.array(ANALOG_F)))],
        "gd": [float(v) for v in c.group_delay(d["zeros"], d["poles"], np.array(ANALOG_F))],
        "h": [float(v) for v in c.analog_impulse(d["zeros"], d["poles"], d["gain"], np.array([0.1, 0.5, 1.3]))],
        "f_ref": d["f_ref"],
        "t0": float(ts[0]),
        "t1": float(ts[-1]),
        "y_peak": float(np.max(np.abs(y))),
        "y_energy": c.trapz(ts, y * y),
        "y_at": [float(y[i]) for i in (500, 1500, 3000)],
    }


# Signals that never end, and awkward ones that do (exact.py / exact.js).
FT_CASES = ["u(t)", "u(t-1)", "t*u(t)", "exp(-t)*u(t)", "sin(2t)*u(t)", "exp(-0.02*abs(t))", "tri(t)*cos(3t)", "u(t)-u(t-30)", "ramp(2t-1)*rect(t/4)", "cos(t)"]
DTFT_CASES = ["u(n)", "0.99^n*u(n)", "(-0.8)^n*u(n)", "n*0.5^n*u(n)", "u(n)-u(n-50)", "cos(pi*n/2)*u(n-3)", "delta(n)+delta(n-3)"]
OUT_CASES = ["u(t)", "sin(2*pi*3t)*u(t)", "exp(-0.05t)*u(t)", "t*u(t)", "u(t)-u(t-30)", "cos(2*pi*t)", "t*exp(-2t)*u(t)", "(sin(2*pi*3t)+sin(2*pi*8t))*rect((t-2)/4)"]


def _num(v: float) -> float | str:
    return v if math.isfinite(v) else "inf"


def _out_case(spec: dict[str, Any], x: str) -> dict[str, Any]:
    from electrical_engineer.signals_studio.schema import DEFAULTS

    d = c.analog_design({**DEFAULTS["filters"], **spec})
    y = exact.FilterOutput(d["zeros"], d["poles"], d["gain"], exact.pieces(x))
    return {"peak": _num(y.peak()), "energy": _num(y.energy()), "at": [float(v) for v in y.at([0.3, 1.7, 12.0])]}


def endless_cases() -> dict[str, Any]:
    w, om = 0.7, 1.1
    lti = {}
    for name, p in LTI_ENDLESS.items():
        md = c.lti_ct_model(p)
        X, H = (complex(v[0]) for v in c.lti_spectra(md, np.array([p["w"]])))
        lti[name] = {"y": float(c.lti_y(md, np.array([math.floor(p["t"] * md["m"] + 0.5)]))[0]), "X": abs(X), "H": abs(H)}
    dt = {}
    for x in DTFT_CASES:
        g = c._vectorize(x, "n")
        dt[x] = _cplx([exact.dtft(exact.pieces(x, "n"), lambda n, g=g: float(g(n)), -5, 30, om)])[0]
    return {
        "w": w,
        "omega": om,
        "ft": {x: _cplx([exact.transform(exact.pieces(x), w)])[0] for x in FT_CASES},
        "dtft": dt,
        "lti": lti,
        "out": {name: {x: _out_case(ANALOG[name], x) for x in OUT_CASES} for name in ("butter_bp2", "cheby_hp4", "rc_lp_parts", "rlc_bp_q5", "rlc_lp_critical")},
    }


LTI_ENDLESS = {
    "step_late": {"system": "hs", "x": "u(t)", "hs": "1/(s+1)", "t": 25.0, "w": 0.5},
    "integrator": {"system": "hs", "x": "u(t)", "hs": "1/s", "t": 30.0, "w": 1.0},
    "integrator_far": {"system": "hs", "x": "u(t)", "hs": "1/s", "t": 100.0, "w": 1.0},
    "step_step": {"system": "h", "x": "u(t)", "h": "u(t)", "t": 25.0, "w": 1.0},
    "always_on": {"system": "hs", "x": "cos(t)", "hs": "1/(s+1)", "t": 5.0, "w": 2.0},
    "no_formula": {"system": "h", "x": "gauss(t)", "h": "exp(-0.02t)*u(t)", "t": 10.0, "w": 1.0},
}


def _ideal_out(kind: str, taper: str) -> dict[str, Any]:
    _, _, ty, y = c.ideal_output(kind, 1.0, 3.0, 4.0, 8.0, taper, "u(t)-u(t-2)")
    return {"n": int(y.size), "t0": float(ty[0]), "y_peak": float(np.max(np.abs(y))), "y_energy": c.trapz(ty, y * y)}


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
        "zdomain": _zdomain(),
        "lti": _lti(),
        "analog_f": ANALOG_F,
        "analog": {k: _analog(v) for k, v in ANALOG.items()},
        "ideal_out": {"lowpass_rect": _ideal_out("lowpass", "rect"), "highpass_hamming": _ideal_out("highpass", "hamming")},
        "typed": typed_cases(),
        "endless": endless_cases(),
        "seq_formula": {
            "exp_0_8": list(c.formula_sequence("0.8^n*u(n)", -3, 10)),
            "pulse_5": list(c.formula_sequence("u(n)-u(n-5)", -4, 12)),
            "delta_avg": list(c.formula_sequence("0.5*(delta(n)+delta(n-1))", -2, 6)),
            "zero": list(c.formula_sequence("0*n", 2, 9)),
        },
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
