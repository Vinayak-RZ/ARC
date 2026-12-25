"""How each solver asks for its inputs: plain labels, units, and one worked example.

The solver itself (``SPECS``) says which inputs exist and which are required. This file only adds words, so a form can
never offer an input the solver does not have. ``tests/unit/test_solver_forms.py`` checks both directions.
"""

from __future__ import annotations

from typing import Any

from electrical_engineer.engines.solvers import SPECS
from electrical_engineer.engines.solvers.spec import REQUIRED

# input name -> (label, unit)
WORDS: dict[str, tuple[str, str]] = {
    "v_rms": ("Supply voltage, rms", "V"), "v_ll_rms": ("Line voltage, rms", "V"), "alpha_deg": ("Firing angle", "°"), "topology": ("Circuit", ""),
    "load": ("Load", ""), "io_a": ("Load current", "A"), "ls_h": ("Source inductance", "H"), "f_hz": ("Frequency", "Hz"),
    "vin": ("Input voltage", "V"), "d": ("Duty ratio, 0 to 1", ""), "l": ("Inductance", "H"), "c": ("Capacitance", "F"), "fs": ("Switching frequency", "Hz"), "r": ("Resistance", "Ω"),
    "vdc": ("DC voltage", "V"), "ma": ("Amplitude modulation ratio", ""), "mf": ("Frequency modulation ratio", ""), "phases": ("Phases", ""),
    "i_fault_a": ("Fault current", "A"), "ct_primary_a": ("CT primary", "A"), "ct_secondary_a": ("CT secondary", "A"), "tms": ("Time multiplier (TMS)", ""),
    "curve": ("Relay curve", ""), "plug_setting": ("Plug setting, × CT rating", ""),
    "r1_ct_primary_a": ("Nearer relay: CT primary", "A"), "r1_plug_setting": ("Nearer relay: plug setting", ""), "r1_tms": ("Nearer relay: TMS", ""), "r1_curve": ("Nearer relay: curve", ""),
    "r2_ct_primary_a": ("Upstream relay: CT primary", "A"), "r2_plug_setting": ("Upstream relay: plug setting", ""), "r2_curve": ("Upstream relay: curve", ""), "cti_s": ("Time margin between them", "s"),
    "i1_a": ("Current in, relay side", "A"), "i2_a": ("Current out, relay side", "A"), "k0_a": ("Smallest operating current", "A"), "slope": ("Bias slope", ""),
    "z_line_ohm": ("Line impedance", "Ω"), "line_angle_deg": ("Line angle", "°"), "ct_ratio": ("CT ratio", ""), "vt_ratio": ("VT ratio", ""), "reach_pct": ("Reach, share of the line", "%"),
    "mta_deg": ("Maximum torque angle", "°"), "zf_mag_ohm": ("Measured impedance", "Ω"), "zf_angle_deg": ("Measured angle", "°"),
    "v_ll_kv": ("Line voltage", "kV"), "l_h": ("Source inductance", "H"), "c_f": ("Capacitance", "F"),
    "pm_pu": ("Mechanical power", "pu"), "pmax_pre_pu": ("Peak power before the fault", "pu"), "pmax_post_pu": ("Peak power after clearing", "pu"), "h_s": ("Inertia constant H", "s"), "pmax_fault_pu": ("Peak power during the fault", "pu"),
    "delta_pd_pu": ("Load change", "pu"), "r_pu": ("Droop R", "pu"), "d_pu": ("Load damping D", "pu"), "integral": ("Integral control, 0 or 1", ""),
    "ku": ("Gain where it swings steadily, Ku", ""), "pu_s": ("Period of that swing, Pu", "s"), "mode": ("Controller", ""),
    "k_plant": ("Plant gain K", ""), "l_s": ("Dead time L", "s"), "t_s": ("Time constant T", "s"),
    "num": ("Numerator coefficients", ""), "den": ("Denominator coefficients", ""), "pm_target_deg": ("Phase margin wanted", "°"), "k": ("Gain", ""), "kv_target": ("Velocity constant wanted", ""), "epsilon_deg": ("Safety margin", "°"),
    "zeta": ("Damping ratio ζ", ""), "wn": ("Natural frequency ωn", "rad/s"), "coeffs": ("Coefficients, highest power first", ""),
    "waveform": ("Wave", ""), "amplitude": ("Amplitude", ""), "f0_hz": ("Frequency", "Hz"), "n_harmonics": ("Harmonics to list", ""),
    "x": ("Samples of x[n]", ""), "h": ("Samples of h[n]", ""), "x_start": ("x[n] starts at n =", ""), "h_start": ("h[n] starts at n =", ""),
    "samples": ("Samples", ""), "fs_hz": ("Sampling rate", "Hz"), "f_signal_hz": ("Signal frequency", "Hz"), "t_eval": ("Time", "s"),
    "vcc": ("Supply voltage", "V"), "r1": ("R1", "Ω"), "r2": ("R2", "Ω"), "r3": ("R3", "Ω"), "r4": ("R4", "Ω"), "rc": ("Collector resistor", "Ω"), "re": ("Emitter resistor", "Ω"), "beta": ("Current gain β", ""), "vbe": ("Base-emitter drop", "V"), "vce_sat": ("Collector-emitter voltage when full on", "V"),
    "config": ("Circuit", ""), "rf": ("Feedback resistor", "Ω"), "vsat": ("Supply limit", "V"),
    "n_vars": ("Number of inputs", ""), "minterms": ("Cells that are 1", ""), "dont_cares": ("Cells that never happen", ""),
    "bridge": ("Bridge", ""), "c1": ("C1", "F"), "c2": ("C2", "F"), "c4": ("C4", "F"),
    "kind": ("Turn the meter into", ""), "rm": ("Meter resistance", "Ω"), "im_fs": ("Full-scale current", "A"), "i_range": ("New current range", "A"), "v_range": ("New voltage range", "V"),
    "kva": ("Rating", "kVA"), "v_lv": ("Low voltage side", "V"), "v_hv": ("High voltage side", "V"), "oc_v": ("Open-circuit test: voltage", "V"), "oc_i": ("Open-circuit test: current", "A"), "oc_p": ("Open-circuit test: power", "W"),
    "sc_v": ("Short-circuit test: voltage", "V"), "sc_i": ("Short-circuit test: current", "A"), "sc_p": ("Short-circuit test: power", "W"), "load_frac": ("Load, share of full", ""), "pf": ("Power factor", ""),
    "v_ll": ("Line voltage", "V"), "poles": ("Poles", ""), "x1": ("Stator reactance", "Ω"), "x2": ("Rotor reactance, referred", "Ω"), "xm": ("Magnetising reactance", "Ω"), "slip": ("Slip, 0 to 1", ""),
    "v_phase": ("Phase voltage", "V"), "i_a": ("Armature current", "A"), "pf_type": ("Lagging or leading", ""), "xs": ("Synchronous reactance", "Ω"), "ra": ("Armature resistance", "Ω"),
    "r_m": ("Conductor radius", "m"), "d_m": ("Spacing", "m"), "d_ab_m": ("Spacing A to B", "m"), "d_bc_m": ("Spacing B to C", "m"), "d_ca_m": ("Spacing C to A", "m"),
    "geometry": ("Shape", ""), "eps_r": ("Relative permittivity", ""), "area_m2": ("Plate area", "m²"), "a_m": ("Radius, the inner one if there are two", "m"), "b_m": ("Outer radius", "m"), "length_m": ("Length", "m"),
    "vth_rms": ("Thevenin voltage, rms", "V"), "rth": ("Thevenin resistance", "Ω"), "xth": ("Thevenin reactance", "Ω"),
}  # fmt: skip

