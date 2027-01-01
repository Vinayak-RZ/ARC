"""The main method: solve the motor's two loop equations, per phase.

    (R1 + jX1 + jXm) I1 - jXm I2 = V
    -jXm I1 + (R2/s + jX2 + jXm) I2 = 0

The second line is multiplied by s, so slip 0 (and negative slip) need no special case.
``answer`` is what the page, the agent tools and the CLI all read.
"""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.machines_studio import check
from electrical_engineer.machines_studio.check import agrees, value

CURVE_SLIPS = [i / 100 for i in range(-100, 201)]  # twice synchronous speed down to backwards


def circuit_of(diagram: dict[str, Any]) -> dict[str, float]:
    """The circuit at the supply frequency: reactances scale with it, and so may the voltage."""
    m = diagram["motor"]
    k = m["f_hz"] / m["f_rated_hz"]
    # A drive cannot give more than the motor's voltage: above rated frequency it stays there.
    v_line = m["v_line_v"] * (min(k, 1.0) if diagram["v_follows_f"] else 1.0)
    return {
        "v_line_v": v_line, "f_hz": m["f_hz"], "poles": m["poles"],
        "r1": m["r1_ohm"], "x1": m["x1_ohm"] * k, "r2": m["r2_ohm"], "x2": m["x2_ohm"] * k, "xm": m["xm_ohm"] * k,
    }


def sync_speed_rpm(c: dict[str, float]) -> float:
    return 120.0 * c["f_hz"] / c["poles"]


def solve_loop(c: dict[str, float], slip: float) -> dict[str, float]:
    v = c["v_line_v"] / math.sqrt(3.0)
    zm = complex(0.0, c["xm"])
    a = complex(c["r1"], c["x1"]) + zm
    d = c["r2"] + slip * (complex(0.0, c["x2"]) + zm)  # s times the rotor loop's own impedance
    det = a * d - slip * zm * zm
    i1 = v * d / det
    i2 = v * slip * zm / det
    ws = 2.0 * math.pi * sync_speed_rpm(c) / 60.0
    p_gap = 3.0 * c["r2"] * slip * abs(v * zm / det) ** 2  # 3 |I2|^2 R2 / s, without dividing by s
    torque = p_gap / ws
    p_in = 3.0 * v * i1.real
    s_in = 3.0 * v * abs(i1)
    return {
        "torque_nm": torque,
        "current_a": abs(i1),
        "p_in_w": p_in,
        "power_factor": p_in / s_in,
        "p_out_w": torque * ws * (1.0 - slip),
        "stator_copper_w": 3.0 * abs(i1) ** 2 * c["r1"],
        "rotor_copper_w": 3.0 * abs(i2) ** 2 * c["r2"],
    }


def find_peak(c: dict[str, float]) -> tuple[float, float]:
    """(slip, torque) of the most torque at positive slip: golden-section search on ln(slip)."""
    torque = lambda u: solve_loop(c, math.exp(u))["torque_nm"]
    g = (math.sqrt(5.0) - 1.0) / 2.0
    lo, hi = -25.0, 25.0
    for _ in range(100):
        a, b = hi - g * (hi - lo), lo + g * (hi - lo)
        if torque(a) < torque(b):
            lo = a
        else:
            hi = b
    return math.exp((lo + hi) / 2), torque((lo + hi) / 2)


def _settle(c: dict[str, float], load: float, limit: float) -> float:
    """The slip in [0, limit] where the torque equals the load (torque rises with slip there)."""
    lo, hi = 0.0, limit
    for _ in range(100):
        mid = (lo + hi) / 2
        if solve_loop(c, mid)["torque_nm"] < load:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def _mode(slip: float) -> str:
    if slip == 0:
        return "no_load"
    if slip < 0:
        return "generating"
    if slip < 1:
        return "motoring"
    return "standstill" if slip == 1 else "braking"


