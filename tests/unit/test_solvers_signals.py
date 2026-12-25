from __future__ import annotations

import math

import numpy as np
import pytest

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2


def _solve(sid: str, **kw):
    return solve_ee_v2({"solver": sid, **kw})


def test_fourier_square_c1() -> None:
    out = _solve("fourier_series_std", waveform="square", amplitude=1, f0_hz=50)
    assert out["value"] == pytest.approx(4.0 / math.pi, rel=1e-3)


_WAVES = {
    "square": lambda wt: np.sign(np.sin(wt)),
    "triangle": lambda wt: (2 / np.pi) * np.arcsin(np.sin(wt)),
    "sawtooth": lambda wt: 2 * ((wt / (2 * np.pi) + 0.5) % 1.0) - 1,
    "half_rect_sine": lambda wt: np.maximum(np.sin(wt), 0.0),
    "full_rect_sine": lambda wt: np.abs(np.sin(wt)),
}


@pytest.mark.parametrize("waveform", sorted(_WAVES))
def test_fourier_series_matches_numeric_integration(waveform: str) -> None:
    from electrical_engineer.engines.solvers.signals import fourier_series_std

    amp = 2.0
    wt = 2 * np.pi * (np.arange(1 << 16) + 0.5) / (1 << 16)
    x = amp * _WAVES[waveform](wt)
    out = fourier_series_std(waveform, amp, 50.0, 8)
    assert out["a0"] == pytest.approx(x.mean(), abs=1e-6)
    for h in out["harmonics"]:
        n = int(h["n"])
        assert h["an"] == pytest.approx(2 * np.mean(x * np.cos(n * wt)), abs=1e-6), f"a{n}"
        assert h["bn"] == pytest.approx(2 * np.mean(x * np.sin(n * wt)), abs=1e-6), f"b{n}"


def test_dt_convolution_sum() -> None:
    out = _solve("dt_convolution", x=[1, 2, 3], h=[1, 1])
    assert out["value"] == pytest.approx(12.0, rel=1e-9)
    assert out["result"]["y"] == pytest.approx([1, 3, 5, 3], rel=1e-9)


def test_dft_dominant_50hz() -> None:
    fs = 1000.0
    n = 1000
    t = np.arange(n) / fs
    samples = np.sin(2 * np.pi * 50 * t).tolist()
    out = _solve("dft_spectrum", samples=samples, fs_hz=fs)
    assert out["value"] == pytest.approx(50.0, abs=0.5)


def test_sampling_alias() -> None:
    out = _solve("sampling_alias", f_signal_hz=70, fs_hz=100)
    assert out["value"] == pytest.approx(30.0, rel=1e-9)
    assert out["result"]["nyquist_ok"] is False


def test_laplace_inverse_refuses_improper() -> None:
    with pytest.raises(ValueError, match="CD-LAPLACE-IMPROPER"):
        _solve("laplace_inverse_pf", num=[1, 0, 0], den=[1, 1], t_eval=1.0)


def test_laplace_inverse_impulse_is_not_added_to_f_t() -> None:
    # s/(s+1) = 1 - 1/(s+1): f(t) = delta(t) - exp(-t)
    out = _solve("laplace_inverse_pf", num=[1, 0], den=[1, 1], t_eval=1.0)
    assert out["value"] == pytest.approx(-math.exp(-1.0))
    assert out["result"]["direct_terms"] == pytest.approx([1.0])


def test_laplace_inverse_pf() -> None:
    out = _solve("laplace_inverse_pf", num=[1], den=[1, 3, 2], t_eval=1.0)
    expected = math.exp(-1) - math.exp(-2)
    assert out["value"] == pytest.approx(expected, rel=1e-4)

# --- Quadrature checks used by the Signals Studio (closed-form goldens) ---


@pytest.mark.parametrize("t", [-1.5, -0.5, 0.0, 0.3, 1.0, 2.5])
def test_rect_conv_rect_is_a_triangle(t: float) -> None:
    out = _solve("ct_convolution_at", x={"shape": "rect"}, h={"shape": "rect"}, t_eval=t)
    assert out["value"] == pytest.approx(max(0.0, 1 - abs(t)), abs=1e-12)


