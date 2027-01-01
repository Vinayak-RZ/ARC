"""How long to run and how finely, chosen from the circuit's own time constants and source periods.

The circuit is made linear first: a switch, diode or transistor is tried both conducting and open.
This only chooses a window; the numbers come from the simulator, and the result says whether
everything had settled by the end.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from electrical_engineer.circuit.engine.schematic import Schematic
from electrical_engineer.engines.circuit_mna import _Branch, _equilibrate, _System

MOST_STEPS = 50_000
_CONDUCT = {
    "diode": ("n1", "n2"), "schottky": ("n1", "n2"), "led": ("n1", "n2"), "zener": ("n1", "n2"), "switch_t": ("n1", "n2"),
    "switch_v": ("n1", "n2"), "switch_i": ("n1", "n2"), "npn": ("c", "e"), "pnp": ("c", "e"), "nmos": ("d", "s"),
    "pmos": ("d", "s"), "njf": ("d", "s"), "pjf": ("d", "s"), "relay": ("com", "no"), "timer555": ("dis", "gnd"),
}  # fmt: skip


def _stand_in(s: Schematic, values: dict[str, dict[str, Any]], on: bool) -> list[_Branch]:
    out: list[_Branch] = []

    def add(kind: str, a: str, b: str, value: float, ctrl: tuple[str, str] = ("0", "0")) -> None:
        if a != b:
            out.append(_Branch(kind, f"{kind}{len(out)}", a, b, value, ctrl=ctrl))

    for part in s.parts:
        v, kind = values[part.id], part.type

        def net(pin: str, part: Any = part) -> str:
            return s.net(part, pin)

        if kind in {"resistor", "switch"}:
            r = v["value"] if kind == "resistor" else 0.01 if v["value"] >= 0.5 else 1e9
            if r < 1e8:
                add("R", net("n1"), net("n2"), max(r, 1e-3))
        elif kind == "pot":
            add("R", net("a"), net("w"), max(v["value"] * (1 - v["position"]), 1e-3))
            add("R", net("w"), net("b"), max(v["value"] * v["position"], 1e-3))
        elif kind == "capacitor" and v["value"]:
            add("C", net("n1"), net("n2"), v["value"])
        elif kind == "inductor" and v["value"]:
            add("L", net("n1"), net("n2"), v["value"])
        elif kind == "transformer":
            add("L", net("p1"), net("p2"), v["lp"])
            add("L", net("s1"), net("s2"), v["lp"] * v["value"] ** 2)
        elif kind in {"source_v", "bsource_v"}:
            add("V", net("n1"), net("n2"), 0.0)
        elif kind == "vcvs":
            add("E", net("n1"), net("n2"), v["value"], (net("cp"), net("cn")))
        elif kind == "vccs":
            add("G", net("n1"), net("n2"), v["value"], (net("cp"), net("cn")))
        elif kind in {"cccs", "ccvs"}:
            add("V", net("cp"), net("cn"), 0.0)
        elif kind == "opamp":
            add("E", net("out"), "0", 1e5, (net("inp"), net("inn")))
        elif kind == "comparator":
            add("V", net("out"), "0", 0.0)
        elif kind == "tline":
            add("R", net("a1"), net("a2"), v["value"])
            add("R", net("b1"), net("b2"), v["value"])
        elif kind == "timer555":
            add("R", net("vcc"), net("ctrl"), 5e3)
            add("R", net("ctrl"), net("gnd"), 1e4)
            add("V", net("out"), "0", 0.0)
        if kind == "relay":
            add("R", net("coil1"), net("coil2"), v["coil_r"])
        if kind in {"npn", "pnp"}:
            add("R", net("b"), net("e"), 1e3)
        if on and kind in _CONDUCT:
            a, b = _CONDUCT[kind]
            add("R", net(a), net(b), 10.0)
    return out


def _modes(branches: list[_Branch]) -> list[complex]:
    """Time constants of the linear circuit; a complex one rings."""
    if not any(b.kind in "CL" for b in branches):
        return []
    sys = _System(branches)
    g = sys.g.copy()
    nodes = len(g) - len(sys.aux)
    g[range(nodes), range(nodes)] += 1e-12  # a node behind a capacitor alone would leave no answer
    r, c = _equilibrate(g)
    try:
        taus = np.linalg.eigvals((np.linalg.solve(g * r[:, None] * c, (sys.c.T * r).T).T * c).T)
    except np.linalg.LinAlgError:
        return []
    # Nothing made of these parts can be slower than all its resistance with all its capacitance.
    ohms = [b.val for b in branches if b.kind == "R"]
    farads = sum(b.val for b in branches if b.kind == "C")
    henries = sum(b.val for b in branches if b.kind == "L")
    most = sum(ohms) * farads + (henries / min(ohms) if ohms else 0) + math.sqrt(henries * farads)
    size = np.abs(taus)
    keep = np.isfinite(size) & (size > 1e-15) & (size > size.max(initial=0) * 1e-14) & (size <= most * 1.01)
    return [complex(t) for t in taus[keep]]


def natural(s: Schematic, values: dict[str, dict[str, Any]]) -> tuple[list[float], list[tuple[float, float]]]:
    """(time constants, [(ringing frequency in Hz, its time constant)])."""
    taus: list[float] = []
    rings: list[tuple[float, float]] = []
    for on in (True, False):
        for mode in _modes(_stand_in(s, values, on)):
            rate = -1 / mode
            fades = abs(rate.real)
            tau = 1 / fades if fades > abs(rate) * 1e-9 else math.inf
            if abs(rate.imag) > 1e-3 * fades:
                rings.append((abs(rate.imag) / math.tau, tau))
            else:
                taus.append(tau)
    return taus, rings


def periods(s: Schematic, values: dict[str, dict[str, Any]]) -> tuple[list[float], float]:
    """(periods of the repeating sources, the time by which everything that happens once has begun)."""
    repeat: list[float] = []
    last = 0.0
    for part in s.parts:
        v = values[part.id]
        wave = v.get("wave")
        if wave in {"sine", "am", "fm"}:
            repeat.append(1 / v["frequency"])
            if wave != "sine":
                repeat.append(1 / v["mod_frequency"])
        elif wave in {"pulse", "triangle"}:
            repeat.append(v["period"])
        elif wave == "pwl":
            last = max(last, v["points"][-1][0])
        elif wave == "exp":
            last = max(last, v["delay2"] + 5 * v["tau_fall"])
        elif wave == "noise":
            repeat.append(100 / v["bandwidth"])
        last = max(last, v.get("delay", 0.0) if wave in {"sine", "pulse", "triangle", "exp"} else 0.0)
        if part.type == "switch_t":
            last = max(last, 1.25 * v["at"])
        if part.type == "tline":
            last = max(last, 10 * v["delay"])
    return repeat, last


def choose_stop(s: Schematic, values: dict[str, dict[str, Any]]) -> tuple[float, str]:
    """A run length, and the reason for it in words."""
    taus, rings = natural(s, values)
    repeat, last = periods(s, values)
    # A circuit that rings for ever would never be over, so a ring counts for 40 turns at most.
    fades = [t for t in taus if math.isfinite(t)] + [min(t, 40 / f / 7) for f, t in rings]
    slow = max(fades, default=0.0)
    if repeat:
        period = max(repeat)
        stop = max(5 * period, min(7 * slow, 40 * period))
        why = "the slowest part of the circuit to settle" if stop > 5 * period else "five periods of the slowest source"
    elif slow:
        stop, why = 7 * slow, "seven times the slowest time constant in the circuit"
    else:
        stop, why = 1e-3, "nothing in the circuit takes time, so any length would do"
    if last:
        stop, why = (max(last * 1.5, last + stop), "everything the sources and switches do, and time to settle after it")
    return float(f"{stop:.2g}"), why


def choose_step(s: Schematic, values: dict[str, dict[str, Any]], stop: float) -> float:
    """The longest step allowed: fine enough to draw, and to follow every source and every ringing."""
    _, rings = natural(s, values)
    repeat, _ = periods(s, values)
    limits = [stop / 1000, *(p / 50 for p in repeat), *(1 / f / 40 for f, t in rings if f * t > 0.1)]
    limits += [v["delay"] / 5 for p in s.parts if p.type == "tline" for v in [values[p.id]]]
    return max(min(limits), stop / MOST_STEPS)


def choose_band(s: Schematic, values: dict[str, dict[str, Any]]) -> tuple[float, float]:
    """A frequency range that shows every corner of the circuit, in whole decades."""
    taus, rings = natural(s, values)
    corners = [1 / (math.tau * t) for t in taus if 0 < t < math.inf] + [f for f, _ in rings]
    if not corners:
        return 1.0, 1e6
    low = 10.0 ** math.floor(math.log10(min(corners)) - 1.5)
    high = 10.0 ** math.ceil(math.log10(max(corners)) + 1.5)
    return max(low, 1e-6), min(high, 1e12)