def point_values(c: dict[str, float], slip: float) -> dict[str, dict[str, Any]]:
    """Every number at one slip, each with its status."""
    m = solve_loop(c, slip)
    t, i = check.thevenin(c, slip), check.series_parallel(c, slip)
    ns = sync_speed_rpm(c)
    speed = ns * (1.0 - slip)
    losses = m["stator_copper_w"] + m["rotor_copper_w"]
    # What the two solvers say the same quantities are.
    gap2 = t["torque_Nm"] * t["sync_rad_s"] if t else None
    stator2 = 3.0 * i["stator_current_A"] ** 2 * c["r1"] if i else None
    rotor2 = slip * gap2 if t else None
    in2 = gap2 + stator2 if t and i else None
    current = value(m["current_a"], i and i["stator_current_A"], "A")
    torque = value(m["torque_nm"], t and t["torque_Nm"], "N·m")
    sound = current["status"] == torque["status"] == "verified"

    # Output power: torque times speed, against power in less each loss.
    balance = m["p_in_w"] - m["stator_copper_w"] - m["rotor_copper_w"]
    if abs(balance - m["p_out_w"]) <= 1e-9 * abs(m["p_in_w"]):
        balance = m["p_out_w"]  # rounding only: at standstill both are 0
    p_out = value(m["p_out_w"], balance if t and i else None, "W", also=sound)

    eff = eff2 = None
    why = ""
    if 0 <= slip <= 1 and m["p_in_w"] <= 0:  # no load and no stator resistance
        why = "No power goes in and none comes out, so there is nothing to divide."
    elif 0 <= slip <= 1:  # motoring: shaft power out of electrical power in
        eff, eff2 = 100.0 * m["p_out_w"] / m["p_in_w"], 100.0 * balance / m["p_in_w"]
    elif slip < 0 and m["p_in_w"] < 0:  # generating: electrical power out of shaft power in
        eff, eff2 = 100.0 * m["p_in_w"] / m["p_out_w"], 100.0 * m["p_in_w"] / (m["p_in_w"] - losses)
    else:
        why = "Efficiency has no meaning here: power goes into the motor and none comes out."

    return {
        "slip": value(slip, slip if i else None, ""),
        "speed_rpm": value(speed, i and i["rotor_speed_rpm"], "rpm"),
        "torque_nm": torque,
        "current_a": current,
        "power_factor": value(m["power_factor"], in2 and in2 / (math.sqrt(3.0) * c["v_line_v"] * i["stator_current_A"]) if i else None, ""),
        "p_in_w": value(m["p_in_w"], in2, "W"),
        "p_out_w": p_out,
        "stator_copper_w": value(m["stator_copper_w"], stator2, "W"),
        "rotor_copper_w": value(m["rotor_copper_w"], rotor2, "W"),
        "losses_w": value(losses, stator2 + rotor2 if t and i else None, "W"),
        "efficiency_pct": value(eff, eff2 if t and i else None, "%", why=why, also=sound),
    }


def _load_result(c: dict[str, float], load: float, peak_slip: float) -> dict[str, Any]:
    """Where the motor settles for a constant load torque, on the stable side (slip 0 to the peak)."""
    limit = min(peak_slip, 1.0)
    hold = solve_loop(c, limit)["torque_nm"]
    start = solve_loop(c, 1.0)["torque_nm"]
    stalls, starts = load > hold, load < start
    ref = check.thevenin(c, 1.0)
    hold2 = start2 = None
    if ref:
        start2 = ref["torque_start_Nm"]
        hold2 = ref["torque_max_Nm"] if ref["s_tmax"] < 1 else start2
    sound = ref is not None and agrees(hold, hold2) and agrees(start, start2) and stalls == (load > hold2) and starts == (load < start2)
    out: dict[str, Any] = {"torque_nm": load, "stalls": stalls, "starts_from_rest": starts, "slip": None, "speed_rpm": None}
    if stalls:
        out["message"] = f"It stalls: the load is {load:.4g} N·m and the most it can hold is {hold:.4g} N·m. Lower the load."
    else:
        slip = _settle(c, load, limit) if load > 0 else 0.0
        at, i = check.thevenin(c, slip), check.series_parallel(c, slip)
        sound = sound and at is not None and agrees(at["torque_Nm"], load)
        speed = sync_speed_rpm(c) * (1.0 - slip)
        why = "With no load the slip is 0, where the second method cannot answer."
        out["slip"] = value(slip, slip if at else None, "", why=why, also=sound)
        out["speed_rpm"] = value(speed, i and i["rotor_speed_rpm"], "rpm", why=why, also=sound)
        out["message"] = f"It settles at {speed:.4g} rpm (slip {slip:.4g})."
        if not starts:
            out["message"] += f" It cannot start this load from rest: the starting torque is only {start:.4g} N·m."
    out["status"] = "verified" if sound else "unchecked"
    return out


