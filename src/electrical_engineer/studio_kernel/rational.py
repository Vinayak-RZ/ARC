"""Rational functions of s. Degree cap keeps a typed expression from hanging the solver."""

from __future__ import annotations

import re
from dataclasses import dataclass

MAX_DEGREE = 8


class TfParseError(ValueError):
    pass


def _trim(poly: list[float]) -> list[float]:
    out = list(poly)
    while len(out) > 1 and out[-1] == 0:
        out.pop()
    return out


def _add(a: list[float], b: list[float]) -> list[float]:
    n = max(len(a), len(b))
    out = [0.0] * n
    for i, c in enumerate(a):
        out[i] += c
    for i, c in enumerate(b):
        # What is left after two equal terms cancel is rounding, not a coefficient.
        out[i] = 0.0 if abs(out[i] + c) <= 1e-15 * (abs(out[i]) + abs(c)) else out[i] + c
    return _trim(out)


def _sub(a: list[float], b: list[float]) -> list[float]:
    return _add(a, [-c for c in b])


def _mul(a: list[float], b: list[float]) -> list[float]:
    if not a or not b:
        return [0.0]
    out = [0.0] * (len(a) + len(b) - 1)
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            out[i + j] += x * y
    return _trim(out)


def _scale(a: list[float], k: float) -> list[float]:
    return _trim([c * k for c in a])


def _check_degree(poly: list[float]) -> None:
    if len(poly) - 1 > MAX_DEGREE:
        raise TfParseError(f"degree above {MAX_DEGREE}")


@dataclass
class _Tok:
    kind: str
    value: str


def _tokenize(raw: str) -> list[_Tok]:
    s = raw.strip().replace("^", "**")
    if not s:
        raise TfParseError("empty transfer function")
    if not re.fullmatch(r"[0-9eE.+\-*/()s\s]+", s):
        raise TfParseError("only s, numbers, and + - * / ** () are allowed")
    tokens: list[_Tok] = []
    i = 0
    while i < len(s):
        c = s[i]
        if c.isspace():
            i += 1
            continue
        if c in "()+-*/":
            if c == "*" and i + 1 < len(s) and s[i + 1] == "*":
                tokens.append(_Tok("op", "**"))
                i += 2
                continue
            tokens.append(_Tok("op", c))
            i += 1
            continue
        if c == "s":
            tokens.append(_Tok("s", "s"))
            i += 1
            continue
        if c.isdigit() or c == ".":
            j = i + 1
            while j < len(s) and (s[j].isdigit() or s[j] in ".eE"):
                if s[j] in "eE" and j + 1 < len(s) and s[j + 1] in "+-":
                    j += 2
                    continue
                j += 1
            tokens.append(_Tok("num", s[i:j]))
            i = j
            continue
        raise TfParseError(f"bad token at {c}")
    return tokens


class _Parser:
    def __init__(self, tokens: list[_Tok]) -> None:
        self.tokens = tokens
        self.i = 0

    def peek(self) -> _Tok | None:
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def pop(self) -> _Tok:
        tok = self.peek()
        if tok is None:
            raise TfParseError("unexpected end")
        self.i += 1
        return tok

    def parse(self) -> tuple[list[float], list[float]]:
        num, den = self._expr()
        if self.peek() is not None:
            raise TfParseError("trailing tokens")
        _check_degree(num)
        _check_degree(den)
        if not den or abs(den[-1]) < 1e-15 and len(den) == 1:
            raise TfParseError("zero denominator")
        return num, den

    def _expr(self) -> tuple[list[float], list[float]]:
        num, den = self._term()
        while self.peek() and self.peek().kind == "op" and self.peek().value in "+-":
            op = self.pop().value
            n2, d2 = self._term()
            # a/b ± c/d = (a*d ± c*b) / (b*d)
            left = _mul(num, d2)
            right = _mul(n2, den)
            num = _add(left, right) if op == "+" else _sub(left, right)
            den = _mul(den, d2)
        return num, den

    def _term(self) -> tuple[list[float], list[float]]:
        num, den = self._factor()
        while self.peek() and self.peek().kind == "op" and self.peek().value in "*/":
            op = self.pop().value
            n2, d2 = self._factor()
            if op == "*":
                num, den = _mul(num, n2), _mul(den, d2)
            else:
                num, den = _mul(num, d2), _mul(den, n2)
        return num, den

    def _factor(self) -> tuple[list[float], list[float]]:
        tok = self.peek()
        if tok and tok.kind == "op" and tok.value == "-":
            self.pop()
            n, d = self._factor()
            return _scale(n, -1.0), d
        if tok and tok.kind == "op" and tok.value == "+":
            self.pop()
            return self._factor()
        if tok and tok.kind == "op" and tok.value == "(":
            self.pop()
            n, d = self._expr()
            if not self.peek() or self.peek().value != ")":
                raise TfParseError("missing )")
            self.pop()
            return self._power(n, d)
        if tok and tok.kind == "num":
            self.pop()
            return self._power([float(tok.value)], [1.0])
        if tok and tok.kind == "s":
            self.pop()
            return self._power([0.0, 1.0], [1.0])
        raise TfParseError("expected number, s, or (")

    def _power(self, num: list[float], den: list[float]) -> tuple[list[float], list[float]]:
        if not (self.peek() and self.peek().kind == "op" and self.peek().value == "**"):
            return num, den
        self.pop()
        exp_tok = self.pop()
        if exp_tok.kind != "num":
            raise TfParseError("exponent must be an integer")
        exp = int(float(exp_tok.value))
        if exp < 0 or exp > MAX_DEGREE:
            raise TfParseError(f"exponent must be 0..{MAX_DEGREE}")
        n, d = [1.0], [1.0]
        for _ in range(exp):
            n, d = _mul(n, num), _mul(d, den)
        return n, d


def parse_tf_expr(raw: str) -> tuple[list[float], list[float]]:
    """Return (num, den) lowest power first."""
    num, den = _Parser(_tokenize(raw)).parse()
    if abs(num[-1] if num else 0) < 1e-15 and len(num) == 1 and abs(num[0]) < 1e-15:
        num = [0.0]
    return num, den


def tf_high_first(raw: str) -> tuple[list[float], list[float]]:
    num, den = parse_tf_expr(raw)
    return list(reversed(num)), list(reversed(den))
