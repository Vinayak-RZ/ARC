"""Practice questions: round numbers a student might meet in an exam, and a hint when the answer is wrong.

Nothing here is written by a model. The numbers come from the lists below, the answers from the same
solvers as everywhere else, and the hints from the ratio between the two answers.
"""

from __future__ import annotations

import math
import random
from typing import Any

from .basics import BASICS
from .forms import form

K, M, U = 1e3, 1e-3, 1e-6
TOLERANCE = 0.02  # room for rounding on the way

# solver -> input -> the values to pick from. An input whose choice is not picked is left out.
PRACTICE: dict[str, dict[str, list[Any]]] = {
    "resonance": {"config": ["series", "parallel"], "r": [5, 10, 20, 50], "l": [1 * M, 2 * M, 5 * M, 10 * M, 20 * M], "c": [0.1 * U, 0.2 * U, 0.5 * U, 1 * U, 10 * U]},
    "max_power_transfer": {"vth_rms": [10, 12, 20, 24, 50], "rth": [10, 25, 50, 75, 100], "xth": [10, 20, 30, 40]},
    "bjt_divider_bias": {"vcc": [9, 12, 15], "r1": [47 * K, 56 * K, 68 * K], "r2": [8.2 * K, 10 * K, 12 * K], "rc": [1 * K, 1.5 * K, 2.2 * K], "re": [470, 680, 1 * K], "beta": [100, 150, 200]},
    "opamp_config": {"config": ["inverting", "noninverting"], "vin": [[0.02], [0.05], [0.1]], "rf": [10 * K, 20 * K, 47 * K, 100 * K], "r1": [1 * K, 2 * K, 4.7 * K, 10 * K]},
    "sampling_alias": {"f_signal_hz": [5 * K, 6 * K, 7 * K, 9 * K, 11 * K, 13 * K], "fs_hz": [8 * K, 10 * K, 12 * K]},
    "laplace_inverse_pf": {"num": [[1], [2], [5], [6], [1, 5]], "den": [[1, 3, 2], [1, 5, 6], [1, 4, 3], [1, 6, 8], [1, 7, 12]], "t_eval": [0.5, 1, 2]},
    "second_order_specs": {"zeta": [0.2, 0.3, 0.4, 0.5, 0.6, 0.7], "wn": [2, 4, 5, 8, 10]},
    "routh_hurwitz": {"coeffs": [[1, 2, 3, 10], [1, 6, 11, 6], [1, 3, 3, 9.5], [1, 4, 6, 4], [1, 1, 2, 8], [1, 2, 3, 4, 5], [1, 8, 18, 16, 5], [2, 1, 3, 5, 10]]},
    "zn_ultimate": {"mode": ["P", "PI", "PID"], "ku": [4, 8, 10, 12, 20], "pu_s": [0.5, 1, 2, 4]},
    "zn_reaction_curve": {"mode": ["P", "PI", "PID"], "k_plant": [1, 2, 4], "l_s": [0.5, 1, 2], "t_s": [5, 8, 10]},
    "transformer_oc_sc": {"kva": [10, 20, 25], "v_lv": [200, 250], "v_hv": [2000, 2500], "oc_v": [200], "oc_i": [0.7, 1.2], "oc_p": [70, 100, 150], "sc_v": [60, 80], "sc_i": [5, 8], "sc_p": [100, 150, 200]},
    "induction_torque_slip": {"v_ll": [400, 415], "f_hz": [50], "poles": [4, 6], "r1": [0.5], "x1": [1.2], "r2": [0.3, 0.4, 0.5], "x2": [1.2], "xm": [40], "slip": [0.02, 0.03, 0.04, 0.05]},
    "synchronous_regulation": {"v_phase": [230, 1000, 3300], "i_a": [20, 50, 100], "pf": [0.6, 0.8, 0.9], "pf_type": ["lag", "lead"], "xs": [1, 2, 4], "ra": [0.1, 0.2]},
    "bridge_balance": {"bridge": ["wheatstone"], "r1": [100, 200, 500, 1000], "r2": [1000, 2000, 5000], "r3": [120, 235, 340, 560]},
    "meter_range_extension": {"kind": ["ammeter_shunt", "voltmeter_multiplier"], "rm": [50, 100, 200], "im_fs": [0.1 * M, 1 * M, 5 * M], "i_range": [0.5, 1, 5, 10], "v_range": [10, 50, 100, 250]},
    "line_parameters": {"config": ["single_phase", "three_phase_equilateral", "three_phase_transposed"], "r_m": [0.005, 0.01, 0.012], "d_m": [1.5, 2, 3], "d_ab_m": [3, 4], "d_bc_m": [3, 4], "d_ca_m": [6, 7]},
    "capacitance_geometry": {"geometry": ["parallel_plate", "coaxial", "isolated_sphere"], "eps_r": [1, 2.2, 4], "area_m2": [0.01, 0.02, 0.05], "d_m": [0.5 * M, 1 * M, 2 * M], "a_m": [2 * M, 5 * M], "b_m": [10 * M, 20 * M], "length_m": [1, 10, 100]},
    "idmt_relay_time": {"curve": ["standard", "very", "extreme"], "i_fault_a": [2000, 4000, 5000, 6000], "ct_primary_a": [200, 400, 500], "tms": [0.1, 0.2, 0.3, 0.5], "ct_secondary_a": [1, 5], "plug_setting": [1]},
    "mho_reach": {"z_line_ohm": [20, 40, 60, 80], "line_angle_deg": [70, 75, 80], "ct_ratio": [80, 120, 200], "vt_ratio": [1200, 2000]},
    "equal_area_critical": {"pm_pu": [0.6, 0.8, 0.9], "pmax_pre_pu": [1.8, 2, 2.4], "pmax_post_pu": [1.4, 1.5, 1.7], "h_s": [4, 5]},
    "lfc_single_area": {"delta_pd_pu": [0.05, 0.1, 0.2], "r_pu": [0.04, 0.05], "d_pu": [0.8, 1, 1.5]},
    "rectifier_1ph": {"topology": ["half", "semi", "full"], "load": ["continuous", "R"], "v_rms": [110, 230], "alpha_deg": [30, 45, 60]},
    "rectifier_3ph": {"topology": ["half", "full"], "load": ["continuous"], "v_ll_rms": [230, 400, 415], "alpha_deg": [30, 45, 60]},
    "boost_ccm": {"vin": [5, 12, 24], "d": [0.4, 0.5, 0.6, 0.75], "l": [1 * M], "c": [100 * U], "fs": [25 * K, 50 * K], "r": [20, 50]},
    "buck_boost_ccm": {"vin": [12, 24, 48], "d": [0.3, 0.4, 0.6], "l": [1 * M], "c": [100 * U], "fs": [25 * K, 50 * K], "r": [10, 20]},
    "inverter_six_step": {"vdc": [200, 300, 400, 600, 650]},
    "spwm_inverter": {"phases": ["1", "3"], "vdc": [300, 400, 600], "ma": [0.6, 0.7, 0.8, 0.9], "mf": [21]},
}  # fmt: skip