def _curve(c: dict[str, float], peak_slip: float) -> dict[str, Any]:
    ns = sync_speed_rpm(c)
    points, sound = [], True
    for s in sorted({*CURVE_SLIPS, peak_slip} if peak_slip <= 2 else CURVE_SLIPS):
        m = solve_loop(c, s)
        points.append({"slip": s, "speed_rpm": ns * (1.0 - s), "torque_nm": m["torque_nm"], "current_a": m["current_a"]})
        if s > 0:
            t = check.thevenin(c, s)
            sound = sound and t is not None and agrees(m["torque_nm"], t["torque_Nm"])
    return {
        "points": points,
        "status": "verified" if sound else "unchecked",
        "note": "The status covers the torque at slip above 0. The generating side (slip 0 and below) is not checked.",
    }


def answer(diagram: dict[str, Any], *, curve: bool = True) -> dict[str, Any]:
    c = circuit_of(diagram)
    ns = sync_speed_rpm(c)
    peak_slip, peak_torque = find_peak(c)
    ref = check.thevenin(c, 1.0)
    load = _load_result(c, diagram["load_nm"], peak_slip)

    if diagram["slip"] is not None:
        source, slip = "chosen_slip", diagram["slip"]
    elif diagram["speed_rpm"] is not None:
        source, slip = "chosen_speed", 1.0 - diagram["speed_rpm"] / ns
    elif load["stalls"]:
        source, slip = "standstill", 1.0
    else:
        source, slip = "load", load["slip"]["value"]

    # The search is good to about 8 digits in slip, so the slip is compared a little more loosely.
    slip_ok = ref is not None and agrees(peak_slip, ref["s_tmax"], 1e-5)
    speed_ref = ref and ns * (1.0 - ref["s_tmax"])
    peak_speed = ns * (1.0 - peak_slip)
    speed_check = peak_speed if slip_ok else speed_ref
    start = solve_loop(c, 1.0)
    i_start = check.series_parallel(c, 1.0)
    out = {
        "applied": {
            "v_line_v": c["v_line_v"], "v_phase_v": c["v_line_v"] / math.sqrt(3.0),
            "x1_ohm": c["x1"], "x2_ohm": c["x2"], "xm_ohm": c["xm"],
        },
        "sync_speed_rpm": ns,
        "point": {"source": source, "mode": _mode(slip), "values": point_values(c, slip)},
        "peak": {
            "torque_nm": value(peak_torque, ref and ref["torque_max_Nm"], "N·m"),
            "slip": value(peak_slip, peak_slip if slip_ok else ref and ref["s_tmax"], ""),
            "speed_rpm": value(peak_speed, speed_check, "rpm"),
        },
        "starting": {
            "torque_nm": value(start["torque_nm"], ref and ref["torque_start_Nm"], "N·m"),
            "current_a": value(start["current_a"], i_start and i_start["stator_current_A"], "A"),
        },
        "load": load,
        "tolerance": check.TOLERANCE,
        "rule": "Only values with status 'verified' were checked a second way; quote anything else as unchecked.",
    }
    if curve:
        out["curve"] = _curve(c, peak_slip)
    return out
