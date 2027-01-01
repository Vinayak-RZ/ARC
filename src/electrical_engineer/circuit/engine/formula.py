"""Formulas a student types: parameters, behavioural sources and expressions over results.

One small parser builds a tree, and the tree is either worked out here or written as SPICE. Nothing
typed is ever run as Python.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from typing import Any

import numpy as np

from electrical_engineer.circuit.values import ValueText, parse_value

MAX_LENGTH = 500
MAX_DEPTH = 40
Tree = tuple[Any, ...]


class FormulaError(ValueError):
    """The formula cannot be used. The message is for the student."""


_TOKEN = re.compile(
    r"\s*(?:(?P<num>(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[A-Za-z\u00b5\u03bc]*\d*)"
    r"|(?P<signal>[VvIiPp]\s*\(\s*(?P<inside>[^()]*)\))"
    r"|(?P<name>[A-Za-z_]\w*)"
    r"|(?P<op>\*\*|<=|>=|==|[-+*/^(),<>]))"
)
_CONSTANTS = {"pi": math.pi}
# name -> how many values it takes
_EVERYWHERE = {
    "abs": 1, "sqrt": 1, "exp": 1, "ln": 1, "log10": 1, "sin": 1, "cos": 1, "tan": 1, "asin": 1, "acos": 1,
    "atan": 1, "sinh": 1, "cosh": 1, "tanh": 1, "min": 2, "max": 2, "pow": 2, "sgn": 1, "floor": 1, "ceil": 1,
    "u": 1, "if": 3, "limit": 3,
}  # fmt: skip
_ON_TRACES = {"db": 1, "phase": 1, "mag": 1, "re": 1, "im": 1, "deriv": 1, "integ": 1, "avg": 1, "rms": 1}
_BINDS = {"<": 1, ">": 1, "<=": 1, ">=": 1, "==": 1, "+": 2, "-": 2, "*": 3, "/": 3, "^": 5}


def _tokens(text: str) -> list[tuple[str, Any]]:
    out: list[tuple[str, Any]] = []
    at = 0
    text = text.rstrip()
    while at < len(text):
        m = _TOKEN.match(text, at)
        if not m:
            raise FormulaError(f"{text[at:].strip()[:20]!r} cannot be read in a formula.")
        at = m.end()
        if m["num"]:
            try:
                out.append(("num", parse_value(m["num"])))
            except ValueText as exc:
                raise FormulaError(str(exc)) from exc
        elif m["signal"]:
            inside = [p.strip() for p in m["inside"].split(",")]
            kind = m["signal"][0].upper()
            if not all(inside) or len(inside) > (2 if kind == "V" else 1):
                raise FormulaError(f"{m['signal'][:30]} is not a signal. Write V(net), V(net, net) or I(part).")
            out.append(("signal", (kind, *inside)))
        elif m["name"]:
            out.append(("name", m["name"]))
        else:
            out.append(("op", "^" if m["op"] == "**" else m["op"]))
    return out


class _Parser:
    def __init__(self, text: str) -> None:
        self.tokens = _tokens(text)
        self.at = 0
        self.depth = 0

    def peek(self) -> tuple[str, Any]:
        return self.tokens[self.at] if self.at < len(self.tokens) else ("end", "")

    def take(self, op: str) -> None:
        if self.peek() != ("op", op):
            raise FormulaError(f"A {op!r} is missing in the formula.")
        self.at += 1

    def expression(self, binds: int = 0) -> Tree:
        self.depth += 1
        if self.depth > MAX_DEPTH:
            raise FormulaError("The formula has too many brackets inside each other.")
        left = self.unary()
        while True:
            kind, op = self.peek()
            if kind != "op" or _BINDS.get(op, 0) <= binds:
                break
            self.at += 1
            # A power groups from the right: 2^3^2 is 2^(3^2).
            left = ("op", op, left, self.expression(_BINDS[op] - (op == "^")))
        self.depth -= 1
        return left

    def unary(self) -> Tree:
        kind, value = self.peek()
        self.at += 1
        if (kind, value) in {("op", "-"), ("op", "+")}:
            inner = self.expression(4)  # weaker than a power, so -2^2 is -4
            return ("neg", inner) if value == "-" else inner
        if kind == "num":
            return ("num", value)
        if kind == "signal":
            return ("signal", *value)
        if (kind, value) == ("op", "("):
            inner = self.expression()
            self.take(")")
            return inner
        if kind == "name":
            if self.peek() != ("op", "("):
                return ("name", value)
            return self.call(value)
        raise FormulaError("The formula ends too early." if kind == "end" else f"{value!r} is in the wrong place.")

    def call(self, name: str) -> Tree:
        low = name.lower()
        if low == "log":
            raise FormulaError("Write ln() or log10(): programs do not agree on what log() means.")
        wanted = _EVERYWHERE.get(low) or _ON_TRACES.get(low)
        if wanted is None:
            raise FormulaError(f"Arc does not know the function {name[:20]}().")
        self.take("(")
        args = [self.expression()]
        while self.peek() == ("op", ","):
            self.at += 1
            args.append(self.expression())
        self.take(")")
        if len(args) != wanted:
            raise FormulaError(f"{name}() takes {wanted} value{'s' if wanted > 1 else ''}, not {len(args)}.")
        return ("call", low, *args)


def parse(text: Any) -> Tree:
    text = str(text if text is not None else "").strip()
    if not text:
        raise FormulaError("The formula is empty.")
    if len(text) > MAX_LENGTH:
        raise FormulaError(f"The formula is longer than {MAX_LENGTH} characters.")
    parser = _Parser(text)
    tree = parser.expression()
    if parser.peek()[0] != "end":
        raise FormulaError(f"{parser.peek()[1]!r} is in the wrong place.")
    return tree


def signals(tree: Tree) -> list[tuple[str, ...]]:
    """Every ``V(...)``, ``I(...)`` and ``P(...)`` in the formula."""
    if tree[0] == "signal":
        return [tree[1:]]
    return [s for part in tree[1:] if isinstance(part, tuple) for s in signals(part)]


_NUMPY: dict[str, Callable[..., Any]] = {
    "abs": np.abs, "sqrt": np.sqrt, "exp": np.exp, "ln": np.log, "log10": np.log10, "sin": np.sin, "cos": np.cos,
    "tan": np.tan, "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan, "sinh": np.sinh, "cosh": np.cosh,
    "tanh": np.tanh, "min": np.minimum, "max": np.maximum, "pow": np.power, "sgn": np.sign, "floor": np.floor,
    "ceil": np.ceil, "u": lambda x: np.where(np.real(x) > 0, 1.0, 0.0), "if": lambda c, a, b: np.where(np.real(c) != 0, a, b),
    "limit": lambda x, lo, hi: np.minimum(np.maximum(x, lo), hi),
    "+": np.add, "-": np.subtract, "*": np.multiply, "/": np.divide, "^": np.power,
    "<": np.less, ">": np.greater, "<=": np.less_equal, ">=": np.greater_equal, "==": np.equal,
}  # fmt: skip


def over_x(name: str, y: np.ndarray, x: np.ndarray) -> Any:
    """The functions that need the whole trace. Averages weigh each sample by the time it lasts."""
    if name == "db":
        return 20 * np.log10(np.abs(y))
    if name == "phase":
        return np.degrees(np.unwrap(np.angle(y)))
    if name in {"mag", "re", "im"}:
        return {"mag": np.abs, "re": np.real, "im": np.imag}[name](y)
    y = np.broadcast_to(y, x.shape)
    if name == "deriv":
        return np.gradient(y, x) if len(x) > 1 else np.zeros_like(y)
    area = np.concatenate([[0.0], np.cumsum(np.diff(x) * (y[1:] + y[:-1]) / 2)])
    if name == "integ":
        return area
    span = x[-1] - x[0]
    if name == "avg":
        return area[-1] / span if span > 0 else np.mean(y)
    # Exact for straight lines between samples, so a triangle's rms is right with few points.
    squares = np.diff(x) * np.real(y[1:] ** 2 + y[1:] * y[:-1] + y[:-1] ** 2) / 3
    return np.sqrt(squares.sum() / span) if span > 0 else np.sqrt(np.mean(np.abs(y) ** 2))


def evaluate(
    tree: Tree, names: Callable[[str], Any], signal: Callable[..., Any] | None = None, x: np.ndarray | None = None
) -> Any:
    """Work the formula out. ``names`` gives a named value, ``signal`` a trace, ``x`` the axis of the traces."""
    kind = tree[0]
    if kind == "num":
        return np.float64(tree[1])
    if kind == "name":
        low = tree[1].lower()
        return np.float64(_CONSTANTS[low]) if low in _CONSTANTS else names(tree[1])
    if kind == "signal":
        if signal is None:
            raise FormulaError(f"{tree[1]}({', '.join(tree[2:])}) cannot be used here: there is no result yet.")
        return signal(*tree[1:])
    with np.errstate(all="ignore"):
        if kind == "neg":
            return -evaluate(tree[1], names, signal, x)
        values = [evaluate(t, names, signal, x) for t in tree[2:]]
        if tree[1] in _ON_TRACES:
            if x is None:
                raise FormulaError(f"{tree[1]}() works on a result, not on a single value.")
            return over_x(tree[1], values[0], x)
        return _NUMPY[tree[1]](*values)


def number(text: Any, names: Callable[[str], Any]) -> float:
    """A formula that gives one plain number, as a parameter does."""
    value = complex(evaluate(parse(text), names))
    if value.imag or not math.isfinite(value.real):
        raise FormulaError(f"{str(text)[:40]} does not give a number.")
    return value.real


_COMPARE = {"<", ">", "<=", ">=", "=="}


def to_spice(
    tree: Tree, names: Callable[[str], str], signal: Callable[..., str], *, ltspice: bool = False
) -> str:
    """The formula as the text of a behavioural source."""

    def write(t: Tree) -> str:
        return to_spice(t, names, signal, ltspice=ltspice)

    kind = tree[0]
    if kind == "num":
        return repr(tree[1])
    if kind == "name":
        low = tree[1].lower()
        return "time" if low == "time" else repr(_CONSTANTS[low]) if low in _CONSTANTS else names(tree[1])
    if kind == "signal":
        return signal(*tree[1:])
    if kind == "neg":
        return f"(-{write(tree[1])})"
    name, args = tree[1], tree[2:]
    if name in _ON_TRACES:
        raise FormulaError(f"{name}() works on a finished result. A source cannot use it.")
    if name in {"^", "pow"}:
        # ngspice takes the size of a negative base, so whole powers are written out.
        if args[1][0] == "num" and args[1][1] in {2.0, 3.0, 4.0}:
            return "(" + "*".join([write(args[0])] * int(args[1][1])) + ")"
        return f"pow({write(args[0])},{write(args[1])})"
    if name == "if" or name in _COMPARE:
        test, yes, no = args if name == "if" else (tree, ("num", 1.0), ("num", 0.0))
        asks = f"({write(test[2])}{test[1]}{write(test[3])})" if test[1] in _COMPARE else f"({write(test)}>0.5)"
        return f"if({asks},{write(yes)},{write(no)})" if ltspice else f"({asks} ? {write(yes)} : {write(no)})"
    written = [write(a) for a in args]
    if name == "log10":
        return f"(ln({written[0]})/{math.log(10)!r})"
    if name == "limit":
        return f"min(max({written[0]},{written[1]}),{written[2]})"
    return f"({written[0]}{name}{written[1]})" if name in _BINDS else f"{name}({','.join(written)})"