# solver -> (input name -> (label, unit)) where the general word would mislead
SPECIAL: dict[str, dict[str, tuple[str, str]]] = {
    "opamp_config": {"vin": ("Input voltages", "V"), "r1": ("Input resistor R1", "Ω")},
    "induction_torque_slip": {"r1": ("Stator resistance", "Ω"), "r2": ("Rotor resistance, referred", "Ω")},
    "capacitance_geometry": {"d_m": ("Gap between plates", "m")},
    "lead_compensator": {"k": ("Gain in front of the plant", "")},
    "lag_compensator": {"k": ("Gain in front of the plant", "")},
}

CHOICES: dict[str, str] = {
    "half": "Half wave", "semi": "Half controlled", "full": "Full bridge", "R": "Resistor", "continuous": "Smooth, unbroken current",
    "standard": "Standard inverse", "very": "Very inverse", "extreme": "Extremely inverse", "long": "Long-time inverse",
    "square": "Square", "triangle": "Triangle", "sawtooth": "Sawtooth", "half_rect_sine": "Half-rectified sine", "full_rect_sine": "Full-rectified sine",
    "inverting": "Inverting", "noninverting": "Non-inverting", "follower": "Follower", "summing": "Adding", "difference": "Difference",
    "wheatstone": "Wheatstone, resistance", "maxwell": "Maxwell, inductance", "schering": "Schering, capacitance",
    "ammeter_shunt": "An ammeter", "voltmeter_multiplier": "A voltmeter", "lag": "Lagging", "lead": "Leading", "unity": "Neither, unity",
    "single_phase": "Single phase", "three_phase_equilateral": "Three phase, equal spacing", "three_phase_transposed": "Three phase, transposed",
    "parallel_plate": "Two plates", "coaxial": "Coaxial cable", "spherical": "Two spheres, one inside the other", "isolated_sphere": "One sphere alone",
    "series": "Series", "parallel": "Parallel",
}  # fmt: skip

