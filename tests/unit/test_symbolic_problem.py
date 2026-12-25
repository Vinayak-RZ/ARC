"""A ``symbolic`` problem is arithmetic read by Arc's own parser."""

import pytest

from electrical_engineer.nodes.photo import _solve_value


@pytest.mark.parametrize(
    "expr,value",
    [("1/3 + 2*(4-1)", 6 + 1 / 3), ("2**3", 8), ("sqrt(16)*pi", 12.566370614), ("exp(0)", 1), ("-2^2", -4)],
)
def test_arithmetic(expr: str, value: float) -> None:
    assert _solve_value({"kind": "symbolic", "expr": expr}) == pytest.approx(value)


@pytest.mark.parametrize("expr", ["", "t", "x+1", "1/0", "9^9^9^9", "__import__('os')", "().__class__", "(" * 150, "1;2"])
def test_anything_else_has_no_value(expr: str) -> None:
    assert _solve_value({"kind": "symbolic", "expr": expr}) is None


def test_a_question_without_arithmetic_gets_no_number() -> None:
    assert _solve_value({"kind": "symbolic", "query": "convolution of finite sequences"}) is None
