// Help content for the Control Studio. Same shape as slots/digital_studio/help.js: a topic has a
// title, a one-line intro, then `params` (what a value is, what raising or lowering it does) or
// 3-5 `bullets`. Keep each parameter near 30-50 words and each topic under ~120.

const p = (name, unit, means, up, down) => ({ sym: null, name, unit, means, up, down });

const KP = p("Kp, proportional gain", "", "Pushes back in proportion to the error right now.", "Faster response and smaller steady error, but more overshoot. Too high and the loop goes unstable.", "Slower and gentler, with more error left over.");
const KI = p("Ki, integral gain", "", "Adds up past error, so it keeps pushing until the error is zero.", "Removes steady error faster, but adds overshoot and phase lag, so the phase margin shrinks.", "Slower to clear the error. At 0 a constant error can remain.");
const KD = p("Kd, derivative gain", "", "Reacts to how fast the error is changing, which damps the response.", "Less overshoot and more phase margin, but it amplifies noise.", "Less damping, so more ringing.");

const ALPHA = p("alpha (α), lead ratio", "", "Sets the zero at 1/(ατ) and the pole at 1/τ. The peak phase boost is sin⁻¹((α−1)/(α+1)): α = 2 gives 19°, α = 10 gives 55°.", "More phase lead, but the high-frequency gain also rises by α, so noise grows.", "Less lead. At α = 1 the block does nothing.");
const TAU_LEAD = p("tau (τ), lead time constant", "s", "Sets where the lead acts. The phase boost peaks at ω = 1/(τ√α).", "The boost moves to lower frequencies.", "The boost moves higher. Aim the peak at the gain crossover ωcg.");
const BETA = p("beta (β), lag ratio", "", "Between 1/(βτ) and 1/τ the gain falls by a factor β (β = 5 is about 14 dB) and stays down. The DC gain stays at 1.", "Bigger gain cut at high frequency: crossover moves lower and the loop is slower, with more phase lag nearby.", "Less cut. At β = 1 the block does nothing.");
const TAU_LAG = p("tau (τ), lag time constant", "s", "Places the zero at 1/τ. Keep it well below the new crossover so its phase lag has faded by then.", "The dip moves to lower frequencies and the tail gets slower.", "The dip moves up and its phase lag eats into the phase margin.");

export const HELP = {
  "block.pid": {
    title: "PID gains",
    intro: "Parallel form: output = Kp·e + Ki·∫e dt + Kd·de/dt, where e is the error.",
    params: [KP, KI, KD],
  },
  "block.first_order": {
    title: "First-order plant",
    intro: "G(s) = k / (τs + 1): a single lag, like an RC filter or a heated mass.",
    params: [
      p("k, DC gain", "", "The final output per unit of input once everything has settled.", "The final value scales up by k. The loop gain rises too, so margins shrink.", "A smaller final value and more margin."),
      p("tau (τ), time constant", "s", "How slowly it responds: 63% of the way after τ, settled to 2% after about 4τ.", "Slower response and longer settling. The bandwidth 1/τ falls.", "Faster response and a higher bandwidth."),
    ],
  },
  "block.lead": {
    title: "Lead compensator",
    intro: "C(s) = (ατs + 1) / (τs + 1) adds phase near the crossover to raise the phase margin.",
    params: [ALPHA, TAU_LEAD],
  },
  "block.lag": {
    title: "Lag compensator",
    intro: "C(s) = (τs + 1) / (βτs + 1) lowers high-frequency gain, so crossover moves down to where the phase is better.",
    params: [BETA, TAU_LAG],
  },
  "block.lead_lag": {
    title: "Lead-lag compensator",
    intro: "A lead stage followed by a lag stage: phase boost near crossover, gain cut above it.",
    params: [ALPHA, TAU_LEAD, BETA, TAU_LAG],
  },
  "block.dc_motor": {
    title: "DC motor",
    intro: "Armature voltage in, shaft speed out. Electrical (L, R) and mechanical (J, b) parts are coupled by K.",
    params: [
      p("J, rotor inertia", "kg·m²", "How hard it is to change the shaft speed.", "Slower to speed up, so a longer settling time.", "Faster to accelerate."),
      p("b, viscous friction", "N·m·s", "Drag torque per unit of speed.", "Lower final speed and more damping.", "Higher final speed and less damping."),
      p("K, motor constant", "N·m/A", "Torque per amp, and also back-EMF per rad/s.", "More torque and more electrical damping. The DC speed gain K/(R·b + K²) rises while K² < R·b.", "Weaker torque and a lower speed gain."),
      p("R, resistance", "Ω", "Limits the armature current for a given voltage.", "Less current and torque: lower speed gain, but the electrical part settles faster.", "More torque per volt, but a slower electrical response."),
      p("L, inductance", "H", "Delays how fast the current can build up.", "Slower electrical response. With a large J it can add ringing.", "Closer to a simple one-lag motor."),
    ],
  },
  "block.transfer_function": {
    title: "Transfer function",
    intro: "Type G(s) as numerator / denominator in s.",
    bullets: [
      "Use * for products and ^ for powers: 10/(s^2+2*s+10).",
      "Wrap each polynomial in brackets when it has more than one term.",
      "The roots of the denominator are the poles. All of them in the left half-plane means stable.",
      "A denominator of lower degree than the numerator is improper and usually cannot be simulated.",
    ],
  },
  "block.sum": {
    title: "Sum signs",
    intro: "The signs of the two inputs the junction combines.",
    bullets: [
      "+- is negative feedback: error = reference − measured. This is the normal case.",
      "++ adds the feedback instead. That is positive feedback, which tends to run away.",
      "Any other combination is flagged as unusual.",
    ],
  },
  results: {
    title: "Reading the results",
    intro: "One loop, four views of it. Run Simulate to refresh them.",
    bullets: [
      "Step response: the output after the input jumps. Fast, small overshoot and settling is the goal.",
      "Bode: loop gain and phase against frequency. The gain crosses 0 dB at ωcg, the phase crosses −180° at ωcp.",
      "Gain margin: extra gain (dB) the loop can take before going unstable, read at ωcp. Phase margin: extra lag it can take, read at ωcg. Aim for 6 dB or more and 45° to 60°.",
      "Root locus: the closed-loop poles as the loop gain grows from 0. Any pole in the right half-plane means unstable.",
      "Nyquist: the loop response in the complex plane. The closer it passes to −1, the smaller the margins.",
    ],
  },
  step: {
    title: "Step response",
    intro: "How the output follows when the input jumps from 0 to the setpoint.",
    bullets: [
      "Rise time: 10% to 90% of the final value. Smaller is faster.",
      "Settling time (2%): after this the output stays inside the shaded ±2% band around its final value.",
      "Overshoot: the peak above the final value. Under about 10% to 20% is a common target.",
      "Steady-state error: the gap between the final value and the setpoint. More Ki shrinks it.",
      "Not settled: the window is too short, or the loop is slow or unstable. Widen the window.",
    ],
  },
};

/** The help topic for a selected block, or null for blocks that need none. */
export function blockHelp(blockType) {
  if (blockType === "plant_first_order") return HELP["block.first_order"];
  if (blockType === "plant_dc_motor") return HELP["block.dc_motor"];
  return HELP[`block.${blockType}`] || null;
}
