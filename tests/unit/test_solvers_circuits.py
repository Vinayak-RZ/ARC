from __future__ import annotations

import pytest

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2


def _solve(sid: str, **kw):
    return solve_ee_v2({"solver": sid, **kw})


def test_thevenin_divider() -> None:
    netlist = "V1 1 0 DC 10\nR1 1 2 1000\nR2 2 0 1000"
    out = _solve("thevenin_dc", netlist=netlist, port_a="2", port_b="0")
    assert out["value"] == pytest.approx(5.0, rel=1e-9)
    assert out["result"]["Rth_ohm"] == pytest.approx(500.0, rel=1e-9)


def test_max_power_transfer() -> None:
    out = _solve("max_power_transfer", vth_rms=10, rth=50)
    assert out["value"] == pytest.approx(0.5, rel=1e-9)


def test_two_port_z_to_y() -> None:
    out = _solve("two_port_convert", from_set="z", to_set="y", m=[[10, 5], [5, 20]])
    assert out["value"] == pytest.approx(20.0 / 175.0, rel=1e-4)


def test_resonance_series() -> None:
    out = _solve("resonance", r=10, l=0.01, c=1e-6, config="series")
    assert out["value"] == pytest.approx(1591.55, rel=1e-3)


def test_two_port_abcd_to_z_keeps_port_order() -> None:
    # V1 = A V2 + B I2', I1 = C V2 + D I2'. Port 2 open: z11 = V1/I1 = A/C, z21 = 1/C.
    # Port 1 open: z22 = D/C, z12 = (AD - BC)/C. A T of 5, 3 (shunt), 2 ohm gives z = [[8, 3], [3, 5]].
    z = [[8, 3], [3, 5]]
    abcd = [[8 / 3, 31 / 3], [1 / 3, 5 / 3]]
    out = _solve("two_port_convert", from_set="abcd", to_set="z", m=abcd)["result"]["matrix"]
    for got, want in zip(out, z):
        assert got == pytest.approx(want, rel=1e-9)
    back = _solve("two_port_convert", from_set="z", to_set="abcd", m=z)["result"]["matrix"]
    for got, want in zip(back, abcd):
        assert got == pytest.approx(want, rel=1e-9)
