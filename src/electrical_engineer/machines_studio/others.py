"""The DC motor and the synchronous generator, each number worked out twice. The ``machine`` simulator hands these ``values`` to the page.

The same rule as for the induction motor: a number is verified only when a second, different method agrees.
"""

from __future__ import annotations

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
