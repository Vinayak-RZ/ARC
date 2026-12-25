"""What a run's answer is called and what it is measured in. Read from the step that computed it, never guessed."""

from __future__ import annotations

import math
from typing import Any

# value_key of a solver -> the name a student reads
KEY_NAMES = {
    "vc_V": "Capacitor voltage",
    "i_A": "Current",
    "P_W": "Power",
    "regulation_percent": "Voltage regulation",
    "omega_rad_s": "Speed",
    "P_mech_W": "Mechanical power",
    "D": "Duty ratio",
    "lam": "Cost of the next MWh (λ)",
    "vm_pu": "Bus voltage",
    "poles_z_inv": "First pole, in z⁻¹",
    "breakaway": "Breakaway point",
    "ess_selected": "Steady-state error",
    "Vo_V": "Output voltage",
    "V_LL1_rms_V": "Fundamental line voltage, rms",
    "V1_rms_V": "Fundamental voltage, rms",
    "t_op_s": "Relay time t",
    "r2_tms": "Time setting of the upstream relay",
    "i_operate_A": "Operating current",
    "z_set_secondary_ohm": "Relay reach, secondary side",
    "rrrv_V_per_s": "Rate of rise of restriking voltage",
    "delta_cr_deg": "Critical clearing angle",
    "delta_f_Hz": "Frequency change",
    "kp": "Kp",
    "alpha": "α",
    "beta": "β",
    "overshoot_pct": "Overshoot",
    "rhp_roots": "Poles in the right half plane",
    "c1": "First coefficient c₁",
    "y_sum": "Sum of the output",
    "dominant_hz": "Strongest frequency",
    "alias_hz": "Apparent frequency",
    "f_t": "f(t)",
    "ic_A": "Collector current",
    "gain": "Gain",
    "literal_count": "Literals in the answer",
    "unknown": "Unknown arm",
    "r_ohm": "Resistor to add",
    "eta_percent": "Efficiency",
    "torque_Nm": "Torque",
    "L_H_per_km": "Inductance",
    "C_F": "Capacitance",
    "Vth_V": "Thevenin voltage",
    "P_max_W": "Maximum power",
    "p11": "First parameter",
    "f0_Hz": "Resonant frequency",
    "dc_gain": "Gain at zero frequency",
    "X": "Transform",
    "X_re": "Transform, real part",
    "X_mag": "Size of the transform",
    "y_t": "Output at that time",
    "h_n": "Impulse response at that sample",
    "f_max_hz": "Highest frequency",
    "ripple": "Passband ripple",
    "gain_db": "Gain",
    "mag": "Size at that bin",
}
# Steps that always report the same thing: engine or tool -> (name, unit)
STEP_LABELS = {
    "rlc_analytic": ("Vc,peak", "V"),
    "smib_swing": ("Critical clearing angle", "deg"),
    "agc_two_area": ("Frequency change, area 1", "Hz"),
    "ed_lambda": ("Cost of the next MWh (λ)", "1"),
    "pu_base": ("Positive-sequence impedance", "pu"),
    "sequence": ("Fault current", "pu"),
    "pandapower+sequence": ("Fault current", "pu"),
    "digital-control": ("Largest pole size", "1"),
    "python-control": ("y(∞)", "1"),
    "protection-study": ("Relay trips (1 = yes, 0 = no)", "1"),
}
_SHOWN = {"ohm": "Ω", "deg": "°", "1": "", "pu": "pu", "ohm/km": "Ω/km", "cost/MWh": ""}
_SI = {"V", "A", "W", "VA", "var", "F", "H", "Hz", "Ω", "s", "m", "V/s", "Ω/km", "H/km", "F/km", "F/m"}
_PREFIX = {-12: "p", -9: "n", -6: "µ", -3: "m", 3: "k", 6: "M", 9: "G"}


def shown_unit(unit: Any) -> str:
    text = str(unit or "").strip()
    return _SHOWN.get(text, text)


def _same(a: Any, b: Any) -> bool:
    try:
        return math.isclose(float(a), float(b), rel_tol=1e-9, abs_tol=1e-15)
    except (TypeError, ValueError):
        return False


def _step_label(step: dict[str, Any]) -> tuple[str, str] | None:
    key = step.get("value_key")
    if key in KEY_NAMES:
        return KEY_NAMES[key], shown_unit(step.get("unit"))
    result = step.get("result")
    if step.get("tool") == "drives-study" and isinstance(result, dict):
        return ("Torque", "N·m") if "developed_torque_Nm" in result else ("Speed", "rpm")
    known = STEP_LABELS.get(str(step.get("engine") or "")) or STEP_LABELS.get(str(step.get("tool") or ""))
    return (known[0], shown_unit(known[1])) if known else None


def answer_label(completed: dict[str, Any], value: Any) -> tuple[str, str] | None:
    """Name and unit from the step that reported exactly this value, or None if no step says."""
    for step in completed.values():
        if isinstance(step, dict) and step.get("value") is not None and _same(step["value"], value):
            found = _step_label(step)
            if found:
                return found
    return None


def format_answer(value: Any, unit: str = "", digits: int = 2) -> str:
    """``0.0012 A`` -> ``1.20 mA``. Never rounds a small answer down to 0.00."""
    try:
        n = float(value)
    except (TypeError, ValueError):
        return str(value)
    if not math.isfinite(n):
        return str(value)
    if n and unit in _SI and not 0.01 <= abs(n) < 1e5:
        power = max(-12, min(9, 3 * math.floor(math.log10(abs(n)) / 3)))
        if power:
            return f"{_places(n / 10**power, digits)} {_PREFIX[power]}{unit}"
    text = str(int(n)) if not unit and n == int(n) and abs(n) < 1e6 else _places(n, digits)
    return f"{text}{unit}" if unit in {"%", "°"} else f"{text} {unit}".rstrip()


def _places(n: float, digits: int) -> str:
    return f"{n:.{digits}f}" if n == 0 or abs(n) >= 1 else f"{n:.4g}"
