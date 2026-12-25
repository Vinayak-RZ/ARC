"""Rational G(s) and lead/lag blocks."""

import pytest

from electrical_engineer.control_studio.compose import _block_tf
from electrical_engineer.engines.block_diagram import _parse_tf
from electrical_engineer.studio_kernel.rational import parse_tf_expr, tf_high_first


def test_quadratic_over_quadratic():
    num, den = tf_high_first("(s+2)/(s**2+3*s+2)")
    assert num == pytest.approx([1, 2])
    assert den == pytest.approx([1, 3, 2])


def test_parse_tf_accepts_textbook_string():
    sys = _parse_tf({"tf": "(s+2)/(s**2+3*s+2)"})
    # dc gain (s+2)/(s^2+3s+2) at 0 is 2/2 = 1
    assert float(sys.dcgain()) == pytest.approx(1.0)


def test_lead_block_is_a_transfer_function():
    import control

    sys = _block_tf({"type": "lead", "params": {"alpha": 4.0, "tau": 0.2}})
    expect = control.tf([0.8, 1.0], [0.2, 1.0])
    assert float(sys.dcgain()) == pytest.approx(float(expect.dcgain()))


def test_feedback_transfer_function_is_h():
    from electrical_engineer.control_studio.compose import compose_closed_loop

    diagram = {
        "schema": "arc.control_studio.v1",
        "blocks": [
            {"id": "r", "type": "step", "params": {}},
            {"id": "s", "type": "sum", "params": {"signs": "+-"}},
            {"id": "g", "type": "transfer_function", "params": {"tf": "1/(s+1)"}},
            {"id": "h", "type": "gain", "params": {"k": 2}},
            {"id": "y", "type": "scope", "params": {}},
        ],
        "wires": [
            {"id": "w1", "from": "r:out", "to": "s:in"},
            {"id": "w2", "from": "s:out", "to": "g:in"},
            {"id": "w5", "from": "g:out", "to": "h:in"},
            {"id": "w4", "from": "h:out", "to": "s:feedback"},
            {"id": "w3", "from": "g:out", "to": "y:in"},
        ],
    }
    sys, meta = compose_closed_loop(diagram)
    assert meta["feedback"] == "h"
    # T(0) = G(0) / (1 + H G(0)) = 1 / (1+2) 
    assert float(sys.dcgain()) == pytest.approx(1.0 / 3.0, rel=1e-3)


def test_small_leading_coefficients_are_kept():
    # A real plant with a 1e-7 s time constant: dropping s^2 turned it into a first-order one.
    assert parse_tf_expr("1/(1e-14*s^2+1e-7*s+1)")[1] == [1.0, 1e-7, 1e-14]


def test_minus_inside_an_expression():
    assert parse_tf_expr("1/(s^2-4)") == ([1.0], [-4.0, 0.0, 1.0])
    assert parse_tf_expr("(s-1)/(s+1)") == ([-1.0, 1.0], [1.0, 1.0])
    assert parse_tf_expr("-2/s") == ([-2.0], [0.0, 1.0])
    # Rounding left by terms that cancel is not a coefficient.
    assert parse_tf_expr("(0.1*3*s-0.3*s+1)/(s+1)")[0] == [1.0]
