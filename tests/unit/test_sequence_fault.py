"""Sequence fault analysis vs hand / phase constraints."""

from __future__ import annotations

import numpy as np
import pytest

from electrical_engineer.engines.sequence_fault import analyze_sequence_fault


def test_lg_gold_magnitude() -> None:
    r = analyze_sequence_fault(fault_type="LG", z1_pu=0.1, z2_pu=0.1, z0_pu=0.3)
    assert r["value"] == pytest.approx(6.0, rel=1e-6)
    assert r["verified"] is True


def test_llg_bc_not_double_i1() -> None:
    z = 0.2j
    r = analyze_sequence_fault(fault_type="LLG", faulted_phases=("b", "c"), v_prefault_pu=1, z1_pu=z, z2_pu=z, z0_pu=z)
    i1 = r["I1_pu"]["mag_pu"]
    ia = r["I_phase_pu"]["a"]["mag_pu"]
    assert ia != pytest.approx(2.0 * i1, rel=0.02)
    assert r["verified"] is True


def test_three_phase_balanced_currents() -> None:
    z1 = 0.05 + 0.2j
    r = analyze_sequence_fault(fault_type="3PH", z1_pu=z1, z2_pu=z1, z0_pu=z1)
    i1 = r["I1_pu"]["mag_pu"]
    assert i1 == pytest.approx(1.0 / abs(z1), rel=1e-5)
    ia = r["I_phase_pu"]["a"]["mag_pu"]
    assert ia == pytest.approx(i1, rel=1e-5)
    # abc sequence: phase b lags a by 120 deg (240 mod 360)
    ang_diff = r["I_phase_pu"]["b"]["angle_deg"] - r["I_phase_pu"]["a"]["angle_deg"]
    assert ang_diff % 360.0 == pytest.approx(240.0)


def test_phase_rotation_slg_on_b() -> None:
    ra = analyze_sequence_fault(fault_type="SLG", faulted_phases=("a",), z1_pu=0.1, z2_pu=0.1, z0_pu=0.3)
    rb = analyze_sequence_fault(fault_type="SLG", faulted_phases=("b",), z1_pu=0.1, z2_pu=0.1, z0_pu=0.3)
    assert ra["value"] == pytest.approx(rb["value"], rel=1e-6)
    assert rb["I_phase_pu"]["b"]["mag_pu"] == pytest.approx(ra["I_phase_pu"]["a"]["mag_pu"], rel=1e-5)


def _phase_domain_currents(ft: str, phases: str, z1, z2, z0, zf) -> np.ndarray:
    """Independent reference: solve V = E - Zabc I with the fault conditions, no sequence network."""
    a = np.exp(2j * np.pi / 3)
    t = np.array([[1, 1, 1], [1, a * a, a], [1, a, a * a]])
    zabc = t @ np.diag([z0, z1, z2]) @ np.linalg.inv(t)
    m = np.zeros((6, 6), complex)
    m[:3, :3], m[:3, 3:] = zabc, np.eye(3)
    rhs = np.array([1, a * a, a, 0, 0, 0])
    ix = ["abc".index(p) for p in phases]
    k = 3
    for q in {0, 1, 2} - set(ix):  # healthy phases carry no fault current
        m[k, q] = 1
        k += 1
    if ft == "LL":  # Ip + Iq = 0, Vp - Vq = Zf Ip
        p, q = ix
        m[k, p] = m[k, q] = 1
        m[k + 1, 3 + p], m[k + 1, 3 + q], m[k + 1, p] = 1, -1, -zf
    else:  # LLG shares Zf to ground; SLG and 3PH have it in each phase
        for p in ix:
            m[k, 3 + p] = 1
            for q in ix if ft == "LLG" else [p]:
                m[k, q] = -zf
            k += 1
    return np.linalg.solve(m, rhs)[:3]


@pytest.mark.parametrize("zf", [0j, 0.1 + 0.02j])
@pytest.mark.parametrize(
    ("ft", "phases"),
    [("SLG", "a"), ("SLG", "c"), ("LL", "ab"), ("LL", "bc"), ("LL", "ac"), ("LLG", "ab"), ("LLG", "bc"), ("LLG", "ac"), ("3PH", "abc")],
)
def test_phase_currents_match_phase_domain_solve(ft: str, phases: str, zf: complex) -> None:
    z1, z2, z0 = 0.01 + 0.1j, 0.02 + 0.12j, 0.03 + 0.05j
    r = analyze_sequence_fault(fault_type=ft, faulted_phases=tuple(phases), z1_pu=z1, z2_pu=z2, z0_pu=z0, zf_pu=zf)
    got = [r["I_phase_pu"][p]["mag_pu"] * np.exp(1j * np.radians(r["I_phase_pu"][p]["angle_deg"])) for p in "abc"]
    np.testing.assert_allclose(got, _phase_domain_currents(ft, phases, z1, z2, z0, zf), atol=1e-9)
    assert r["verified"] is True


def test_fault_magnitudes_by_hand() -> None:
    z = {"z1_pu": 0.1j, "z2_pu": 0.1j, "z0_pu": 0.05j}
    # 1/|0.1 + j0.1|
    assert analyze_sequence_fault(fault_type="3PH", zf_pu=0.1, **z)["value"] == pytest.approx(7.0710678)
    # sqrt3/|j0.2 + 0.1|
    assert analyze_sequence_fault(fault_type="LL", zf_pu=0.1, **z)["value"] == pytest.approx(7.7459667)
    # I1 = -j7.5, I2 = j2.5, I0 = j5 -> |Ib| = |j7.5 - 8.6603| = 11.4564
    assert analyze_sequence_fault(fault_type="LLG", **z)["value"] == pytest.approx(11.4564392)


def test_zero_loop_impedance_is_rejected() -> None:
    with pytest.raises(ValueError, match="zero"):
        analyze_sequence_fault(fault_type="3PH", z1_pu=0j, z2_pu=0.1j, z0_pu=0.1j)
