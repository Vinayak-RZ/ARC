// Help content for the Digital Studio. Plain data so it is easy to edit: `t_{cq}` renders as a
// subscript. A topic has a title, a one-line intro, then either `params` (what a value is and what
// moving it does) or 3-5 `bullets`. Keep each parameter near 30-50 words and each topic under ~120.

const p = (sym, name, unit, means, up, down) => ({ sym, name, unit, means, up, down });

export const HELP = {
  "path.ff": {
    title: "Flip-flop timing",
    intro: "The register's own timing.",
    params: [
      p("tcq", "Clock to Q delay", "ns", "How long after the clock edge Q shows its new value.", "Data leaves FF1 later: less setup slack, lower f_{max}, more hold slack.", "Setup slack grows, hold slack shrinks."),
      p("tsu", "Setup time", "ns", "How long D must be stable before the capturing edge.", "Less time for the data: setup slack shrinks. Hold is unchanged.", "Setup slack grows."),
      p("th", "Hold time", "ns", "How long D must stay stable after the capturing edge.", "Fast data is more likely to land inside it: hold slack shrinks. Setup is unchanged.", "Hold slack grows."),
    ],
  },
  "path.logic": {
    title: "Logic delay",
    intro: "Setup uses the slowest path, hold the fastest.",
    params: [
      p("tmin", "Shortest path delay", "ns", "The fastest route from FF1 to FF2: how soon new data can arrive.", "Hold slack grows. Setup is unchanged. It pushes t_{max} up if needed.", "Hold gets tighter."),
      p("tmax", "Longest path delay", "ns", "The slowest route from FF1 to FF2, the critical path.", "Setup slack shrinks and f_{max} falls. Hold is unchanged.", "Setup slack grows and f_{max} rises."),
    ],
  },
  "path.clock": {
    title: "Clock",
    intro: "Setup depends on the period; hold does not.",
    params: [
      p(null, "Period T", "ns", "Time between clock edges; frequency is 1 / T.", "Setup slack grows by the same amount. Hold slack does not change.", "Setup slack shrinks and fails once T < t_{cq} + t_{max} + t_{su} − skew."),
      p(null, "Skew", "ns", "How much later the clock reaches FF2 than FF1.", "Setup gains time but hold loses margin: hold fails when skew > t_{cq} + t_{min} − t_{h}, at any clock speed.", "Hold is safer, but setup loses time."),
    ],
  },
  "counter.counter": {
    title: "Counter",
    intro: "One count sequence, built two ways: ripple and synchronous.",
    params: [
      p(null, "Bits", "", "How many flip-flops the counter has, counting 0 to 2^n − 1.", "Ripple settles later (n · t_{cq}) and its f_{max} drops fastest.", "Both counters get faster."),
      p(null, "Decode", "", "The count the decoder looks for; DEC should be high only then.", "Pick a count a ripple step passes through (3 bits: 3 → 4 reads 2 and 0) to see a glitch.", "Pick a count no step passes through and the glitch goes away."),
    ],
  },
  "counter.delays": {
    title: "Counter delays",
    intro: "Ripple pays t_{cq} once per bit; synchronous pays it once plus an AND chain.",
    params: [
      p("tcq", "Clock to Q delay", "ns", "How long after a clock edge a flip-flop output changes.", "Ripple settle time grows n times as fast as synchronous.", "Both settle sooner; ripple gains most."),
      p("tsu", "Setup time", "ns", "How long a flip-flop input must be stable before its edge.", "Both minimum periods grow by the same amount.", "Both minimum periods shrink."),
      p("tpd", "Gate delay", "ns", "Propagation delay of one gate (decoder and AND chain).", "The synchronous AND chain, (n − 2) gates, slows down.", "The AND chain and decoder get faster."),
    ],
  },
  "counter.clock": {
    title: "Clock period",
    intro: "Both counters share one clock.",
    params: [
      p(null, "Period T", "ns", "Time between clock edges, shared by both counters.", "More time to settle; a failing counter can recover.", "A counter fails below its minimum period, ripple first."),
    ],
  },
  "seq.path": {
    title: "Reading the path results",
    intro: "Can data from FF1 reach FF2 safely, one clock edge later?",
    bullets: [
      "Setup slack = T + t_{skew} \u2212 t_{su} \u2212 (t_{cq} + t_{max}). Green means the slowest data arrives in time.",
      "Hold slack = t_{cq} + t_{min} \u2212 t_{h} \u2212 t_{skew}. A slower clock never fixes a hold failure.",
      "The shaded band is the setup / hold window around the CLK2 edge. D2 must not change inside it.",
      "A red band means D2 changed inside the window, so Q2 is unknown (hatched X).",
      "Drag the D2 or CLK2 edge to try it. Reset D follows the logic again.",
    ],
  },
  "seq.counter": {
    title: "Ripple and synchronous counters",
    intro: "Same bits, delays and clock, built two ways, so you can compare them.",
    bullets: [
      "Ripple: each stage clocks the next, so delays add. It settles after n \u00b7 t_{cq}.",
      "While it ripples the count is briefly wrong (3 \u2192 4 passes through 2 and 0). A decoder can pulse on it: a glitch.",
      "Synchronous: one clock, so all bits change after one t_{cq}. The AND chain sets the speed limit.",
      "Fails at this clock: the period is shorter than the minimum, so the count has not settled.",
      "Slow motion plays one clock edge through the circuit.",
    ],
  },
  "fsm.timing": {
    title: "State machine timing",
    intro: "Each next-state equation is AND-OR logic between flip-flops. Is it fast enough at this clock?",
    bullets: [
      "A bar runs from the clock edge: t_{cq} first, then each gate on the path.",
      "The vertical line is the required time, T \u2212 t_{su}. Crossing it turns the bar red.",
      "Slack = required time \u2212 arrival time. Worst is the smallest slack.",
      "Max clock frequency is 1 / min period, the T where worst slack is zero.",
      "Hold slack = t_{cq} + shortest logic \u2212 t_{h}, independent of clock speed.",
    ],
    assumptionsHead: "Assumptions behind these numbers",
  },
  "fsm.design": {
    title: "Designing the circuit",
    intro: "Turns the state diagram into flip-flops and gates.",
    bullets: [
      "Binary uses the fewest flip-flops, one-hot one per state with simpler gates, Gray changes one bit per step.",
      "With D flip-flops, D = next state, so each next-state bit is one minimised sum-of-products equation.",
      "Moore outputs depend on state only; Mealy outputs also use the inputs.",
      "Unused state codes are don't-cares, which can simplify the equations.",
      "Cost counts flip-flops, literals and gates. Fewer is smaller hardware.",
    ],
  },
  "logic.timing": {
    title: "Logic and timing",
    intro: "Gates have delays, so changes reach the output at different times.",
    bullets: [
      "The critical path is the slowest input-to-output route; its summed delay sets f_{max}.",
      "Click a gate to change its delay t_{pd}. Start with picks the input values.",
      "A hazard is a brief wrong output when one input changes, from paths of unequal delay.",
      "The consensus fix adds the product term that bridges two neighbouring terms. Use Add consensus term to see it.",
      "In the K-map, a hazard is two adjacent groups that no single group covers.",
    ],
  },
};

/** Which help topic a parameter-panel group opens. */
export function groupHelpKey(kind, title) {
  const t = title.toLowerCase();
  if (kind === "counter") {
    if (t.startsWith("counter")) return "counter.counter";
    if (t.startsWith("delays")) return "counter.delays";
    return "counter.clock";
  }
  if (t.startsWith("flip")) return "path.ff";
  if (t.startsWith("logic")) return "path.logic";
  return "path.clock";
}

/** What each saved change is called in the history. */
export const OP_LABELS = {
  add_state: "added a state",
  add_transition: "added a transition",
  add_gate: "added a gate",
  add_input: "added an input",
  add_output: "added an output",
  connect: "connected two parts",
  disconnect: "removed a connection",
  delete_state: "deleted a state",
  delete_node: "deleted a part",
  move: "moved a part",
  edit: "edited the machine",
  edit_gate: "changed a gate",
  edit_logic: "changed the circuit",
  edit_seq: "changed a value",
  edit_table: "edited the state table",
  fix_hazard: "added the term that stops a glitch",
  from_kmap: "built gates from the K-map",
  reset_d: "reset D",
  set_machine_type: "changed the machine type",
  set_minterms: "changed the K-map",
};