def question(solver: str, seed: int) -> dict[str, Any]:
    """The inputs of question number ``seed``. The same number always gives the same question."""
    pick = random.Random(f"{solver}:{seed}")
    if solver in BASICS:
        return {name: pick.choice(values) for name, (_, _, values) in BASICS[solver].given.items()}
    problem: dict[str, Any] = {}
    for name, values in PRACTICE[solver].items():
        problem[name] = pick.choice(values)
    for field in form(solver)["fields"]:
        name, when = field["name"], field["when"]
        if when and problem.get(when["field"]) not in when["in"]:
            problem.pop(name, None)
        elif name not in problem and isinstance(field["default"], (int, float)) and field["default"] and name != "n_harmonics":
            problem[name] = field["default"]  # a value the solver assumes is told to the student
    return problem


HINTS: list[tuple[float, str]] = [
    (math.sqrt(3), "You are out by √3. Is it a line value or a phase value?"),
    (math.sqrt(2), "You are out by √2. Is it a peak value or an rms value?"),
    (2 * math.pi, "You are out by 2π. Hertz, or radians per second?"),
    (180 / math.pi, "You are out by 57.3. Degrees, or radians?"),
    (3, "You are out by exactly 3. One phase, or all three?"),
    (2, "You are out by exactly 2."),
]


def mark(answer: float, right: float, unit: str = "", whole: bool = False) -> tuple[bool, str]:
    """Is it right, and if not, what the size of the slip suggests."""
    if whole:
        return answer == round(right), ""
    if abs(answer - right) <= TOLERANCE * abs(right):
        return True, ""
    if not answer or not right:
        return False, ""
    ratio = answer / right
    if abs(ratio + 1) <= TOLERANCE:
        return False, "The size is right. Check the sign."
    size = abs(ratio)
    if abs(ratio - 1) <= 0.1:
        return False, "Close. Keep more digits until the last step."
    if unit == "%" and abs(size * 100 - 1) <= TOLERANCE:
        return False, "Give the answer in percent."
    power = round(math.log10(size))
    if power and abs(size / 10.0**power - 1) <= TOLERANCE:
        return False, "The digits are right and the size is not. Check prefixes such as k, m and µ."
    for factor, words in HINTS if ratio > 0 and unit not in {"%", ""} else []:  # elsewhere a match is only luck
        if min(abs(size / factor - 1), abs(size * factor - 1)) <= 0.01:
            return False, words
    if abs(answer * right - 1) <= TOLERANCE:
        return False, "That is 1 divided by the answer."
    return False, ""