@pytest.mark.parametrize("t", [0.2, 1.0, 3.0])
def test_exp_conv_exp(t: float) -> None:
    # e^(−t)u(t) * e^(−2t)u(t) = (e^(−t) − e^(−2t))u(t); width 0.5 makes the second e^(−2t).
    out = _solve("ct_convolution_at", x={"shape": "exp"}, h={"shape": "exp", "width": 0.5}, t_eval=t)
    assert out["value"] == pytest.approx(math.exp(-t) - math.exp(-2 * t), rel=1e-9)


def test_gaussian_conv_gaussian_widens_by_root_two() -> None:
    # e^(−πt²) * e^(−πt²) = (1/√2)·e^(−πt²/2)
    for t in (0.0, 0.7):
        out = _solve("ct_convolution_at", x={"shape": "gaussian"}, h={"shape": "gaussian"}, t_eval=t)
        assert out["value"] == pytest.approx(math.exp(-math.pi * t * t / 2) / math.sqrt(2), rel=1e-9)


def test_shifted_reversed_signals_follow_the_studio_model() -> None:
    # x(t) = 2·rect((t − 1)/2), h(t) = e^(t)u(−t) (reversed exp): y(t) = ∫x(τ)h(t − τ)dτ at t = 0.
    out = _solve("ct_convolution_at", x={"shape": "rect", "amp": 2, "width": 2, "shift": 1}, h={"shape": "exp", "reverse": True}, t_eval=0.0)
    assert out["value"] == pytest.approx(2 * (1 - math.exp(-2)), rel=1e-9)


@pytest.mark.parametrize("f", [0.0, 0.25, 1.3])
def test_exp_transform_pair(f: float) -> None:
    # e^(−at)u(t) ↔ 1/(a + j2πf), a = 2 (width 0.5)
    res = _solve("ct_transform_at", signal={"shape": "exp", "width": 0.5}, f_hz=f)["result"]
    want = 1 / complex(2, 2 * math.pi * f)
    assert complex(res["X_re"], res["X_im"]) == pytest.approx(want, rel=1e-8)
    assert res["energy"] == pytest.approx(0.25, rel=1e-9)


def test_rect_transform_and_modulation() -> None:
    res = _solve("ct_transform_at", signal={"shape": "rect", "width": 2}, f_hz=0.3)["result"]
    assert res["X_mag"] == pytest.approx(abs(2 * math.sin(math.pi * 0.6) / (math.pi * 0.6)), rel=1e-9)
    # rect(t/4)·cos(2π f_c t) at f = 0: (S(−f_c) + S(f_c))/2 = 4·sinc(4 f_c)
    fc = 10 / (2 * math.pi)
    res = _solve("ct_transform_at", signal={"shape": "rect", "width": 4}, modulate=1, fc_hz=fc)["result"]
    assert res["X_re"] == pytest.approx(4 * math.sin(4 * math.pi * fc) / (4 * math.pi * fc), rel=1e-8)


def test_quadrature_refuses_shapes_the_studio_cuts() -> None:
    with pytest.raises(ValueError, match="no quadrature check"):
        _solve("ct_convolution_at", x={"shape": "sinc"}, h={"shape": "rect"}, t_eval=0)


def test_long_window_filter_approaches_ideal() -> None:
    short = _solve("windowed_filter_response", kind="lowpass", W=1, delay=4, length=8, taper="hamming")["result"]
    long_ = _solve("windowed_filter_response", kind="lowpass", W=1, delay=20, length=40, taper="hamming")["result"]
    assert long_["ripple"] < short["ripple"] < 0.01 and long_["stop_peak"] < short["stop_peak"]
    assert short["causal"] is True
    # A rectangular cut rings: Gibbs keeps about 9% overshoot however long the window.
    rect = _solve("windowed_filter_response", kind="lowpass", W=1, delay=0, length=40, taper="rect")["result"]
    assert 0.03 < rect["ripple"] < 0.1 and rect["causal"] is False


