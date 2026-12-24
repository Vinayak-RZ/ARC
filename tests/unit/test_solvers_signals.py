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