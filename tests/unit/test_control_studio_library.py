"""Block parameters set to 0 are values, not "unset"."""

import pytest

pytest.importorskip("control")

from electrical_engineer.control_studio.compose import _block_tf
from electrical_engineer.control_studio.library import dc_motor_tf


def test_explicit_zero_parameters_are_used() -> None:
    # K/((Ls+R)(Js+b) + K^2) with L = b = 0: 0.1/(0.01s + 0.01), pole at -1
    motor = dc_motor_tf({"J": 0.01, "b": 0, "K": 0.1, "R": 1, "L": 0})
    assert motor.num[0][0].tolist() == pytest.approx([0.1])
    assert motor.den[0][0].tolist() == pytest.approx([0.01, 0.01])
    assert _block_tf({"type": "gain", "params": {"k": 0}})(1.0) == 0.0
    assert _block_tf({"type": "gain", "params": {}})(1.0) == 1.0