def test_numeric_fourier_series() -> None:
    sq = _solve("fourier_series_numeric", waveform="custom", amplitude=1, period_s=1, expr="u(t) - 2u(t-0.5)")["result"]
    # 1 on [0, ½), −1 on [½, 1): a₀ = 0, |c₁| = 4/π
    assert sq["a0"] == pytest.approx(0, abs=1e-9) and sq["c1"] == pytest.approx(4 / math.pi, rel=1e-6)
    pt = _solve("fourier_series_numeric", waveform="pulse_train", amplitude=2, period_s=1, duty=0.25)["result"]
    assert pt["a0"] == pytest.approx(0.5) and pt["c1"] == pytest.approx(4 / math.pi * math.sin(math.pi / 4))


# --- Practical analog filters (scipy.signal design; closed-form goldens) ---


@pytest.mark.parametrize("order", [1, 2, 3, 4, 6, 8])
def test_butterworth_is_3db_down_at_cutoff_with_textbook_dc_delay(order: int) -> None:
    res = _solve("analog_filter_response", design="butterworth", kind="lowpass", W=2.0, order=order)["result"]
    assert res["gain_db"] == pytest.approx(-10 * math.log10(2), abs=1e-9)
    # τ(0) = 1 / (ω_c sin(π / 2N))
    assert res["group_delay_s"] == pytest.approx(1 / (2 * math.pi * 2.0 * math.sin(math.pi / (2 * order))), rel=1e-6)


@pytest.mark.parametrize(("order", "ripple"), [(3, 0.5), (4, 1.0), (5, 3.0)])
def test_chebyshev_is_down_by_the_ripple_at_its_edge(order: int, ripple: float) -> None:
    res = _solve("analog_filter_response", design="chebyshev1", kind="lowpass", W=1.0, order=order, ripple_db=ripple)["result"]
    assert res["gain_db"] == pytest.approx(-ripple, abs=1e-9)


def test_butterworth_bandpass_edges_and_highpass() -> None:
    bp = _solve("analog_filter_response", design="butterworth", kind="bandpass", W=1.0, f0=3.0, order=3)["result"]
    assert bp["f_ref_hz"] == 4.0 and bp["gain_db"] == pytest.approx(-3.0103, abs=1e-4)
    hp = _solve("analog_filter_response", design="butterworth", kind="highpass", W=1.0, order=2)["result"]
    assert hp["gain_db"] == pytest.approx(-3.0103, abs=1e-4)


def test_rc_cutoff_delay_and_step_output() -> None:
    # R = 1 kΩ, C = 100 µF: f_c = 1/(2πRC), τ(0) = RC; a 2 s pulse: peak 1 − e^(−2/RC), ∫y² closed form
    RC = 0.1
    res = _solve(
        "analog_filter_response", design="rc", kind="lowpass", W=1.0, by="parts", R_ohm=1000, C_farad=1e-4,
        expr="u(t)-u(t-2)",
    )["result"]
    assert res["f3db_hz"] == pytest.approx(1 / (2 * math.pi * RC), rel=1e-10)
    assert res["group_delay_s"] == pytest.approx(RC, rel=1e-8)
    assert res["y_peak"] == pytest.approx(1 - math.exp(-2 / RC), rel=1e-6)
    a = 1 - math.exp(-2 / RC)
    # ∫₀² (1 − e^(−t/RC))² dt + ∫ (a e^(−t/RC))² dt over the tail
    rise = 2 - 2 * RC * (1 - math.exp(-2 / RC)) + RC / 2 * (1 - math.exp(-4 / RC))
    tail = a * a * RC / 2 * (1 - math.exp(-8 / RC))
    assert res["y_energy"] == pytest.approx(rise + tail, rel=1e-5)


@pytest.mark.parametrize("kind", ["lowpass", "highpass", "bandpass"])
def test_rlc_resonance_and_peak_gain(kind: str) -> None:
    # L = 1 H, C = 10 mF, R = 5 Ω: ω₀ = 10 rad/s, Q = √(L/C)/R = 2
    res = _solve("analog_filter_response", design="rlc", kind=kind, W=1.0, by="parts", R_ohm=5, L_henry=1, C_farad=0.01)["result"]
    assert res["f_res_hz"] == pytest.approx(10 / (2 * math.pi), rel=1e-10)
    want = 0.0 if kind == "bandpass" else 20 * math.log10(2)  # |H(jω₀)| = Q for low- and high-pass
    assert res["gain_db"] == pytest.approx(want, abs=1e-9)
    if kind == "lowpass":
        assert res["group_delay_s"] == pytest.approx(1 / (2 * 10), rel=1e-6)  # τ(0) = 1/(Q ω₀)


