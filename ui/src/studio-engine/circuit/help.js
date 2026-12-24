// Help content for the circuit studio's results dock. Same shape as slots/digital_studio/help.js.

export const HELP = {
  results: {
    title: "Reading the circuit results",
    intro: "A transient run: the source switches on and a circuit simulator works out what happens over time. The dock names the simulator that ran.",
    bullets: [
      "V(c) peak and time at peak: the highest capacitor voltage and when it happens. A peak above the final value means overshoot.",
      "Overshoot: (peak − final) / final, in %. Zero means a smooth rise. A series RLC circuit rings when ζ < 1.",
      "Settling time (2%): when V(c) stays within ±2% of its final value for good.",
      "ζ and ωn (Measurements tab): damping ratio and natural frequency from the component values. For series RLC, ωn = 1/√(LC) and ζ = (R/2)√(C/L).",
      "Verified: the hand-derived numbers matched this simulation. Unchecked: they were not compared.",
      "Out of date: the circuit changed after the run, so the curves belong to the earlier circuit.",
    ],
  },
};
