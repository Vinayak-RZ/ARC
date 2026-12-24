"""Goldens for the model: copy to tests/unit/test_<id>_studio_goldens.py and use textbook values."""

from __future__ import annotations

import math

import pytest

from .compute import compute
from .schema import StudioError

GOLDENS = [
    # (r_ohm, c_farad, tau_s, fc_hz): 1 kΩ, 1 µF -> 1 ms, 159.15 Hz
    (1e3, 1e-6, 1e-3, 159.1549),
    (10e3, 10e-9, 1e-4, 1591.549),
]


@pytest.mark.parametrize(("r", "c", "tau", "fc"), GOLDENS)
def test_rc_goldens(r: float, c: float, tau: float, fc: float) -> None:
    out = compute(r, c)
    assert out["tau_s"] == pytest.approx(tau)
    assert out["fc_hz"] == pytest.approx(fc, rel=1e-5)
    assert math.isclose(out["fc_hz"] * 2 * math.pi * out["tau_s"], 1.0)


def test_bad_values_say_what_to_fix() -> None:
    with pytest.raises(StudioError, match="> 0"):
        compute(-1, 1e-6)
