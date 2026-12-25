"""The formulas behind each solver, for the Work tab. Written to match the code in this folder, choice by choice."""

from __future__ import annotations

from typing import Any

# solver -> (what it gives, tex) or (what it gives, tex, (input, choices it applies to))
FORMULAS: dict[str, list[tuple[Any, ...]]] = {
    "resonance": [
        ("Resonant frequency", r"f_0 = \frac{1}{2\pi\sqrt{LC}}"),
        ("Quality factor", r"Q = \frac{1}{R}\sqrt{\frac{L}{C}}", ("config", ["series"])),
        ("Quality factor", r"Q = R\sqrt{\frac{C}{L}}", ("config", ["parallel"])),
        ("Bandwidth", r"B = \frac{f_0}{Q}"),
    ],
    "max_power_transfer": [("The load matches the source", r"Z_L = Z_{th}^{*} = R_{th} - jX_{th}"), ("Power into it", r"P_{max} = \frac{V_{th}^2}{4R_{th}}")],
    "bjt_divider_bias": [
        ("Divider seen by the base", r"V_{th} = V_{CC}\frac{R_2}{R_1+R_2}, \qquad R_{th} = \frac{R_1R_2}{R_1+R_2}"),
        ("Base current", r"I_B = \frac{V_{th} - V_{BE}}{R_{th} + (\beta+1)R_E}"),
        ("Collector current", r"I_C = \beta I_B"),
        ("Voltage left across the transistor", r"V_{CE} = V_{CC} - I_CR_C - I_ER_E"),
    ],
    "opamp_config": [
        ("Gain", r"A_v = -\frac{R_f}{R_1}", ("config", ["inverting"])),
        ("Gain", r"A_v = 1 + \frac{R_f}{R_1}", ("config", ["noninverting"])),
        ("Gain", r"A_v = 1", ("config", ["follower"])),
        ("Output", r"V_{out} = -R_f\left(\frac{V_1}{R_1} + \frac{V_2}{R_2} + \frac{V_3}{R_3}\right)", ("config", ["summing"])),
        ("Output, when R3/R2 equals Rf/R1", r"V_{out} = \frac{R_f}{R_1}(V_2 - V_1)", ("config", ["difference"])),
        ("Output", r"V_{out} = A_vV_{in}", ("config", ["inverting", "noninverting", "follower"])),
    ],
    "kmap_minimize": [("Two cells that differ in one input join, and that input drops out", r"XY + X\bar{Y} = X"), ("Overlapping groups change nothing", r"A + A = A")],
    "fourier_series_std": [
        ("Coefficients", r"a_n = \frac{2}{T}\int_T x(t)\cos n\omega_0 t\,dt, \qquad b_n = \frac{2}{T}\int_T x(t)\sin n\omega_0 t\,dt"),
        ("Size of each harmonic", r"c_n = \sqrt{a_n^2 + b_n^2}"),
    ],
    "dt_convolution": [("Slide, multiply and add", r"y[n] = \sum_k x[k]\,h[n-k]"), ("A quick check", r"\sum y = \sum x \cdot \sum h")],
    "dft_spectrum": [("Compare the samples with each frequency", r"X[k] = \sum_{n=0}^{N-1} x[n]\,e^{-j2\pi kn/N}"), ("Which frequency k stands for", r"f_k = \frac{k f_s}{N}")],
    "sampling_alias": [("Sampling folds the frequency about whole multiples of the rate", r"f_a = \left|f - k f_s\right|, \quad k = \text{round}\left(\frac{f}{f_s}\right)"), ("To avoid it", r"f_s > 2f")],
    "laplace_inverse_pf": [("Split into simple fractions", r"F(s) = \sum_i \frac{r_i}{s - p_i}"), ("Each one is an exponential", r"f(t) = \sum_i r_i\,e^{p_i t}")],
    "second_order_specs": [
        ("Overshoot", r"M_p = e^{-\pi\zeta/\sqrt{1-\zeta^2}} \times 100\%"),
        ("Peak time", r"t_p = \frac{\pi}{\omega_n\sqrt{1-\zeta^2}}"),
        ("Settling time", r"t_s \approx \frac{4}{\zeta\omega_n}"),
        ("Rise time", r"t_r = \frac{\pi - \cos^{-1}\zeta}{\omega_n\sqrt{1-\zeta^2}}"),
    ],
    "routh_hurwitz": [("Each new row of the array", r"b_1 = \frac{a_1a_2 - a_0a_3}{a_1}"), ("Reading it", r"\text{poles on the right} = \text{sign changes in the first column}")],
    "zn_ultimate": [
        ("P", r"K_p = 0.5K_u", ("mode", ["P"])),
        ("PI", r"K_p = 0.45K_u, \quad T_i = \frac{P_u}{1.2}", ("mode", ["PI"])),
        ("PID", r"K_p = 0.6K_u, \quad T_i = \frac{P_u}{2}, \quad T_d = \frac{P_u}{8}", ("mode", ["PID"])),
        ("The other form of the gains", r"K_i = \frac{K_p}{T_i}, \quad K_d = K_pT_d", ("mode", ["PI", "PID"])),
    ],
    "zn_reaction_curve": [
        ("P", r"K_p = \frac{T}{KL}", ("mode", ["P"])),
        ("PI", r"K_p = \frac{0.9T}{KL}, \quad T_i = \frac{L}{0.3}", ("mode", ["PI"])),
        ("PID", r"K_p = \frac{1.2T}{KL}, \quad T_i = 2L, \quad T_d = 0.5L", ("mode", ["PID"])),
        ("The other form of the gains", r"K_i = \frac{K_p}{T_i}, \quad K_d = K_pT_d", ("mode", ["PI", "PID"])),
    ],
    "lead_compensator": [
        ("Phase to add", r"\phi_m = PM_{wanted} - PM_{now} + \varepsilon"),
        ("How far apart the zero and pole are", r"\alpha = \frac{1 + \sin\phi_m}{1 - \sin\phi_m}"),
        ("Place it where the gain is", r"|KG(j\omega_m)| = \frac{1}{\sqrt{\alpha}}, \qquad \tau = \frac{1}{\omega_m\sqrt{\alpha}}"),
        ("Compensator", r"G_c(s) = \frac{1 + \alpha\tau s}{1 + \tau s}"),
    ],
    "lag_compensator": [
        ("Find where the phase is already right", r"\angle G(j\omega_m) = -180^\circ + PM_{wanted} + \varepsilon"),
        ("Bring the gain there down to one", r"\beta = |KG(j\omega_m)|"),
        ("Keep the zero a decade below", r"\tau = \frac{10}{\omega_m}"),
        ("Compensator", r"G_c(s) = \frac{1 + \tau s}{1 + \beta\tau s}"),
    ],
    "transformer_oc_sc": [
        ("Open-circuit test, core", r"R_0 = \frac{V_0^2}{P_0}"),
        ("Short-circuit test, windings", r"R_{eq} = \frac{P_{sc}}{I_{sc}^2}, \quad Z_{eq} = \frac{V_{sc}}{I_{sc}}, \quad X_{eq} = \sqrt{Z_{eq}^2 - R_{eq}^2}"),
        ("Efficiency at load x", r"\eta = \frac{xS\cos\phi}{xS\cos\phi + P_0 + x^2P_{cu}}"),
        ("Best load", r"x = \sqrt{\frac{P_0}{P_{cu}}}"),
    ],
    "induction_torque_slip": [
        ("Synchronous speed", r"\omega_s = \frac{4\pi f}{P}"),
        ("Stator seen from the rotor", r"V_{th} = V_1\left|\frac{jX_m}{R_1 + j(X_1+X_m)}\right|, \qquad Z_{th} = jX_m \parallel (R_1 + jX_1)"),
        ("Torque", r"T = \frac{3V_{th}^2\,R_2/s}{\omega_s\left[(R_{th} + R_2/s)^2 + (X_{th}+X_2)^2\right]}"),
        ("Slip at the highest torque", r"s_m = \frac{R_2}{\sqrt{R_{th}^2 + (X_{th}+X_2)^2}}"),
    ],
    "synchronous_regulation": [("Voltage behind the reactance", r"E = V + I_a(R_a + jX_s)"), ("Regulation", r"VR = \frac{|E| - V}{V} \times 100\%")],
    "bridge_balance": [
        ("At balance", r"R_x = \frac{R_2R_3}{R_1}", ("bridge", ["wheatstone"])),
        ("At balance", r"L_x = R_2R_3C_1, \qquad R_x = \frac{R_2R_3}{R_1}", ("bridge", ["maxwell"])),
        ("At balance", r"C_x = C_2\frac{R_4}{R_3}, \qquad R_x = R_3\frac{C_4}{C_2}", ("bridge", ["schering"])),
        ("Loss in the capacitor", r"\tan\delta = \omega C_4R_4", ("bridge", ["schering"])),
    ],
    "meter_range_extension": [
        ("The shunt carries the rest of the current", r"R_{sh} = \frac{I_m R_m}{I - I_m}", ("kind", ["ammeter_shunt"])),
        ("The series resistor drops the rest of the voltage", r"R_s = \frac{V}{I_m} - R_m", ("kind", ["voltmeter_multiplier"])),
    ],
    "line_parameters": [
        ("Inductance, both wires", r"L = 4\times10^{-7}\ln\frac{D}{0.7788\,r}", ("config", ["single_phase"])),
        ("Capacitance between the wires", r"C = \frac{\pi\varepsilon_0}{\ln(D/r)}", ("config", ["single_phase"])),
        ("Mean spacing", r"D = \sqrt[3]{D_{ab}D_{bc}D_{ca}}", ("config", ["three_phase_transposed"])),
        ("Inductance per phase", r"L = 2\times10^{-7}\ln\frac{D}{0.7788\,r}", ("config", ["three_phase_equilateral", "three_phase_transposed"])),
        ("Capacitance to neutral", r"C = \frac{2\pi\varepsilon_0}{\ln(D/r)}", ("config", ["three_phase_equilateral", "three_phase_transposed"])),
    ],
    "capacitance_geometry": [
        ("Two plates", r"C = \frac{\varepsilon_0\varepsilon_r A}{d}", ("geometry", ["parallel_plate"])),
        ("Coaxial cable", r"C = \frac{2\pi\varepsilon_0\varepsilon_r\,l}{\ln(b/a)}", ("geometry", ["coaxial"])),
        ("Two spheres", r"C = \frac{4\pi\varepsilon_0\varepsilon_r}{1/a - 1/b}", ("geometry", ["spherical"])),
        ("One sphere", r"C = 4\pi\varepsilon_0\varepsilon_r\,a", ("geometry", ["isolated_sphere"])),
    ],
    "idmt_relay_time": [
        ("How many times its setting the relay sees", r"PSM = \frac{I_f \times CT_{sec}/CT_{pri}}{\text{plug setting} \times CT_{sec}}"),
        ("Standard inverse", r"t = TMS\,\frac{0.14}{PSM^{0.02} - 1}", ("curve", ["standard"])),
        ("Very inverse", r"t = TMS\,\frac{13.5}{PSM - 1}", ("curve", ["very"])),
        ("Extremely inverse", r"t = TMS\,\frac{80}{PSM^2 - 1}", ("curve", ["extreme"])),
        ("Long-time inverse", r"t = TMS\,\frac{120}{PSM - 1}", ("curve", ["long"])),
    ],
    "idmt_coordination": [
        ("Each relay's time, with its curve's k and α", r"t = TMS\,\frac{k}{PSM^{\alpha} - 1}"),
        ("The upstream relay waits a margin longer", r"t_2 = t_1 + CTI"),
        ("So its setting must be", r"TMS_2 = t_2\,\frac{PSM_2^{\alpha} - 1}{k}"),
    ],
    "differential_bias": [("Operating current", r"I_{op} = |I_1 - I_2|"), ("Restraining current", r"I_r = \frac{I_1 + I_2}{2}"), ("It trips when", r"I_{op} > K_0 + k I_r")],
    "mho_reach": [("Reach, as the relay sees it", r"Z_{set} = \text{reach} \times Z_{line} \times \frac{CTR}{VTR}"), ("It trips inside the circle", r"|Z| < \frac{Z_{set}}{\cos(\theta-\tau)}\cos(\phi-\tau)")],
    "cb_rrrv": [
        ("The circuit rings at", r"\omega_n = \frac{1}{\sqrt{LC}}"),
        ("Peak phase voltage", r"V_m = \sqrt{2}\,\frac{V_{LL}}{\sqrt{3}}"),
        ("Fastest rise", r"RRRV_{max} = \omega_n V_m"),
        ("Highest voltage, and when", r"V_{peak} = 2V_m, \qquad t = \frac{\pi}{\omega_n}"),
    ],
    "equal_area_critical": [
        ("Before the fault", r"\delta_0 = \sin^{-1}\frac{P_m}{P_{pre}}"),
        ("Furthest it may swing", r"\delta_{max} = \pi - \sin^{-1}\frac{P_m}{P_{post}}"),
        ("Equal areas give", r"\cos\delta_{cr} = \frac{P_m(\delta_{max}-\delta_0) + P_{post}\cos\delta_{max} - P_{fault}\cos\delta_0}{P_{post} - P_{fault}}"),
        ("Time, when no power flows during the fault", r"t_{cr} = \sqrt{\frac{4H(\delta_{cr}-\delta_0)}{\omega_sP_m}}"),
    ],
    "lfc_single_area": [("The change that droop leaves behind", r"\Delta f = \frac{-\Delta P_D}{D + 1/R}\,f_0")],
    "rectifier_1ph": [
        ("Half wave", r"V_o = \frac{V_m}{2\pi}(1+\cos\alpha)", ("topology", ["half"])),
        ("Half controlled", r"V_o = \frac{V_m}{\pi}(1+\cos\alpha) - \frac{\omega L_sI_o}{\pi}", ("topology", ["semi"])),
        ("Full bridge: smooth current, or a resistor", r"V_o = \frac{2V_m}{\pi}\cos\alpha - \frac{2\omega L_sI_o}{\pi} \quad\text{or}\quad V_o = \frac{V_m}{\pi}(1+\cos\alpha)", ("topology", ["full"])),
    ],
    "rectifier_3ph": [
        ("Half wave, unbroken current", r"V_o = \frac{3V_{m,LL}}{2\pi}\cos\alpha - \frac{3\omega L_sI_o}{2\pi}", ("topology", ["half"])),
        ("Full bridge, unbroken current", r"V_o = \frac{3V_{m,LL}}{\pi}\cos\alpha - \frac{3\omega L_sI_o}{\pi}", ("topology", ["full"])),
        ("Past 30° with a resistor", r"V_o = \frac{3V_{m,ph}}{2\pi}\left[1+\cos(\alpha+30^\circ)\right]", ("topology", ["half"])),
        ("Past 60° with a resistor", r"V_o = \frac{3V_{m,LL}}{\pi}\left[1+\cos(\alpha+60^\circ)\right]", ("topology", ["full"])),
    ],
    "boost_ccm": [
        ("Output voltage", r"V_o = \frac{V_{in}}{1-D}"),
        ("Inductor ripple", r"\Delta i_L = \frac{V_{in}D}{Lf_s}"),
        ("Output ripple", r"\Delta V_o = \frac{V_o}{R}\,\frac{D}{Cf_s}"),
        ("Smallest inductance for unbroken current", r"L_{crit} = \frac{D(1-D)^2R}{2f_s}"),
    ],
    "buck_boost_ccm": [("Output voltage", r"V_o = -V_{in}\frac{D}{1-D}"), ("Inductor ripple", r"\Delta i_L = \frac{V_{in}D}{Lf_s}"), ("Output ripple", r"\Delta V_o = \frac{|V_o|}{R}\,\frac{D}{Cf_s}")],
    "inverter_six_step": [("Fundamental", r"V_{LL,1} = \frac{\sqrt6}{\pi}V_{dc}, \qquad V_{ph,1} = \frac{\sqrt2}{\pi}V_{dc}"), ("Whole wave", r"V_{LL} = \sqrt{\tfrac23}\,V_{dc}")],
    "spwm_inverter": [("Fundamental line voltage", r"V_{LL,1} = 0.612\,m_aV_{dc}", ("phases", ["3"])), ("Fundamental, full bridge", r"V_1 = \frac{m_aV_{dc}}{\sqrt2}", ("phases", ["1"]))],
}  # fmt: skip


def formulas(solver: str, problem: dict[str, Any]) -> list[dict[str, str]]:
    """The formulas that apply to these choices."""
    rows = []
    for label, tex, *only in FORMULAS.get(solver, []):
        if not only or problem.get(only[0][0]) in only[0][1]:
            rows.append({"label": label, "tex": tex})
    return rows