# solver -> its topic on the revision map (learn/revision_graph.yaml)
TOPICS: dict[str, str] = {
    "resonance": "rlc", "max_power_transfer": "theorems", "bjt_divider_bias": "bjt-fet", "opamp_config": "opamp", "kmap_minimize": "boolean",
    "fourier_series_std": "fourier-series", "dt_convolution": "lti", "dft_spectrum": "fourier-transform", "sampling_alias": "fourier-transform", "laplace_inverse_pf": "laplace",
    "second_order_specs": "time-resp", "routh_hurwitz": "routh", "zn_ultimate": "compensation", "zn_reaction_curve": "compensation", "lead_compensator": "compensation", "lag_compensator": "compensation",
    "transformer_oc_sc": "xf", "induction_torque_slip": "induction", "synchronous_regulation": "synchronous", "bridge_balance": "bridges", "meter_range_extension": "meters",
    "line_parameters": "line-params", "idmt_relay_time": "relaying", "idmt_coordination": "relaying", "differential_bias": "relaying", "mho_reach": "relaying", "cb_rrrv": "relaying",
    "equal_area_critical": "ps-stability", "lfc_single_area": "lfc", "rectifier_1ph": "rectifiers", "rectifier_3ph": "rectifiers", "boost_ccm": "dc-dc", "buck_boost_ccm": "dc-dc",
    "inverter_six_step": "inverters", "spwm_inverter": "inverters",
}  # fmt: skip

