"""DC-DC converters: the formulas are "verified" only where following the circuit through time agrees."""

from __future__ import annotations

import pytest

from electrical_engineer.engines import converter_steps
from electrical_engineer.studio_kernel import simulators

SMALL = {"vin": 12, "duty": 0.4, "l_h": 5e-6, "c_f": 5e-6, "fs_hz": 5e3, "r_ohm": 1}


def _run(topology: str, **values):
    out = simulators.run("dcdc", {"topology": topology, "skip_svg": True, **values})
    assert out["ok"], out
    return out


@pytest.mark.parametrize(("topology", "volts"), [("buck", 4.8), ("boost", 20), ("buck-boost", -8)])
@pytest.mark.parametrize("r_ohm", [10, 200])  # the inductor current never stops, and stops
def test_ordinary_converters_are_verified(topology, volts, r_ohm) -> None:
    out = _run(topology, r_ohm=r_ohm)
    assert out["status"] == "verified" and "reason" not in out
    if r_ohm == 10:
        assert out["ccm"] and out["vo_v"] == pytest.approx(volts)
    else:
        assert not out["ccm"]


def test_a_capacitor_too_small_for_the_formulas_is_unchecked() -> None:
    out = _run("buck", **SMALL)
    assert out["status"] == "unchecked" and "capacitor" in out["reason"]
    found = converter_steps.steady_state("buck", vin=12, duty=0.4, l_h=5e-6, c_f=5e-6, fs_hz=5e3, r_ohm=1, guess=(1, 1))
    # The same circuit from rest in many tiny steps. The formulas say 9.6 V and 216 V of ripple.
    steps, dt = 8000, 1 / 5e3 / 8000
    i = v = 0.0
    for _ in range(8):
        seen = []
        for k in range(steps):
            across = (12 if k < 0.4 * steps else 0) - v
            i = max(i + across / 5e-6 * dt, 0.0)
            v += (i - v) / 5e-6 * dt
            seen.append(v)
    assert found["vo_v"] == pytest.approx(sum(seen) / steps, rel=0.01)
    assert found["delta_vo_v"] == pytest.approx(max(seen) - min(seen), rel=0.01)


@pytest.mark.parametrize("topology", ["boost", "buck-boost"])
def test_ripple_when_the_diode_current_falls_below_the_load_current(topology) -> None:
    # Lowest inductor current 0.06 A (boost) or 0.09 A, load current 0.24 A or 0.26 A: io*d/(C*fs) is too small here.
    values = {"vin": 12, "duty": 0.3, "l_h": 1.3e-4, "c_f": 1e-4, "fs_hz": 5e4, "r_ohm": 72 if topology == "boost" else 20}
    out = _run(topology, **values)
    io = abs(out["vo_v"]) / values["r_ohm"]
    assert out["ccm"] and io / 0.7 - out["delta_il_a"] / 2 < io
    assert out["delta_vo_v"] > 1.05 * io * 0.3 / (1e-4 * 5e4)
    assert out["status"] == "verified"


def test_a_wrong_formula_is_not_verified(monkeypatch) -> None:
    right = converter_steps.steady_state

    def other(*args, **kwargs):
        return {**right(*args, **kwargs), "vo_v": 5.0}

    monkeypatch.setattr(converter_steps, "steady_state", other)
    assert _run("buck")["status"] == "unchecked"
