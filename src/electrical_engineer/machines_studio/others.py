"""The DC motor, the synchronous generator and the transformer, each number worked out twice. The ``machine`` simulator hands these ``values`` to the page.

The same rule as for the induction motor: a number is verified only when a second, different method agrees.
"""

from __future__ import annotations

import cmath
import math
from typing import Any

from electrical_engineer.machines_studio.check import value

Values = dict[str, dict[str, Any]]


def dc_by_power(v: float, ra: float, kt: float, t_load: float) -> tuple[float, float] | None:
    """(speed in rad/s, current) from the supply loop and the power balance: what comes in is heat plus lifting.

    The main method uses the force law T = kt I. This one never does: it searches for the speed at which the
    power adds up. None when there is no such speed (the load is more than the motor can turn).
    """
    if min(v, ra, kt) <= 0 or t_load < 0:
        return None
    current = lambda w: (v - kt * w) / ra
    spare = lambda w: v * current(w) - current(w) ** 2 * ra - t_load * w  # above 0 below the settled speed
    lo, hi = 0.0, 2.0 * v / kt
    for _ in range(200):
        mid = (lo + hi) / 2
        if spare(mid) > 0:
            lo = mid
        else:
            hi = mid
    if hi < 1e-9 * v / kt and t_load > kt * v / ra * (1 + 1e-9):
        return None
    return hi, current(hi)


def dc_values(v: float, ra: float, kt: float, t_load: float) -> Values:
    """The steady state under a load: T = kt I, then V = E + I Ra, then E = kt w."""
    amps = t_load / kt
    back = v - amps * ra
    w = back / kt
    second = dc_by_power(v, ra, kt, t_load)
    w2, amps2 = second or (None, None)
    given2 = v * amps2 - amps2**2 * ra if second else None  # power in, less heat
    turning = second is not None and w2 > 1e-9 * v / kt
    p_in = v * amps
    too_heavy = "" if second else "The second method finds no speed at which it can turn this load."
    at_rest = too_heavy or "At standstill no power goes into the load, so the power says nothing about the pull."
    return {
        "speed_rpm": value(w * 30 / math.pi, w2 * 30 / math.pi if second else None, "rpm", why=too_heavy),
        "current_a": value(amps, amps2, "A", why=too_heavy),
        "torque_nm": value(t_load, given2 / w2 if turning else None, "N·m", why=at_rest),
        "back_emf_v": value(back, v - amps2 * ra if second else None, "V", why=too_heavy),
        "p_in_w": value(p_in, v * amps2 if second else None, "W", why=too_heavy),
        "heat_w": value(amps**2 * ra, amps2**2 * ra if second else None, "W", why=too_heavy),
        "efficiency_pct": value(
            100 * t_load * w / p_in if p_in > 0 else None,
            100 * given2 / (v * amps2) if second and p_in > 0 and amps2 > 0 else None,
            "%",
            why=too_heavy or "With no current there is no power to compare.",
        ),
    }


RESONANCE = 0.2
"""Inside voltage per volt at the terminals. Below this the load cancels the coils. The answer then hangs on the last
digits of what was typed, and a fixed reactance no longer describes a machine whose iron is full. The page has the same limit."""


def synchronous_values(
    v: float, i: float, pf: float, pf_type: str, xs: float, ra: float, row: dict[str, Any], given_e: Any = None
) -> Values:
    """A generator at its terminals. ``row`` is the sum of arrows, V + I (Ra + jXs), from ``synchronous_regulation``.

    The second method uses no arrows: the textbook's closed formulas, with the load angle measured from the current.
    The load is a fixed impedance, so its own ratio i / v is all it needs to find the voltage from ``given_e``.
    """
    phi = {"lag": 1, "lead": -1, "unity": 0}[pf_type] * math.acos(pf)
    along, across = math.cos(phi) + i / v * ra, math.sin(phi) + i / v * xs  # per volt at the terminals
    size = math.hypot(along, across)
    if size < RESONANCE:
        why = "Resonance: the load cancels the coils and the voltage runs away. No fixed reactance describes that."
        return {
            **{key: value(None, None, unit, why=why) for key, unit in [("voltage_v", "V"), ("current_a", "A")] if given_e is not None},
            "inside_v": value(row["e_mag_V"] if given_e is None else float(given_e), None, "V", why=why),
            **{key: value(None, None, unit, why=why) for key, unit in [("regulation_pct", "%"), ("angle_deg", "°"), ("power_w", "W")]},
        }
    v2 = float(given_e) / size if given_e is not None else v
    e2, i2 = v2 * size, v2 * i / v
    delta2 = math.atan2(across, along) - phi
    z, turn = math.hypot(ra, xs), math.atan2(xs, ra)
    power2 = 3 * v2 / z * (e2 * math.cos(turn - delta2) - v2 * math.cos(turn)) if z else None
    e = row["e_mag_V"]
    # Without ``given_e`` the voltage and current are what the caller typed, so there is nothing to check.
    found = {"voltage_v": value(v, v2, "V"), "current_a": value(i, i2, "A")} if given_e is not None else {}
    return {
        **found,
        "inside_v": value(e, e2, "V"),
        "regulation_pct": value(row["regulation_percent"], 100 * (size - 1), "%"),
        "angle_deg": value(math.degrees(math.atan2(row["e_im_V"], row["e_re_V"])), math.degrees(delta2), "°"),
        "power_w": value(3 * v * i * math.cos(phi), power2, "W", why="Without a reactance there is no angle to work the power out from."),
    }