# solver -> title, workflow, subject, example, and which inputs only some choices use
FORMS: dict[str, dict[str, Any]] = {
    "resonance": {"title": "Resonant circuit", "recipe": "resonance-study", "subject": "Circuits", "example": {"config": "series", "r": 10, "l": 0.01, "c": 1e-6}},
    "max_power_transfer": {"title": "Maximum power transfer", "recipe": "max-power-transfer-study", "subject": "Circuits", "example": {"vth_rms": 10, "rth": 50, "xth": 30}},
    "bjt_divider_bias": {"title": "Transistor bias point", "recipe": "bjt-bias-study", "subject": "Electronics", "example": {"vcc": 12, "r1": 47000, "r2": 10000, "rc": 2200, "re": 1000, "beta": 100}},
    "opamp_config": {
        "title": "Op-amp circuit", "recipe": "opamp-amplifier-study", "subject": "Electronics", "example": {"config": "inverting", "vin": [0.5], "rf": 10000, "r1": 1000},
        "when": {"rf": ("config", ["inverting", "noninverting", "summing", "difference"]), "r1": ("config", ["inverting", "noninverting", "summing", "difference"]), "r2": ("config", ["summing", "difference"]), "r3": ("config", ["summing", "difference"])}, "optional": ["r3"],
    },
    "kmap_minimize": {"title": "Simplify logic (K-map)", "recipe": "kmap-minimization-study", "subject": "Electronics", "example": {"n_vars": 4, "minterms": [0, 2, 6, 8], "dont_cares": [10, 11, 12, 13, 14, 15]}},
    "fourier_series_std": {"title": "Fourier series of a wave", "recipe": "fourier-series-study", "subject": "Signals", "example": {"waveform": "square", "amplitude": 1, "f0_hz": 50}},
    "dt_convolution": {"title": "Discrete convolution", "recipe": "convolution-study", "subject": "Signals", "example": {"x": [1, 2, 3], "h": [1, 1, 1]}},
    "dft_spectrum": {"title": "Spectrum of samples", "recipe": "dft-spectrum-study", "subject": "Signals", "example": {"samples": [0, 1, 0, -1, 0, 1, 0, -1], "fs_hz": 8000}},
    "sampling_alias": {"title": "Aliasing", "recipe": "sampling-aliasing-study", "subject": "Signals", "example": {"f_signal_hz": 7000, "fs_hz": 8000}},
    "laplace_inverse_pf": {"title": "Inverse Laplace transform", "recipe": "laplace-inverse-study", "subject": "Signals", "example": {"num": [1], "den": [1, 3, 2], "t_eval": 1}},
    "second_order_specs": {"title": "Second-order step response", "recipe": "second-order-specs-study", "subject": "Control", "example": {"zeta": 0.5, "wn": 4}},
    "routh_hurwitz": {"title": "Routh stability test", "recipe": "routh-hurwitz-study", "subject": "Control", "example": {"coeffs": [1, 2, 3, 10]}},
    "zn_ultimate": {"title": "PID tuning from steady swings", "recipe": "pid-zn-ultimate-study", "subject": "Control", "example": {"mode": "PID", "ku": 10, "pu_s": 2}},
    "zn_reaction_curve": {"title": "PID tuning from a step", "recipe": "pid-zn-reaction-curve-study", "subject": "Control", "example": {"mode": "PID", "k_plant": 2, "l_s": 0.5, "t_s": 5}},
    "lead_compensator": {"title": "Lead compensator", "recipe": "lead-compensator-design-study", "subject": "Control", "example": {"num": [4], "den": [1, 2, 0], "pm_target_deg": 50, "k": 10}},
    "lag_compensator": {"title": "Lag compensator", "recipe": "lag-compensator-design-study", "subject": "Control", "example": {"num": [1], "den": [0.5, 1.5, 1, 0], "pm_target_deg": 40, "k": 5}},
    "transformer_oc_sc": {"title": "Transformer tests", "recipe": "transformer-tests-study", "subject": "Machines", "example": {"kva": 10, "v_lv": 200, "v_hv": 2000, "oc_v": 200, "oc_i": 0.7, "oc_p": 70, "sc_v": 60, "sc_i": 5, "sc_p": 100}},
    "induction_torque_slip": {"title": "Induction motor torque", "recipe": "induction-torque-slip-study", "subject": "Machines", "example": {"v_ll": 400, "f_hz": 50, "poles": 4, "r1": 0.5, "x1": 1.2, "r2": 0.4, "x2": 1.2, "xm": 40, "slip": 0.04}},
    "synchronous_regulation": {"title": "Alternator voltage regulation", "recipe": "synchronous-regulation-study", "subject": "Machines", "example": {"v_phase": 230, "i_a": 20, "pf": 0.8, "pf_type": "lag", "xs": 2, "ra": 0.2}},
    "bridge_balance": {
        "title": "Balance a bridge", "recipe": "bridge-balance-study", "subject": "Measurements", "example": {"bridge": "wheatstone", "r1": 100, "r2": 1000, "r3": 235},
        "when": {"c1": ("bridge", ["maxwell"]), "c2": ("bridge", ["schering"]), "r4": ("bridge", ["schering"]), "c4": ("bridge", ["schering"]), "f_hz": ("bridge", ["schering"])}, "optional": ["f_hz"],
    },
    "meter_range_extension": {
        "title": "Extend a meter's range", "recipe": "meter-range-extension-study", "subject": "Measurements", "example": {"kind": "ammeter_shunt", "rm": 100, "im_fs": 0.001, "i_range": 1},
        "when": {"i_range": ("kind", ["ammeter_shunt"]), "v_range": ("kind", ["voltmeter_multiplier"])},
    },
    "line_parameters": {
        "title": "Line inductance and capacitance", "recipe": "line-parameters-study", "subject": "Power systems", "example": {"config": "three_phase_transposed", "r_m": 0.01, "d_ab_m": 3, "d_bc_m": 3, "d_ca_m": 6},
        "when": {"d_m": ("config", ["single_phase", "three_phase_equilateral"]), "d_ab_m": ("config", ["three_phase_transposed"]), "d_bc_m": ("config", ["three_phase_transposed"]), "d_ca_m": ("config", ["three_phase_transposed"])},
    },
    "capacitance_geometry": {
        "title": "Capacitance of a shape", "recipe": "capacitance-geometry-study", "subject": "Electromagnetics", "example": {"geometry": "parallel_plate", "eps_r": 2.2, "area_m2": 0.01, "d_m": 0.001},
        "when": {"area_m2": ("geometry", ["parallel_plate"]), "d_m": ("geometry", ["parallel_plate"]), "a_m": ("geometry", ["coaxial", "spherical", "isolated_sphere"]), "b_m": ("geometry", ["coaxial", "spherical"]), "length_m": ("geometry", ["coaxial"])},
    },
    "idmt_relay_time": {"title": "Relay operating time", "recipe": "idmt-relay-study", "subject": "Power systems", "example": {"curve": "standard", "i_fault_a": 4000, "ct_primary_a": 400, "tms": 0.1}},
    "idmt_coordination": {
        "title": "Coordinate two relays", "recipe": "idmt-coordination-study", "subject": "Power systems",
        "example": {"i_fault_a": 2000, "r1_ct_primary_a": 200, "r1_plug_setting": 1, "r1_tms": 0.1, "r1_curve": "standard", "r2_ct_primary_a": 400, "r2_plug_setting": 1, "r2_curve": "standard"},
    },
    "differential_bias": {"title": "Differential relay", "recipe": "differential-protection-study", "subject": "Power systems", "example": {"i1_a": 5, "i2_a": 4.2}},
    "mho_reach": {"title": "Distance relay reach", "recipe": "distance-mho-study", "subject": "Power systems", "example": {"z_line_ohm": 40, "line_angle_deg": 75, "ct_ratio": 120, "vt_ratio": 1200}},
    "cb_rrrv": {"title": "Circuit breaker restriking voltage", "recipe": "circuit-breaker-rrrv-study", "subject": "Power systems", "example": {"v_ll_kv": 132, "l_h": 0.02, "c_f": 1e-8}},
    "equal_area_critical": {"title": "Critical clearing angle", "recipe": "critical-clearing-study", "subject": "Power systems", "example": {"pm_pu": 0.8, "pmax_pre_pu": 2, "pmax_post_pu": 1.5, "h_s": 5}},
    "lfc_single_area": {"title": "Frequency after a load change", "recipe": "lfc-single-area-study", "subject": "Power systems", "example": {"delta_pd_pu": 0.1, "r_pu": 0.05, "d_pu": 1}},
    "rectifier_1ph": {"title": "Single-phase rectifier", "recipe": "rectifier-1ph-study", "subject": "Power electronics", "example": {"topology": "full", "load": "continuous", "v_rms": 230, "alpha_deg": 30}},
    "rectifier_3ph": {"title": "Three-phase rectifier", "recipe": "rectifier-3ph-study", "subject": "Power electronics", "example": {"topology": "full", "load": "continuous", "v_ll_rms": 400, "alpha_deg": 30}},
    "boost_ccm": {"title": "Boost converter", "recipe": "boost-converter-study", "subject": "Power electronics", "example": {"vin": 12, "d": 0.5, "l": 0.001, "c": 0.0001, "fs": 25000, "r": 50}},
    "buck_boost_ccm": {"title": "Buck-boost converter", "recipe": "buck-boost-converter-study", "subject": "Power electronics", "example": {"vin": 12, "d": 0.4, "l": 0.001, "c": 0.0001, "fs": 25000, "r": 20}},
    "inverter_six_step": {"title": "Six-step inverter", "recipe": "six-step-inverter-study", "subject": "Power electronics", "example": {"vdc": 600}},
    "spwm_inverter": {"title": "Sine PWM inverter", "recipe": "spwm-inverter-study", "subject": "Power electronics", "example": {"phases": "3", "vdc": 600, "ma": 0.8, "mf": 21}},
}  # fmt: skip


