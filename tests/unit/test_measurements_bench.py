"""The Measurements studio: one solver for the bridges, checked by the circuit solver."""

from __future__ import annotations

import pytest

from electrical_engineer.studio_kernel import simulators


def _run(kind: str, studio: str = "bridge", **params):
    out = simulators.run(studio, {"kind": kind, "skip_svg": True, **params})
    assert out["ok"], out
    return out


def test_hay_reference_numbers() -> None:
    # w = 1000 rad/s, R4 = 500 in series with 1 uF, R2 = R3 = 1k: 400 ohm and 0.8 H.
    out = _run("hay", r2=1000, r3=1000, r4=500, c3=1e-6, f_hz=1000 / (2 * 3.141592653589793))
    assert (out["rx_ohm"], out["unknown"]) == (pytest.approx(400), pytest.approx(0.8))
    assert out["status"] == "verified"


def test_wheatstone_off_balance_reference() -> None:
    # 10 V, three arms of 100 ohm and one of 110: 0.238 V across the detector.
    out = _run("wheatstone", r2=100, r3=100, r4=100, r_x=110, v_supply=10)
    assert out["detector"]["volts"] == pytest.approx(0.238, abs=1e-3)


@pytest.mark.parametrize(
    ("kind", "knobs", "part"),
    [
        ("wheatstone", {"r2": 100, "r3": 235, "r4": 100}, {"r_x": 235}),
        ("kelvin", {"r2": 0.01, "r3": 100, "r4": 1000}, {"r_x": 0.001}),
        ("maxwell", {"r2": 100, "r3": 1000, "r4": 2000, "c3": 2e-6}, {"r_x": 50, "l_x": 0.2}),
        ("schering", {"r2": 1000, "r4": 100, "c3": 1e-7, "c4": 2e-7}, {"r_x": 2000, "c_x": 1e-8}),
    ],
)
def test_the_detector_reads_nothing_at_balance(kind, knobs, part) -> None:
    assert _run(kind, **knobs, **part)["detector"]["fraction"] < 1e-9
    assert _run(kind, **{**knobs, "r4": knobs["r4"] * 1.3}, **part)["detector"]["fraction"] > 1e-4


@pytest.mark.parametrize("kind", ["ammeter_shunt", "voltmeter_multiplier"])
def test_meter_range_is_checked_by_the_circuit_solver(kind) -> None:
    assert _run(kind, studio="meter", rm=100, im_fs=0.001, i_range=5, v_range=300)["status"] == "verified"