def transformer_values(body: dict[str, Any], out: dict[str, float]) -> Values:
    """A transformer from its two tests. ``out`` adds up the losses (``transformer_oc_sc``).

    The second method turns the test readings into a circuit of complex impedances, puts the load on it, and
    measures what goes in and what comes out. The best load is then found by search, not from a formula.
    """
    read = lambda key, usual: float(body.get(key, usual))
    oc_v, oc_i, oc_p = read("oc_v", 230), read("oc_i", 2), read("oc_p", 200)
    sc_v, sc_i, sc_p = read("sc_v", 120), read("sc_i", 4), read("sc_p", 300)
    watts, v, pf, x = read("kva", 10) * 1000, read("v_hv", 2300), read("pf", 0.8), read("load_frac", 1)
    why = ""
    if oc_p > oc_v * oc_i or sc_p > sc_v * sc_i:
        why = "No transformer can give these test readings: the watts are more than volts times amps."
    elif not 0 <= pf <= 1 or x < 0:
        why = "The second method needs a power factor from 0 to 1, and a load."
    second: dict[str, float | None] = {}
    if not why:
        y0 = cmath.rect(oc_i / oc_v, -math.acos(oc_p / (oc_v * oc_i)))
        z = cmath.rect(sc_v / sc_i, math.acos(sc_p / (sc_v * sc_i)))
        phi = math.acos(pf)

        def through(load: float) -> tuple[float, float]:
            """(watts in, watts out) with this share of the rated load on the high-voltage side."""
            amps = cmath.rect(load * watts / v, -phi)
            return ((v + amps * z) * amps.conjugate()).real + oc_v**2 * y0.real, (v * amps.conjugate()).real

        p_in, p_out = through(x)
        # Lost for each unit of load: lowest at the best load. Golden-section search on ln(load).
        lost = lambda u: (oc_v**2 * y0.real) / math.exp(u) + (abs(watts / v) ** 2 * z.real) * math.exp(u)
        g, lo, hi = (math.sqrt(5) - 1) / 2, -15.0, 15.0
        for _ in range(90):
            a, b = hi - g * (hi - lo), lo + g * (hi - lo)
            lo, hi = (lo, b) if lost(a) < lost(b) else (a, hi)
        second = {
            "p_in_w": p_in, "p_out_w": p_out, "iron_w": through(0.0)[0], "copper_w": p_in - p_out - through(0.0)[0],
            "efficiency_pct": 100 * p_out / p_in, "best_load_pct": 100 * math.exp((lo + hi) / 2),
            "r0_ohm": 1 / y0.real, "x0_ohm": -1 / y0.imag if y0.imag else None, "req_ohm": z.real, "xeq_ohm": z.imag,
        }  # fmt: skip
    given = x * watts * pf
    main = {
        "p_in_w": given + out["p0_w"] + out["pcu_w"], "p_out_w": given, "iron_w": out["p0_w"], "copper_w": out["pcu_w"],
        "efficiency_pct": out["eta_percent"], "best_load_pct": 100 * out["x_max_efficiency"],
        "r0_ohm": out["r0_ohm"], "x0_ohm": out["x0_ohm"] if math.isfinite(out["x0_ohm"]) else None, "req_ohm": out["req_ohm"], "xeq_ohm": out["xeq_ohm"],
    }  # fmt: skip
    unit = {"efficiency_pct": "%", "best_load_pct": "%", "r0_ohm": "Ω", "x0_ohm": "Ω", "req_ohm": "Ω", "xeq_ohm": "Ω"}
    return {key: value(m, second.get(key), unit.get(key, "W"), why=why) for key, m in main.items()}