# result key -> (label, unit) for the "Also worked out" list. Keys missing here are not shown.
RESULTS: dict[str, tuple[str, str]] = {
    "Q": ("Quality factor Q", ""), "bandwidth_Hz": ("Bandwidth", "Hz"), "zl_re_ohm": ("Load resistance", "Ω"), "zl_im_ohm": ("Load reactance", "Ω"),
    "ib_A": ("Base current", "A"), "ie_A": ("Emitter current", "A"), "vce_V": ("Collector-emitter voltage", "V"), "region": ("Region", ""), "vout_V": ("Output voltage", "V"), "saturated": ("Held at the supply limit", ""),
    "sop": ("Shortest expression", ""), "thd_pct": ("Harmonic distortion, all harmonics listed", "%"), "a0": ("Average a₀", ""), "y": ("y[n]", ""), "nyquist_ok": ("Sampled fast enough", ""),
    "poles": ("Poles", ""), "residues": ("Residues", ""), "tp_s": ("Peak time", "s"), "ts_2pct_s": ("Settling time, 2%", "s"), "tr_s": ("Rise time", "s"), "stability": ("The system is", ""), "sign_changes": ("Sign changes in the first column", ""),
    "ti_s": ("Ti", "s"), "td_s": ("Td", "s"), "ki": ("Ki", ""), "kd": ("Kd", ""), "tau_s": ("Time constant τ", "s"), "wm_rad_s": ("Centre frequency", "rad/s"), "pm_uncomp_deg": ("Phase margin before", "°"), "pm_comp_deg": ("Phase margin after", "°"),
    "r0_ohm": ("Core resistance R₀", "Ω"), "x0_ohm": ("Magnetising reactance X₀", "Ω"), "req_ohm": ("Equivalent resistance", "Ω"), "xeq_ohm": ("Equivalent reactance", "Ω"), "x_max_efficiency": ("Load for best efficiency, share of full", ""),
    "torque_max_Nm": ("Highest torque", "N·m"), "s_tmax": ("Slip at the highest torque", ""), "torque_start_Nm": ("Starting torque", "N·m"), "sync_rad_s": ("Synchronous speed", "rad/s"), "e_mag_V": ("Voltage behind reactance", "V"),
    "rx_ohm": ("Unknown resistance", "Ω"), "dissipation_factor": ("Dissipation factor", ""), "C_F_per_km": ("Capacitance", "F/km"), "XL_ohm_per_km": ("Reactance", "Ω/km"), "deq_m": ("Mean spacing (GMD)", "m"),
    "psm": ("Plug setting multiplier", ""), "t1_s": ("Nearer relay trips in", "s"), "t2_s": ("Upstream relay trips in", "s"), "restraint_A": ("Restraining current", "A"), "threshold_A": ("Trips above", "A"), "trip": ("Trips", ""),
    "peak_restrike_V": ("Highest restriking voltage", "V"), "t_peak_s": ("Reached after", "s"), "delta0_deg": ("Starting angle", "°"), "delta_max_deg": ("Largest safe angle", "°"), "t_cr_s": ("Critical clearing time", "s"),
    "mu_deg": ("Overlap angle", "°"), "PF": ("Power factor", ""), "delta_iL_A": ("Inductor ripple current", "A"), "delta_Vo_V": ("Output ripple voltage", "V"), "L_crit_H": ("Smallest inductance for unbroken current", "H"),
    "V_ph1_rms_V": ("Fundamental phase voltage, rms", "V"), "V_LL_rms_V": ("Line voltage, rms", "V"),
}  # fmt: skip


