"""Typed values and typed formulas: what is read, and what is refused with a reason."""

from __future__ import annotations

import math

import numpy as np
import pytest

from electrical_engineer.circuit.engine import formula as f
from electrical_engineer.circuit.values import ValueText, parse_value, show_value


@pytest.mark.parametrize(
    ("typed", "want"),
    [
        ("4k7", 4700), ("4.7k", 4700), ("4.7 kohm", 4700), ("4R7", 4.7), ("2n2", 2.2e-9), ("1u", 1e-6), ("1µF", 1e-6),
        ("1μF", 1e-6), ("10m", 0.01), ("2.2meg", 2.2e6), ("2.2MEG", 2.2e6), ("10MHz", 1e7), ("1MΩ", 1e6), ("0", 0),
        ("-5", -5), ("1e-3", 1e-3), (".5", 0.5), ("100uF", 1e-4), ("1F", 1), ("1f", 1e-15), (3, 3), ("5 V", 5), ("50Hz", 50),
    ],
)  # fmt: skip
def test_what_students_type(typed, want) -> None:
    assert parse_value(typed) == pytest.approx(want, rel=1e-12)


@pytest.mark.parametrize(
    ("typed", "says"),
    [
        ("", "missing"), (None, "missing"), ("abc", "not a value"), ("1M", "million"), ("2M2", "million"), ("1,5k", "point"),
        ("1k k", "not a value"), ("nan", "not a value"), (float("inf"), "not a number"), (True, "not a value"), ("1e999", "too large"),
        ("1k\n.include x", "not a value"),
    ],
)  # fmt: skip
def test_nonsense_is_refused_with_a_reason(typed, says) -> None:
    with pytest.raises(ValueText, match=says):
        parse_value(typed)


def test_values_shown_to_people() -> None:
    assert [show_value(*v) for v in ((4700, "Ω"), (1e-6, "F"), (0, "V"), (999.99999, ""))] == ["4.7 kΩ", "1 µF", "0 V", "1000"]


@pytest.mark.parametrize(
    ("text", "want"),
    [
        ("1+2*3", 7), ("-2^2", -4), ("2^3^2", 512), ("(1+2)*3", 9), ("4k7/2", 2350), ("min(3,2)+max(1,5)", 7), ("2*pi", math.tau),
        ("R*2", 2000), ("if(R>500, 1, 0)", 1), ("limit(9,0,5)", 5), ("1-2-3", -4), ("8/4/2", 1), ("sqrt(16)", 4), ("2**3", 8),
        ("-3+5", 2), ("2*-3", -6),
    ],
)  # fmt: skip
def test_formulas(text, want) -> None:
    assert f.number(text, {"R": 1000.0}.__getitem__) == pytest.approx(want)


@pytest.mark.parametrize(
    "text",
    ["", "1+", "(1", "1)", "foo(1)", "log(10)", "__import__('os')", "a.b", "1 2", "min(1)", "V()", "V(a,b,c)", "x[0]", "'a'",
     "(" * 60 + "1" + ")" * 60, "1+" * 300 + "1", "lambda: 1", "1;2", "sqrt(-1)", "1/0"],
)  # fmt: skip
def test_formulas_that_are_refused(text) -> None:
    with pytest.raises(f.FormulaError):
        f.number(text, lambda n: 1.0)


def test_trace_functions_weigh_by_time() -> None:
    x = np.array([0.0, 1.0, 4.0])
    y = {"a": np.array([0.0, 2.0, 2.0])}

    def go(text: str):
        return f.evaluate(f.parse(text), lambda n: 0.0, lambda kind, name: y[name], x)

    assert go("avg(V(a))") == pytest.approx(7 / 4)
    assert go("integ(V(a))")[-1] == pytest.approx(7)
    assert go("rms(V(a))") == pytest.approx(math.sqrt((4 / 3 + 12) / 4))
    assert go("deriv(V(a))")[0] == pytest.approx(2)
    assert go("V(a)*2 - 1").tolist() == [-1, 3, 3]


def test_formula_as_spice() -> None:
    def spice(text: str, lt: bool = False) -> str:
        return f.to_spice(f.parse(text), lambda n: "7.0", lambda k, *n: f"{k}({','.join(n)})", ltspice=lt)

    assert spice("if(V(a)>2, 5, 0)") == "((V(a)>2.0) ? 5.0 : 0.0)"
    assert spice("if(V(a)>2, 5, 0)", True) == "if((V(a)>2.0),5.0,0.0)"
    assert spice("V(a,b)^2*K") == "((V(a,b)*V(a,b))*7.0)"
    with pytest.raises(f.FormulaError):
        spice("rms(V(a))")
