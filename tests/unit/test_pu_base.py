from __future__ import annotations

import pytest

from electrical_engineer.engines.pu_base import aggregate_fault_impedance, impedance_pu_on_new_base


def test_impedance_base_change_50_to_100_mva() -> None:
    x50 = 0.15j
    x100 = impedance_pu_on_new_base(x50, s_old_mva=50, s_new_mva=100, v_old_kv=13.8, v_new_kv=13.8)
    # Via ohms: X = 0.15 * 13.8^2/50 = 0.571320 ohm; on 100 MVA Zb = 13.8^2/100 = 1.9044 ohm.
    assert abs(x100 - 1j * (0.15 * 13.8**2 / 50) / (13.8**2 / 100)) < 1e-12
    assert abs(x100 - 0.3j) < 1e-12


def test_impedance_base_change_voltage() -> None:
    # 0.1 pu on 12 kV is 0.1 * 144/100 = 0.144 ohm; on 11 kV Zb = 1.21 ohm -> 0.119008 pu.
    z = impedance_pu_on_new_base(0.1j, s_old_mva=100, s_new_mva=100, v_old_kv=12, v_new_kv=11)
    assert abs(z - 0.119008264j) < 1e-8


def test_aggregate_includes_gen_and_xfmr() -> None:
    out = aggregate_fault_impedance(
        [
            {"id": "gen", "z_pu": 0.2j, "s_base_mva": 50, "sequence": "1"},
            {"id": "xf", "z_pu": 0.1j, "s_base_mva": 100, "sequence": "1"},
        ],
        s_system_mva=100,
        v_system_kv=13.8,
    )
    # gen 0.2 pu on 50 MVA is 0.4 pu on 100 MVA, plus 0.1 pu transformer
    assert abs(out["z1_pu"] - (0.4j + 0.1j)) < 1e-9
    assert len(out["table"]) == 2


def test_no_elements_is_not_a_zero_impedance() -> None:
    with pytest.raises(ValueError, match="element"):
        aggregate_fault_impedance([], s_system_mva=100, v_system_kv=13.8)