def test_analog_filter_refuses_an_rc_bandpass() -> None:
    with pytest.raises(ValueError, match="no band-pass"):
        _solve("analog_filter_response", design="rc", kind="bandpass", W=1.0)


def test_laplace_inverse_pf_repeated_pole() -> None:
    # 1/(s+1)² ↔ t·e^(−t)
    out = _solve("laplace_inverse_pf", num=[1], den=[1, 2, 1], t_eval=2.0)
    assert out["value"] == pytest.approx(2 * math.exp(-2), rel=1e-6)
    # 1/(s³(s+1))... step of 1/(s(s+1)): t − 1 + e^(−t)
    out = _solve("laplace_inverse_pf", num=[1], den=[1, 1, 0, 0], t_eval=1.5)
    assert out["value"] == pytest.approx(1.5 - 1 + math.exp(-1.5), rel=1e-6)


def test_rational_tf_closed_form() -> None:
    # (s+1)/(s²+2s+5): H(0) = 1/5, residues ½ ± …, |H(j2)| = |1+2j|/|1+4j|
    r = _solve("rational_tf", num=[1, 1], den=[1, 2, 5], w=2.0)["result"]
    assert r["dc_gain"] == pytest.approx(0.2)
    assert r["mag_db"] == pytest.approx(20 * math.log10(math.sqrt(5) / math.sqrt(17)))
    assert r["phase_deg"] == pytest.approx(math.degrees(math.atan(2) - math.atan(4)))
    assert r["stable"] is True and r["final_value"] == pytest.approx(0.2)
    assert r["residue_mags"] == pytest.approx([0.5, 0.5])
    # 10/(s(s+2)): residues 5 and −5; not stable (pole at 0)
    r = _solve("rational_tf", num=[10], den=[1, 2, 0], w=1.0)["result"]
    assert r["residue_mags"] == pytest.approx([5.0, 5.0]) and r["stable"] is False and math.isinf(r["dc_gain"])


def test_laplace_transform_at_library_pairs() -> None:
    # L{e^(−t)} = 1/(s+1); L{cos 2t} = s/(s²+4); L{t²e^(−3t)} = 2/(s+3)³
    assert _solve("laplace_transform_at", expr="exp(-t)*u(t)", s0=1.0)["value"] == pytest.approx(0.5, rel=1e-8)
    assert _solve("laplace_transform_at", expr="cos(2t)*u(t)", s0=1.0)["value"] == pytest.approx(0.2, rel=1e-8)
    assert _solve("laplace_transform_at", expr="t^2*exp(-3t)", s0=1.0)["value"] == pytest.approx(2 / 64, rel=1e-8)


def test_laplace_response_at_convolution() -> None:
    # 1/(s+2) with x = e^(−t)u(t): y = e^(−t) − e^(−2t)
    out = _solve("laplace_response_at", num=[1], den=[1, 2], expr="exp(-t)*u(t)", t_eval=1.0)
    assert out["value"] == pytest.approx(math.exp(-1) - math.exp(-2), rel=1e-8)
    # 1/(s+1) with x = rect(t − 1): y(1.5) = 1 − e^(−1)
    out = _solve("laplace_response_at", num=[1], den=[1, 1], expr="rect(t-1)", t_eval=1.5)
    assert out["value"] == pytest.approx(1 - math.exp(-1), rel=1e-8)
    # biproper (s+3)/(s+1) = 1 + 2/(s+1) with a unit step: y = 3 − 2e^(−t)
    out = _solve("laplace_response_at", num=[1, 3], den=[1, 1], expr="u(t)", t_eval=1.0)
    assert out["value"] == pytest.approx(3 - 2 * math.exp(-1), rel=1e-8)


def test_sampling_alias_tones() -> None:
    r = _solve("sampling_alias_tones", f_hz=[1, 3, 7], fs_hz=10)["result"]
    assert r["aliases"] == pytest.approx([1, 3, 3]) and r["nyquist_ok"] is False and r["f_max_hz"] == 7
