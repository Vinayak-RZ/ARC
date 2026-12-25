"""Practice questions on the fundamentals: one formula each, with round numbers.

These are only for practising. They are not workflows, so they have no capability id and save nothing.
``tests/unit/test_practice_basics.py`` works each answer out a second way.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from .forms import as_given

K, M, U, N = 1e3, 1e-3, 1e-6, 1e-9
Given = tuple[str, str, list[Any]]  # what it is called, its unit, the values to pick from


@dataclass(frozen=True)
class Basic:
    title: str
    subject: str
    topic: str  # concept id on the revision map
    given: dict[str, Given]
    quantity: str
    unit: str
    answer: Callable[..., float]
    formulas: list[tuple[str, str]]
    about: str = ""  # the setting, when the list of values does not say it


def _three_wires(v1: float, r1: float, v2: float, r2: float, r3: float) -> float:
    return (v1 / r1 + v2 / r2) / (1 / r1 + 1 / r2 + 1 / r3)


def _correct(p: float, pf1: float, pf2: float, v: float, f: float) -> float:
    return p * (math.tan(math.acos(pf1)) - math.tan(math.acos(pf2))) / (2 * math.pi * f * v**2)


def _cheapest(b1: float, c1: float, b2: float, c2: float, load: float) -> float:
    return (b2 - b1 + 2 * c2 * load) / (2 * (c1 + c2))


BASICS: dict[str, Basic] = {
    "divider": Basic("Voltage divider", "Circuits", "kvl", {"v": ("Supply voltage", "V", [5, 9, 12, 24]), "r1": ("Top resistor R1", "Ω", [1 * K, 2.2 * K, 4.7 * K, 10 * K]), "r2": ("Bottom resistor R2", "Ω", [1 * K, 3.3 * K, 4.7 * K])},
        "Voltage across R2", "V", lambda v, r1, r2: v * r2 / (r1 + r2), [("Voltage divider", r"V_2 = V\,\frac{R_2}{R_1+R_2}")]),
    "parallel": Basic("Two resistors in parallel", "Circuits", "kvl", {"v": ("Supply voltage", "V", [6, 12, 24]), "r1": ("R1", "Ω", [20, 30, 60, 100]), "r2": ("R2, beside it", "Ω", [40, 60, 120])},
        "Current from the supply", "A", lambda v, r1, r2: v / r1 + v / r2, [("The currents add", r"I = \frac{V}{R_1} + \frac{V}{R_2}")]),
    "node": Basic("Voltage at a node", "Circuits", "kvl", {"v1": ("First source", "V", [10, 12, 15]), "r1": ("Its resistor, R1", "Ω", [1 * K, 2 * K, 4 * K]), "v2": ("Second source", "V", [4, 5, 6]), "r2": ("Its resistor, R2", "Ω", [1 * K, 2 * K, 5 * K]), "r3": ("Third resistor, R3", "Ω", [2 * K, 4 * K, 10 * K])},
        "Voltage at the node", "V", _three_wires, [("Currents into the node add to zero", r"\frac{V_1-V}{R_1} + \frac{V_2-V}{R_2} = \frac{V}{R_3}")], "Two sources feed one node, each through its own resistor. A third resistor goes from the node to ground."),
    "thevenin": Basic("Thevenin resistance", "Circuits", "theorems", {"v": ("Supply voltage", "V", [9, 12, 24]), "r1": ("R1", "Ω", [100, 200, 300, 600]), "r2": ("R2", "Ω", [200, 300, 600]), "r3": ("R3", "Ω", [50, 80, 150])},
        "Resistance seen from the terminal", "Ω", lambda v, r1, r2, r3: r3 + r1 * r2 / (r1 + r2), [("Replace the supply by a wire", r"R_{th} = R_3 + \frac{R_1R_2}{R_1+R_2}")], "R1 runs from the supply to a middle point. From there R2 goes to ground, and R3 goes to the terminal."),
    "rc_charge": Basic("A capacitor charging", "Circuits", "rlc", {"v": ("Supply voltage", "V", [5, 10, 12]), "r": ("Resistor", "Ω", [1 * K, 10 * K, 47 * K]), "c": ("Capacitor", "F", [1 * U, 10 * U, 100 * U]), "n": ("Time since switching on, in time constants RC", "", [0.5, 1, 1.5, 2, 3])},
        "Voltage on the capacitor", "V", lambda v, r, c, n: v * (1 - math.exp(-n)), [("Charging", r"v(t) = V\left(1 - e^{-t/RC}\right)")]),
    "rlc_damping": Basic("Will it ring?", "Circuits", "rlc", {"r": ("Resistor, all in series", "Ω", [5, 10, 20, 50]), "l": ("Inductor", "H", [1 * M, 10 * M, 20 * M]), "c": ("Capacitor", "F", [1 * U, 10 * U, 100 * U])},
        "Damping ratio", "", lambda r, l, c: r / 2 * math.sqrt(c / l), [("Damping ratio of a series circuit", r"\zeta = \frac{R}{2}\sqrt{\frac{C}{L}}")]),
    "pf_correction": Basic("Correct a power factor", "Circuits", "phasors", {"p": ("Power it draws", "W", [2 * K, 5 * K, 10 * K]), "pf1": ("Power factor now, lagging", "", [0.6, 0.7, 0.75]), "pf2": ("Power factor wanted", "", [0.9, 0.95]), "v": ("Supply voltage", "V", [230]), "f": ("Frequency", "Hz", [50])},
        "Capacitor across the load", "F", _correct, [("Reactive power to cancel", r"Q_C = P(\tan\varphi_1 - \tan\varphi_2)"), ("The capacitor that supplies it", r"C = \frac{Q_C}{2\pi f V^2}")], "A single-phase load has a poor power factor. A capacitor is connected across it."),
    "three_phase_power": Basic("Three-phase power", "Circuits", "three-phase", {"v": ("Line voltage", "V", [400, 415, 11 * K]), "i": ("Line current", "A", [10, 25, 40, 100]), "pf": ("Power factor", "", [0.8, 0.85, 0.9])},
        "Total power", "W", lambda v, i, pf: math.sqrt(3) * v * i * pf, [("With line values", r"P = \sqrt3\,V_L I_L\cos\varphi")]),
    "diode_average": Basic("Bridge rectifier average", "Electronics", "diodes", {"v": ("Supply voltage, rms", "V", [12, 24, 110, 120, 230])},
        "Average output voltage", "V", lambda v: 2 * math.sqrt(2) * v / math.pi, [("Full wave", r"V_{dc} = \frac{2V_m}{\pi}, \qquad V_m = \sqrt2\,V_{rms}")], "Four ideal diodes feed a resistor. There is no capacitor."),
    "eigen": Basic("Largest eigenvalue", "Maths", "matrices", {"a": ("Matrix, top row", "", [[4, 1], [2, 3], [5, 2], [6, 2]]), "b": ("Matrix, bottom row", "", [[2, 3], [1, 4], [2, 2]])},
        "Largest eigenvalue", "", lambda a, b: (a[0] + b[1]) / 2 + math.sqrt((a[0] - b[1]) ** 2 / 4 + a[1] * b[0]), [("Characteristic equation", r"\lambda^2 - (a+d)\lambda + (ad - bc) = 0")]),
    "decibels": Basic("Gain in decibels", "Control", "freq-resp", {"g": ("Gain", "", [0.1, 0.5, 2, 5, 20, 50, 200])}, "Gain", "dB", lambda g: 20 * math.log10(g), [("Decibels", r"G_{dB} = 20\log_{10} G")]),
    "routh_limit": Basic("Highest stable gain", "Control", "routh", {"a": ("a", "", [2, 3, 4, 6]), "b": ("b", "", [2, 5, 8, 11])}, "Gain K at the edge of stability", "", lambda a, b: a * b, [("Third row of the table is zero", r"\frac{ab - K}{a} = 0")], "The closed loop has the characteristic equation s³ + as² + bs + K = 0."),
    "ss_error": Basic("Steady-state error", "Control", "time-resp", {"k": ("K", "", [5, 10, 20, 50]), "a": ("a", "", [1, 2, 5])}, "Steady-state error", "", lambda k, a: 1 / (1 + k / a), [("Error to a step", r"e_{ss} = \frac{1}{1+K_p}, \qquad K_p = \lim_{s\to0}G(s)")], "A unity feedback loop has G(s) = K / (s + a) in its forward path. The input is a step of 1."),
    "refer": Basic("Refer a load through a transformer", "Machines", "xf", {"v1": ("Primary voltage", "V", [2000, 2300, 6600]), "v2": ("Secondary voltage", "V", [200, 230, 400]), "r": ("Load on the secondary", "Ω", [2, 5, 8, 10])}, "Resistance seen from the primary", "Ω", lambda v1, v2, r: (v1 / v2) ** 2 * r, [("The square of the turns ratio", r"R' = \left(\frac{V_1}{V_2}\right)^2 R")]),
    "best_load": Basic("Load for best efficiency", "Machines", "xf", {"pi": ("Iron loss", "W", [90, 160, 250]), "pc": ("Copper loss at full load", "W", [250, 360, 490])}, "Load, as a share of full load", "", lambda pi, pc: math.sqrt(pi / pc), [("Losses are equal at the best load", r"x^2P_{cu} = P_i")]),
    "dc_speed": Basic("DC motor speed", "Machines", "dc-machine", {"v": ("Supply voltage", "V", [220, 240]), "i": ("Armature current", "A", [20, 30, 50]), "ra": ("Armature resistance", "Ω", [0.2, 0.4, 0.5]), "k": ("Voltage constant", "V·s/rad", [1.2, 1.4, 2])}, "Speed", "rpm", lambda v, i, ra, k: (v - i * ra) / k * 30 / math.pi, [("Back EMF", r"E = V - I_aR_a = k\omega"), ("To rpm", r"n = \frac{60\,\omega}{2\pi}")]),
    "slip": Basic("Induction motor speed", "Machines", "induction", {"f": ("Frequency", "Hz", [50, 60]), "poles": ("Poles", "", [2, 4, 6, 8]), "s": ("Slip", "%", [2, 3, 4, 5])}, "Rotor speed", "rpm", lambda f, poles, s: 120 * f / poles * (1 - s / 100), [("Synchronous speed", r"n_s = \frac{120f}{P}"), ("Rotor speed", r"n = (1-s)\,n_s")]),
    "power_angle": Basic("Power of a synchronous machine", "Machines", "synchronous", {"e": ("Internal voltage, per phase", "V", [6 * K, 7 * K, 8 * K]), "v": ("Terminal voltage, per phase", "V", [6350]), "x": ("Synchronous reactance", "Ω", [4, 5, 8]), "d": ("Power angle", "°", [15, 20, 30])}, "Power, all three phases", "W", lambda e, v, x, d: 3 * e * v / x * math.sin(math.radians(d)), [("Power and angle", r"P = \frac{3EV}{X_s}\sin\delta")]),
    "meter_loading": Basic("What a voltmeter really reads", "Measurements", "meters", {"v": ("Supply voltage", "V", [10, 20]), "r": ("Each resistor", "Ω", [10 * K, 50 * K, 100 * K]), "rm": ("Resistance of the voltmeter", "Ω", [50 * K, 100 * K, 200 * K])}, "Reading", "V", lambda v, r, rm: v * rm / (2 * rm + r), [("The meter sits beside the resistor", r"V = V_s\,\frac{R\parallel R_m}{R + R\parallel R_m}")], "Two equal resistors are in series across a supply. A voltmeter is connected across one of them."),
    "rebase": Basic("Change of base", "Power systems", "per-unit", {"z": ("Reactance on its own base", "%", [8, 10, 12, 15]), "s1": ("Its own rating", "MVA", [25, 50, 200]), "s2": ("New base", "MVA", [100]), "v1": ("Its own voltage", "kV", [11, 13.2]), "v2": ("New base voltage", "kV", [11, 12.5])}, "Reactance on the new base", "%", lambda z, s1, s2, v1, v2: z * s2 / s1 * (v1 / v2) ** 2, [("Change of base", r"Z_{new} = Z_{old}\,\frac{S_{new}}{S_{old}}\left(\frac{V_{old}}{V_{new}}\right)^2")]),
    "fault_current": Basic("Three-phase fault current", "Power systems", "short-circuit", {"s": ("Base power", "VA", [50e6, 100e6]), "v": ("Line voltage at the fault", "V", [11 * K, 33 * K, 132 * K]), "x": ("Total reactance to the fault, per unit", "", [0.1, 0.2, 0.25, 0.4])}, "Fault current", "A", lambda s, v, x: s / (math.sqrt(3) * v) / x, [("Base current", r"I_{base} = \frac{S}{\sqrt3\,V_L}"), ("Fault current", r"I_f = \frac{I_{base}}{X_{pu}}")]),
    "earth_fault": Basic("One line to earth", "Power systems", "symcomp", {"z1": ("Positive sequence reactance, per unit", "", [0.1, 0.15, 0.2]), "z2": ("Negative sequence reactance, per unit", "", [0.1, 0.15, 0.2]), "z0": ("Zero sequence reactance, per unit", "", [0.05, 0.1, 0.3]), "e": ("Voltage before the fault, per unit", "", [1])}, "Fault current, per unit", "", lambda z1, z2, z0, e: 3 * e / (z1 + z2 + z0), [("The three networks in series", r"I_f = 3I_0 = \frac{3E}{Z_1+Z_2+Z_0}")]),
    "surge": Basic("A surge meets a new line", "Power systems", "travelling", {"v": ("Surge on the first line", "V", [100 * K, 200 * K, 500 * K]), "z1": ("Its surge impedance", "Ω", [300, 400, 450]), "z2": ("Surge impedance of the next part", "Ω", [40, 50, 600, 2000])}, "Voltage passed on", "V", lambda v, z1, z2: v * 2 * z2 / (z1 + z2), [("What passes the join", r"V_t = V\,\frac{2Z_2}{Z_1+Z_2}")]),
    "dispatch": Basic("Share a load cheaply", "Power systems", "econ", {"b1": ("Unit 1, b₁", "₹/MWh", [1500, 1600, 1800]), "c1": ("Unit 1, c₁", "₹/MW²h", [2, 3, 4]), "b2": ("Unit 2, b₂", "₹/MWh", [1700, 1800, 2000]), "c2": ("Unit 2, c₂", "₹/MW²h", [1.5, 2, 2.5]), "load": ("Total load", "MW", [400, 500, 600])}, "Output of unit 1", "MW", _cheapest, [("The next megawatt costs the same from both", r"b_1 + 2c_1P_1 = b_2 + 2c_2P_2"), ("Together they carry the load", r"P_1 + P_2 = P")], "Two generators share a load at the least total cost. Running unit n at P megawatts costs bₙP + cₙP² rupees an hour."),
}  # fmt: skip


def shown_basic(b: Basic, problem: dict[str, Any]) -> list[dict[str, Any]]:
    """The given values, named and ready for the page."""
    rows = []
    for name, (label, unit, _) in b.given.items():
        v = problem[name]
        rows.append({"label": label, "value": ", ".join(f"{x:g}" for x in v) if isinstance(v, list) else as_given(v, unit), "unit": ""})
    return rows
