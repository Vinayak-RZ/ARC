// Help content for the "Simulated vs derived" lab panel. Same shape as slots/digital_studio/help.js.

export const HELP = {
  verify: {
    title: "Simulation against the hand answer",
    intro: "Two independent answers to the same question, side by side.",
    bullets: [
      "Derived: the value worked out from formulas before any simulation.",
      "Simulated: what the lab's circuit simulator measured on the circuit as drawn.",
      "Difference: the relative gap between the two. Within the tolerance (2% by default) counts as agrees.",
      "Differs usually means a wiring or value mismatch, or a formula that left something out.",
      "Out of date: the circuit changed after the derived number was computed, so re-derive it.",
    ],
  },
};