def _shown(value: Any) -> str | float | None:
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, complex):
        return f"{value.real:.4g}" if abs(value.imag) < 1e-12 else f"{value.real:.4g} {'+' if value.imag > 0 else '−'} j{abs(value.imag):.4g}"
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, (list, tuple)):
        return ", ".join(str(_shown(v)) if isinstance(v, (complex, bool)) else f"{v:.4g}" for v in value[:32])
    return str(value) if value else None


def also(result: dict[str, Any], problem: dict[str, Any]) -> list[dict[str, Any]]:
    """The other results of a solve, with names. ``mu_deg`` of zero and similar non-answers stay out."""
    rows = []
    for key, (label, unit) in RESULTS.items():
        if key in result and not _says_nothing(key, result, problem):
            value = _shown(result[key])
            if value is not None:
                rows.append({"label": label, "value": value, "unit": unit})
    if isinstance(result.get("harmonics"), list):  # one size per harmonic, from the first
        rows.append({"label": "Harmonics 1, 2, 3 …", "value": _shown([h["cn"] for h in result["harmonics"]]), "unit": ""})
    if "magnitude" in result and "freqs_hz" in result:
        rows.append({"label": "Frequencies, in Hz", "value": _shown(result["freqs_hz"]), "unit": ""})
        rows.append({"label": "Size at each of them", "value": _shown(result["magnitude"]), "unit": ""})
    return rows


