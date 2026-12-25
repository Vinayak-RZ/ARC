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
    "divergence": Basic("Divergence at a point", "Maths", "vector-calc", {"a": ("a", "", [1, 2, 3]), "b": ("b", "", [2, 4, 5]), "c": ("c", "", [1, 3, 6]), "at": ("The point (x, y, z)", "", [[1, 2, 0], [2, 1, 3], [3, 0, 1]])}, "Divergence of F", "", lambda a, b, c, at: 2 * a * at[0] + b * at[0] + c,
        [("Add up how each part grows along its own direction", r"\nabla\cdot\mathbf F = \frac{\partial F_x}{\partial x} + \frac{\partial F_y}{\partial y} + \frac{\partial F_z}{\partial z}")], "A field has the parts Fx = ax², Fy = bxy and Fz = cz."),
    "ode_first": Basic("A first-order equation", "Maths", "odes", {"a": ("a", "", [0.5, 1, 2]), "b": ("b", "", [2, 4, 6]), "y0": ("y at t = 0", "", [0, 1, 5]), "t": ("t", "", [0.5, 1, 2])}, "y at that time", "", lambda a, b, y0, t: b / a + (y0 - b / a) * math.exp(-a * t),
        [("The end value, and what is left of the gap", r"y(t) = \frac{b}{a} + \left(y_0 - \frac{b}{a}\right)e^{-at}")], "Solve dy/dt + ay = b."),
    "truth_table": Basic("Ones in a truth table", "Electronics", "boolean", {"n": ("Variables in the table", "", [3, 4, 5, 6]), "k": ("Variables in the product", "", [1, 2, 3])}, "Rows in which F is 1", "", lambda n, k: 2 ** (n - k), [("Each variable that is missing doubles the rows", r"2^{\,n-k}")], "F is a single product of different variables, such as A·B̄. The table lists every combination of all the variables."),
    "sequence_conv": Basic("Convolve two short signals", "Signals", "lti", {"x": ("x[0], x[1], x[2]", "", [[1, 2, 3], [2, 0, 1], [1, 1, 1], [3, 1, 2]]), "h": ("h[0], h[1], h[2]", "", [[1, 1, 1], [2, 1, 0], [1, 0, 4], [1, 2, 1]])}, "Output y[2]", "", lambda x, h: x[0] * h[2] + x[1] * h[1] + x[2] * h[0], [("Every echo adds up", r"y[n] = \sum_k x[k]\,h[n-k]")], "The signal x goes into a system with impulse response h. Both are zero everywhere else."),
    "square_harmonic": Basic("Harmonics of a square wave", "Signals", "fourier-series", {"a": ("Height, from the middle", "V", [1, 5, 10, 100]), "n": ("Harmonic", "", [1, 3, 5, 7])}, "Peak of that harmonic", "V", lambda a, n: 4 * a / (math.pi * n), [("Only odd harmonics, each smaller", r"b_n = \frac{4A}{n\pi}")], "A square wave spends equal time at +A and −A."),
    "gap_current": Basic("Current for an air gap", "Machines", "magnetic-circuits", {"b": ("Flux density in the gap", "T", [0.4, 0.6, 0.8, 1]), "g": ("Gap", "mm", [0.5, 1, 2]), "n": ("Turns", "", [200, 400, 500])}, "Current", "A", lambda b, g, n: b * g * 1e-3 / (4e-7 * math.pi * n), [("The gap takes all the ampere-turns", r"NI = \frac{B}{\mu_0}\,g, \qquad \mu_0 = 4\pi\times10^{-7}")], "An iron core has one air gap. Ignore the iron and the spreading of the field."),
    "magnet_pull": Basic("Pull of an electromagnet", "Machines", "energy-conv", {"b": ("Flux density in the gap", "T", [0.5, 0.8, 1, 1.2]), "a": ("Area of the pole face", "cm²", [2, 5, 10, 20])}, "Force", "N", lambda b, a: b**2 * a * 1e-4 / (8e-7 * math.pi), [("Energy in the gap, per metre of gap", r"F = \frac{B^2A}{2\mu_0}, \qquad \mu_0 = 4\pi\times10^{-7}")], "One pole face pulls on a piece of iron."),
    "trap_frequency": Basic("Where a trap swallows the signal", "Circuits", "netfn", {"l": ("Inductor", "H", [1 * M, 10 * M, 100 * M]), "c": ("Capacitor", "F", [0.1 * U, 1 * U, 10 * U])}, "Frequency at which the output is zero", "Hz", lambda l, c: 1 / (2 * math.pi * math.sqrt(l * c)), [("The zero of the network function", r"s^2LC + 1 = 0 \;\Rightarrow\; f = \frac{1}{2\pi\sqrt{LC}}")], "A resistor is in series with the signal. An ideal inductor and a capacitor, in series with each other, are across the output."),
    "twoport_input": Basic("Input resistance of a two-port", "Circuits", "twoport", {"t": ("A, B in Ω, C in S, D", "", [[2, 300, 0.01, 2], [1.5, 50, 0.025, 1.5], [1.2, 20, 0.022, 1.2]]), "zl": ("Load on the output", "Ω", [50, 100, 200])}, "Resistance at the input", "Ω", lambda t, zl: (t[0] * zl + t[1]) / (t[2] * zl + t[3]), [("From the ABCD numbers", r"Z_{in} = \frac{AZ_L + B}{CZ_L + D}")]),
    "coupled_series": Basic("Two coils that help each other", "Circuits", "coupled", {"l1": ("First coil", "H", [1 * M, 4 * M, 9 * M]), "l2": ("Second coil", "H", [1 * M, 4 * M, 16 * M]), "k": ("Coupling", "", [0.2, 0.5, 0.9])}, "Inductance of the pair", "H", lambda l1, l2, k: l1 + l2 + 2 * k * math.sqrt(l1 * l2), [("Mutual inductance", r"M = k\sqrt{L_1L_2}"), ("In series, fields the same way", r"L = L_1 + L_2 + 2M")], "The coils are in series, and their fields point the same way."),
    "natural_frequency": Basic("How fast does it bounce?", "Control", "modelling", {"m": ("Mass", "kg", [1, 5, 250, 300]), "k": ("Stiffness of the spring", "N/m", [100, 2000, 9000])}, "Natural frequency", "Hz", lambda m, k: math.sqrt(k / m) / (2 * math.pi), [("From the equation of motion", r"m\ddot x + kx = 0 \;\Rightarrow\; f = \frac{1}{2\pi}\sqrt{\frac{k}{m}}")], "A mass hangs on a spring. There is no damping."),
    "closed_loop": Basic("Gain with feedback", "Control", "tf", {"g": ("Forward gain G", "", [20, 100, 500, 2000]), "h": ("Feedback H", "", [0.01, 0.05, 0.1, 0.5])}, "Closed-loop gain", "", lambda g, h: g / (1 + g * h), [("Negative feedback", r"T = \frac{G}{1 + GH}")]),
    "locus_centre": Basic("Where the asymptotes meet", "Control", "root-locus", {"p1": ("p₁", "", [1, 2, 3]), "p2": ("p₂", "", [4, 5, 9])}, "Point on the real axis", "", lambda p1, p2: -(p1 + p2) / 3, [("Sum of the poles minus sum of the zeros, shared out", r"\sigma = \frac{\sum p - \sum z}{n - m}")], "The open loop is K / (s(s + p₁)(s + p₂)). It has no zeros."),
    "delta_star": Basic("Delta to star", "Machines", "xf3", {"v": ("Line voltage on the delta side", "V", [6600, 11 * K, 33 * K]), "a": ("Turns in delta for each turn in star", "", [25, 40, 50])}, "Line voltage on the star side", "V", lambda v, a: math.sqrt(3) * v / a, [("Each star winding, then root 3 between lines", r"V_{L2} = \sqrt3\,\frac{V_{L1}}{a}")], "A three-phase transformer has its high-voltage side in delta and its low-voltage side in star."),
    "ferranti": Basic("An unloaded line", "Power systems", "line-models", {"v": ("Voltage at the sending end", "V", [220 * K, 400 * K]), "x": ("Series reactance of the whole line", "Ω", [60, 90, 120]), "y": ("Shunt susceptance of the whole line", "mS", [0.5, 1, 1.5])}, "Voltage at the open far end", "V", lambda v, x, y: v / (1 - x * y * 1e-3 / 2), [("Nominal pi, no load", r"V_r = \frac{V_s}{A}, \qquad A = 1 - \frac{XY}{2}")], "Use the nominal pi model and ignore the resistance."),
    "ct_burden": Basic("Load on a current transformer", "Measurements", "inst-xf", {"i": ("Secondary current", "A", [1, 5]), "d": ("Distance to the meter", "m", [20, 50, 100]), "r": ("Resistance of the wire, per metre", "Ω", [4.5 * M, 7.2 * M]), "rm": ("Resistance of the meter", "Ω", [0.05, 0.1, 0.2])}, "Burden", "VA", lambda i, d, r, rm: i**2 * (2 * d * r + rm), [("There and back, plus the meter", r"S = I_s^2\,(2dr + R_m)")], "Two wires connect the transformer to the meter, one there and one back."),
    "ybus_diagonal": Basic("A number in the Ybus", "Power systems", "ybus", {"x12": ("Reactance, bus 1 to bus 2, per unit", "", [0.1, 0.2, 0.25]), "x23": ("Reactance, bus 2 to bus 3, per unit", "", [0.1, 0.4, 0.5]), "b": ("Capacitor at bus 2, susceptance per unit", "", [0.5, 1])}, "Size of Y₂₂, per unit", "", lambda x12, x23, b: 1 / x12 + 1 / x23 - b, [("Add up everything joined to the bus", r"Y_{22} = \frac{1}{jX_{12}} + \frac{1}{jX_{23}} + jB")], "Two lines without resistance meet at bus 2, where there is also a capacitor to ground."),
    "two_paths": Basic("Power on two paths", "Power systems", "load-flow", {"p": ("Power sent from A to B", "MW", [200, 300, 600]), "x1": ("Reactance of the first path, per unit", "", [0.1, 0.2]), "x2": ("Reactance of the second path, per unit", "", [0.3, 0.4, 0.5])}, "Power on the first path", "MW", lambda p, x1, x2: p * x2 / (x1 + x2), [("Both paths see the same angle", r"P_1X_1 = P_2X_2, \qquad P_1 + P_2 = P")], "Use the DC load flow: no resistance, and voltages all at 1 per unit."),
    "switch_loss": Basic("Heat in a switch", "Power electronics", "p-devices", {"i": ("Current, rms", "A", [5, 10, 20]), "r": ("On-resistance", "Ω", [10 * M, 25 * M, 50 * M]), "e": ("Energy lost in switching on and off once", "mJ", [0.1, 0.2, 0.5]), "f": ("Switching frequency", "kHz", [10, 20, 50])}, "Power lost", "W", lambda i, r, e, f: i**2 * r + e * f, [("While it is on, and each time it switches", r"P = I^2R_{DS(on)} + fE")]),
    "vf_drive": Basic("Slow a motor down gently", "Power electronics", "drives", {"v": ("Rated voltage", "V", [400, 415, 690]), "f": ("Rated frequency", "Hz", [50]), "poles": ("Poles", "", [2, 4, 6]), "n": ("Speed wanted, ignoring slip", "rpm", [300, 600, 900])}, "Voltage the drive should give", "V", lambda v, f, poles, n: v * n * poles / (120 * f), [("The frequency for that speed", r"f_1 = \frac{nP}{120}"), ("The same flux in the iron", r"\frac{V_1}{f_1} = \frac{V}{f}")], "An induction motor is run from a drive that keeps the flux constant."),
}  # fmt: skip


def shown_basic(b: Basic, problem: dict[str, Any]) -> list[dict[str, Any]]:
    """The given values, named and ready for the page."""
    rows = []
    for name, (label, unit, _) in b.given.items():
        v = problem[name]
        rows.append({"label": label, "value": ", ".join(f"{x:g}" for x in v) if isinstance(v, list) else as_given(v, unit), "unit": ""})
    return rows
