"""Modified nodal analysis for lumped netlists: DC, AC phasor, and exact step transient.

Every element is stamped once into ``G x + C x' = s`` (x = node voltages, then branch currents of
V, E, L and 0-ohm R). DC solves ``G x = s``, AC solves ``(G + jwC) x = s`` and the transient uses the
matrix exponential, so there is no time step to choose. Anything the solver does not model raises
``MnaError``; nothing is dropped from the circuit.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

import numpy as np


class MnaError(ValueError):
    pass


# SPICE: case-insensitive, M is milli and MEG is mega, letters after the scale factor are ignored (10V, 1kohm).
_SCALE = {
    "t": 1e12, "g": 1e9, "meg": 1e6, "k": 1e3, "mil": 25.4e-6,
    "m": 1e-3, "u": 1e-6, "n": 1e-9, "p": 1e-12, "f": 1e-15,
}  # fmt: skip
_NUMBER = re.compile(r"([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([^\W\d_]*)")
_UNIT_WORDS = {"v", "a", "f", "h", "volt", "volts", "amp", "amps", "ohm", "ohms", "ω"}
_UNSUPPORTED_DIRECTIVES = (".subckt", ".inc", ".lib", ".param", ".func", ".temp")

_DIODE_IS, _DIODE_N, _VT, _GMIN = 1e-14, 1.0, 0.02585, 1e-12


def parse_number(token: str) -> float:
    m = _NUMBER.fullmatch(token.strip().lower().replace("µ", "u").replace("μ", "u"))
    if not m:
        raise MnaError(f"cannot read number {token!r}")
    letters = m.group(2)
    scale = next((_SCALE[s] for s in ("meg", "mil") if letters.startswith(s)), None)
    return float(m.group(1)) * (scale or _SCALE.get(letters[:1], 1.0))


@dataclass
class Netlist:
    lines: list[str] = field(default_factory=list)
    raw: str = ""

    @classmethod
    def parse(cls, text: str) -> Netlist:
        lines: list[str] = []
        for line in text.splitlines():
            s = re.split(r"[;$]", line, maxsplit=1)[0].strip()
            if s.lower().startswith(_UNSUPPORTED_DIRECTIVES):
                raise MnaError(f"unsupported directive {s!r}")
            if not s or s.startswith((".", "*")):
                continue
            lines.append(s)
        return cls(lines=lines, raw=text)

    def directives(self) -> dict[str, Any]:
        """``.ac`` sweep limits, ``.ic`` values keyed ``v(n)`` / ``i(l1)``, and diode ``.model`` params."""
        d: dict[str, Any] = {"ic": {}, "models": {}}
        for line in self.raw.splitlines():
            low = re.sub(r"\s*=\s*", "=", line.strip().lower())
            parts = low.split()
            if low.startswith(".ac") and len(parts) >= 5:
                d["f_start"], d["f_stop"] = parse_number(parts[-2]), parse_number(parts[-1])
            elif low.startswith(".ic"):
                for key, val in re.findall(r"([vi]\([^)]*\))=(\S+)", low):
                    d["ic"][key.replace(" ", "").replace("(gnd)", "(0)")] = parse_number(val)
            elif low.startswith(".model") and len(parts) >= 3:
                d["models"][parts[1]] = {k: parse_number(v) for k, v in re.findall(r"(\w+)=([^\s()]+)", low)}
        return d


@dataclass
class _Branch:
    kind: str
    name: str
    n1: str
    n2: str
    val: float = 0.0  # R, L, C, DC source value, or E/G gain
    ac: complex | None = None
    ic: float | None = None
    ctrl: tuple[str, str] = ("0", "0")
    model: str = ""


def _parse_source(tokens: list[str]) -> tuple[float, complex | None]:
    """``[DC] value [AC mag [phase_deg]]``. Waveforms such as SIN or PULSE are not modelled."""
    toks = [t for t in tokens if t not in _UNIT_WORDS]
    dc, ac = 0.0, None
    if toks and toks[0] not in {"dc", "ac"}:
        dc = parse_number(toks.pop(0))
    while toks:
        key = toks.pop(0)
        if key == "dc" and toks:
            dc = parse_number(toks.pop(0))
        elif key == "ac":
            mag = parse_number(toks.pop(0)) if toks else 1.0
            phase = parse_number(toks.pop(0)) if toks and toks[0] != "dc" else 0.0
            ac = mag * complex(math.cos(math.radians(phase)), math.sin(math.radians(phase)))
        else:
            raise MnaError(f"cannot read source value {' '.join(tokens)!r}")
    return dc, ac


def _parse_branch(line: str) -> _Branch:
    tok = re.sub(r"\s*=\s*", "=", line.lower()).split()
    name, kind = tok[0], tok[0][0].upper()
    need = {"R": 4, "C": 4, "L": 4, "V": 4, "I": 4, "D": 3, "E": 6, "G": 6}.get(kind)
    if need is None:
        raise MnaError(f"unsupported element {line!r}")
    if len(tok) < need:
        raise MnaError(f"incomplete element {line!r}")
    nodes = ["0" if n == "gnd" else n for n in tok[1 : 5 if kind in "EG" else 3]]
    b = _Branch(kind, name, nodes[0], nodes[1])
    if kind in "VI":
        b.val, b.ac = _parse_source(tok[3:])
        return b
    if kind == "D":
        b.model, rest = (tok[3] if len(tok) > 3 else ""), tok[4:]
    else:
        b.val, rest = parse_number(tok[need - 1]), tok[need:]
        if kind in "EG":
            b.ctrl = (nodes[2], nodes[3])
    for t in rest:
        if kind in "CL" and t.startswith("ic="):
            b.ic = parse_number(t[3:])
        elif t not in _UNIT_WORDS:
            raise MnaError(f"cannot read {t!r} in {line!r}")
    if kind in "CL" and b.val < 0:
        raise MnaError(f"negative value in {line!r}")
    return b


def _branches(nl: Netlist) -> list[_Branch]:
    out = [_parse_branch(line) for line in nl.lines]
    if not out:
        raise MnaError("netlist has no elements")
    names = [b.name for b in out]
    if len(set(names)) != len(names):
        raise MnaError("duplicate element name")
    return out


class _System:
    """Stamped ``G x + C x' = s`` with ``index`` mapping node names and ``i(branch)`` to rows (ground = -1)."""

    def __init__(self, branches: list[_Branch], *, ac: bool = False) -> None:
        nodes = sorted({n for b in branches for n in (b.n1, b.n2, *b.ctrl)} - {"0"})
        aux = [b for b in branches if b.kind in "VEL" or (b.kind == "R" and b.val == 0)]
        self.index = {"0": -1, **{n: k for k, n in enumerate(nodes)}}
        self.aux = {b.name: len(nodes) + k for k, b in enumerate(aux)}
        dim = len(nodes) + len(aux)
        # One spare row/column at -1 takes every ground stamp, then is cut off.
        g, c = np.zeros((dim + 1, dim + 1)), np.zeros((dim + 1, dim + 1))
        s = np.zeros(dim + 1, dtype=complex if ac else float)
        # A deck that gives no AC magnitude at all uses its DC values as phasors (Arc shorthand).
        any_ac = any(b.ac is not None for b in branches)
        for b in branches:
            i, j = self.index[b.n1], self.index[b.n2]
            src = (b.ac or 0.0) if ac and any_ac else b.val
            if b.name in self.aux:
                row = self.aux[b.name]
                g[i, row] += 1
                g[j, row] -= 1
                g[row, i] -= 1
                g[row, j] += 1
                if b.kind == "V":
                    s[row] = -src
                elif b.kind == "E":
                    g[row, self.index[b.ctrl[0]]] += b.val
                    g[row, self.index[b.ctrl[1]]] -= b.val
                elif b.kind == "L":
                    c[row, row] = b.val
            elif b.kind in "RC":
                m, y = (g, 1.0 / b.val) if b.kind == "R" else (c, b.val)
                m[[i, j], [i, j]] += y
                m[[i, j], [j, i]] -= y
            elif b.kind == "I":
                s[i] -= src
                s[j] += src
            elif b.kind == "G":
                p, n = self.index[b.ctrl[0]], self.index[b.ctrl[1]]
                for row, sign in ((i, 1), (j, -1)):
                    g[row, p] += sign * b.val
                    g[row, n] -= sign * b.val
        self.g, self.c, self.s = g[:-1, :-1], c[:-1, :-1], s[:-1]

    def volts(self, x: np.ndarray, node: str) -> complex:
        k = self.index.get("0" if node == "gnd" else node)
        if k is None:
            raise MnaError(f"no node {node!r} in the netlist")
        return 0.0 if k < 0 else x[k]