def _says_nothing(key: str, result: dict[str, Any], problem: dict[str, Any]) -> bool:
    if key == "mu_deg":
        return not result[key]
    if key == "PF":
        return not result.get("Is_rms_A")
    # a distance relay cannot trip or stay closed until a fault has been described
    return key == "trip" and "diameter_ohm" in result and not problem.get("zf_mag_ohm")


PREFIXES = [(1e9, "G"), (1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"), (1e-6, "µ"), (1e-9, "n"), (1e-12, "p")]
TAKES_PREFIX = {"V", "A", "W", "VA", "F", "H", "Hz", "Ω", "V/s"}


def as_given(value: float, unit: str) -> str:
    """A given value as a question paper prints it: 47 kΩ, 10 mH, 0.8, 30°. Never rounded in a way that matters."""
    if value and unit in TAKES_PREFIX and not 0.01 <= abs(value) < (1e3 if unit == "Ω" else 1e4):
        scale, letter = next(((s, p) for s, p in PREFIXES if abs(value) >= s * (1 - 1e-12)), PREFIXES[-1])
        return f"{value / scale:.6g} {letter}{unit}"
    return f"{value:.6g}{'' if unit in {'%', '°'} else ' '}{unit}".strip()


def given(solver: str, problem: dict[str, Any]) -> list[dict[str, Any]]:
    """The inputs of a solve, named as on the form."""
    rows = []
    for field in form(solver)["fields"]:
        if field["name"] in problem:
            raw = problem[field["name"]]
            if isinstance(raw, (int, float)):
                rows.append({"label": field["label"], "value": as_given(raw, field["unit"]), "unit": ""})
                continue
            value = CHOICES.get(raw, raw) if isinstance(raw, str) else _shown(raw)
            rows.append({"label": field["label"], "value": value, "unit": field["unit"]})
    return rows


def form(solver: str) -> dict[str, Any]:
    """One solver as the page needs it. ``example`` values are for an 'Use an example' button, never used silently."""
    meta = FORMS[solver]
    when = meta.get("when", {})
    fields = []
    for p in SPECS[solver].params:
        label, unit = SPECIAL.get(solver, {}).get(p.name) or WORDS[p.name]
        depends = when.get(p.name)
        needed = depends is not None and p.name not in meta.get("optional", ())
        fields.append(
            {
                "name": p.name,
                "label": label,
                "unit": unit,
                "kind": p.kind,
                "choices": [{"id": c, "label": CHOICES.get(c, c)} for c in p.choices],
                # an input that only some choices use is needed for those choices, unless listed as optional
                "required": p.default is REQUIRED or needed,
                "default": None if p.default is REQUIRED or depends and not p.default else p.default,
                "when": {"field": depends[0], "in": depends[1]} if depends else None,
            }
        )
    return {k: meta[k] for k in ("title", "recipe", "subject", "example")} | {"id": solver, "topic": TOPICS.get(solver), "fields": fields}


def all_forms() -> list[dict[str, Any]]:
    return [form(s) for s in FORMS]