def _equilibrate(m: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Row and column scales that bring every nonzero row and column maximum to about 1."""
    a = np.abs(m)
    r = a.max(axis=1, initial=0.0)
    r = 1.0 / np.where(r > 0, r, 1.0)
    col = (a * r[:, None]).max(axis=0, initial=0.0)
    return r, 1.0 / np.where(col > 0, col, 1.0)


def _solve(g: np.ndarray, rhs: np.ndarray) -> np.ndarray:
    r, col = _equilibrate(g)
    scaled = g * r[:, None] * col
    if g.size and not np.linalg.cond(scaled) <= 1e14:  # the condition of a zero matrix is nan
        raise MnaError("singular MNA: floating node, or a loop of ideal sources and inductors")
    return (np.linalg.solve(scaled, (rhs.T * r).T).T * col).T


def _solve_dc(sys: _System, diodes: list[_Branch], models: dict[str, dict[str, float]]) -> np.ndarray:
    """Linear solve, or Newton with SPICE junction limiting when there are diodes."""
    if not diodes:
        return _solve(sys.g, sys.s)
    params = []
    for d in diodes:
        model = models.get(d.model, {})
        if model.keys() & {"rs", "bv", "ibv"}:
            raise MnaError(f"diode model {d.model!r}: RS and breakdown are not modelled")
        params.append((model.get("is", _DIODE_IS), model.get("n", _DIODE_N) * _VT))
    vd = [0.0] * len(diodes)
    for _ in range(500):
        n = len(sys.s)
        g, s = np.zeros((n + 1, n + 1)), np.append(sys.s, 0.0)
        g[:n, :n] = sys.g
        for d, (i_s, nvt), v in zip(diodes, params, vd):
            i, j = sys.index[d.n1], sys.index[d.n2]
            y = i_s / nvt * math.exp(v / nvt) + _GMIN
            i_eq = i_s * math.expm1(v / nvt) + _GMIN * v - y * v
            g[[i, j], [i, j]] += y
            g[[i, j], [j, i]] -= y
            s[i] -= i_eq
            s[j] += i_eq
        x = _solve(g[:n, :n], s[:n])
        new = [float(sys.volts(x, d.n1) - sys.volts(x, d.n2)) for d in diodes]
        if max(abs(a - b) for a, b in zip(new, vd)) < 1e-9:
            return x
        vd = [_limit_junction(a, b, *p) for a, b, p in zip(new, vd, params)]
    raise MnaError("diode operating point did not converge")


def _limit_junction(new: float, old: float, i_s: float, nvt: float) -> float:
    vcrit = nvt * math.log(nvt / (math.sqrt(2.0) * i_s))
    if new <= vcrit or abs(new - old) <= 2 * nvt:
        return new
    if old <= 0:
        return nvt * math.log(new / nvt)
    arg = 1 + (new - old) / nvt
    return old + nvt * math.log(arg) if arg > 0 else vcrit


def _solve_step(sys: _System, w0: np.ndarray, t: float) -> np.ndarray:
    """x(t) for sources switched on at t = 0 with initial charge/flux ``w0 = C x(0-)``. Exact in t.

    C is symmetric, so its eigenvectors split x into dynamic parts y and algebraic parts z. Loops of
    capacitors and voltage sources (and cutsets of inductors) also constrain y: ``h_mat y = h_rhs``.
    There y jumps at t = 0+ (charge redistribution) and then moves inside the constraint.
    """
    from scipy.linalg import expm

    if t < 0:
        raise MnaError("t_s must not be negative")
    diag = np.diag(sys.c)
    d = 1.0 / np.sqrt(np.where(diag > 0, diag, 1.0))  # energy coordinates: F and H on one scale
    lam, q = np.linalg.eigh(sys.c * d[:, None] * d)
    dyn = lam > 1e-12
    qy, qz, lam = d[:, None] * q[:, dyn], d[:, None] * q[:, ~dyn], lam[dyn]
    g11, g12, s1 = qy.T @ sys.g @ qy, qy.T @ sys.g @ qz, qy.T @ sys.s
    g21, g22, s2 = qz.T @ sys.g @ qy, qz.T @ sys.g @ qz, qz.T @ sys.s

    r, col = _equilibrate(g22)
    u, sv, vt = np.linalg.svd(g22 * r[:, None] * col)
    ok = sv > 1e-12
    pinv = (col[:, None] * vt.T[:, ok] / sv[ok]) @ (u.T[ok] * r)
    left, right = u.T[~ok] * r, col[:, None] * vt.T[:, ~ok]
    h_mat, h_rhs, b = left @ g21, left @ s2, (g12 @ right) / lam[:, None]
    # Ideal sources that fight each other leave a zero row here. Rounding makes it 1e-17, which scaling would blow up.
    hold = h_mat @ b
    most_in, most_out = np.abs(g21).max(axis=0, initial=0.0), np.abs(g12).max(axis=1, initial=0.0)
    size = np.outer(np.linalg.norm(left, axis=1), np.linalg.norm(right, axis=0)) * (most_in * most_out / lam).sum()
    lift = _solve(np.where(np.abs(hold) > 1e-12 * size, hold, 0.0), np.eye(len(h_mat)))

    y0 = (qy.T @ w0) / lam
    y0 = y0 - b @ lift @ (h_mat @ y0 - h_rhs)
    # y' = free(y) - b zeta, with zeta chosen so that h_mat y' = 0
    a_free = -(g11 - g12 @ pinv @ g21) / lam[:, None]
    f_free = (s1 - g12 @ pinv @ s2) / lam
    keep = np.eye(len(lam)) - b @ lift @ h_mat
    n = len(lam)
    aug = np.zeros((n + 1, n + 1))
    aug[:n, :n], aug[:n, n] = keep @ a_free, keep @ f_free
    if np.linalg.norm(aug[:n, :n]) * t > 1e10:
        raise MnaError("t_s is too long compared with the fastest time constant to solve accurately")
    y = (expm(aug * t) @ np.append(y0, 1.0))[:n]
    z = pinv @ (s2 - g21 @ y) + right @ lift @ h_mat @ (a_free @ y + f_free)
    return qy @ y + qz @ z


def _initial_state(sys: _System, branches: list[_Branch], ic: dict[str, float]) -> np.ndarray:
    """Capacitor charge and inductor flux at t = 0- from ``IC=`` or ``.ic``; zero when not given."""
    w = np.zeros(len(sys.s) + 1)
    known = {f"v({n})" for n in sys.index} | {f"i({b.name})" for b in branches if b.kind == "L"}
    if ic.keys() - known:
        raise MnaError(f"unknown .ic target {sorted(ic.keys() - known)}")
    for b in branches:
        if b.kind == "C":
            v0 = b.ic if b.ic is not None else ic.get(f"v({b.n1})", 0.0) - ic.get(f"v({b.n2})", 0.0)
            w[sys.index[b.n1]] += b.val * v0
            w[sys.index[b.n2]] -= b.val * v0
        elif b.kind == "L":
            w[sys.aux[b.name]] = b.val * (b.ic if b.ic is not None else ic.get(f"i({b.name})", 0.0))
    return w[:-1]


def probe_value(probe: str, sys: _System, x: np.ndarray, *, ac: bool = False) -> float:
    """``v(a)``, ``v(a,b)`` or ``i(V1)`` (also L, E and 0-ohm R), optionally inside ``mag()`` or ``ph()``.

    ``i(V1)`` has the SPICE sign: positive from the + node through the source to the - node.
    In AC a bare ``v(2)`` is the magnitude, as SPICE ``.print ac v(2)`` gives.
    """
    m = re.fullmatch(r"(?:(mag|ph)\()?([vi])\(([^(),]+)(?:,([^(),]+))?\)(\))?", probe.lower().replace(" ", ""))
    if not m or bool(m.group(1)) != bool(m.group(5)):
        raise MnaError(f"unsupported probe {probe!r}")
    wrap, kind, first, second = m.group(1, 2, 3, 4)
    if kind == "v":
        val = complex(sys.volts(x, first) - (sys.volts(x, second) if second else 0.0))
    elif first in sys.aux and not second:
        val = complex(x[sys.aux[first]])
    else:
        raise MnaError(f"cannot probe current for {probe}")
    if wrap == "ph":
        return math.degrees(math.atan2(val.imag, val.real))
    return abs(val) if wrap or ac else val.real


def mna_solve(
    cir: str,
    *,
    analysis: str = "dc",
    f_hz: float | None = None,
    t_s: float | None = None,
    probe: str = "v(2)",
) -> dict[str, Any]:
    """Solve one probe. ``tran`` is the response at ``t_s`` to the DC sources switched on at t = 0."""
    nl = Netlist.parse(cir)
    branches = _branches(nl)
    info = nl.directives()
    kind = {"transient": "tran"}.get(analysis.lower(), analysis.lower())
    out: dict[str, Any] = {"analysis": kind, "probe": probe}
    sys = _System(branches, ac=kind == "ac")
    diodes = [b for b in branches if b.kind == "D"]
    if diodes and kind != "dc":
        raise MnaError(f"diodes are only solved in dc analysis, not {kind}")
    if kind == "dc":
        x = _solve_dc(sys, diodes, info["models"])
    elif kind == "ac":
        f_hz = f_hz if f_hz is not None else info.get("f_start")
        if f_hz is None:
            raise MnaError("ac analysis needs f_hz")
        x = _solve(sys.g + 2j * math.pi * float(f_hz) * sys.c, sys.s)
        out["f_hz"] = f_hz
    elif kind == "tran":
        if t_s is None:
            raise MnaError("transient needs t_s")
        x = _solve_step(sys, _initial_state(sys, branches, info["ic"]), float(t_s))
        out["t_s"] = float(t_s)
    else:
        raise MnaError(f"unsupported analysis {analysis!r}")
    out["value"] = probe_value(probe, sys, x, ac=kind == "ac")
    if not math.isfinite(out["value"]):
        raise MnaError("no finite solution")
    return out
