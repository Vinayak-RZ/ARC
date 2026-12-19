const SUBJECT_TAGS = {
  "solve-circuit-problem": "Circuits",
  "simulate-circuit": "Circuits",
  "simulate-after-confirm": "Circuits",
  "run-spice": "Circuits",
  "photo-to-netlist": "Circuits",
  "digital-control-verify": "Control",
  "run-python-control": "Control",
  "lti-analysis": "Control",
  "compose-from-parts": "Control",
  "solve-control-problem": "Control",
  "series-rlc-transient": "Circuits",
  "unmatched-cosolver": "General",
  "explain-circuits": "Circuits",
  "explain-signals": "Signals",
  "explain-control": "Control",
  "explain-power": "Power",
};

export function subjectTag(run) {
  const recipe = String(run?.recipe_id || "").trim();
  // The server sometimes fills subject with the workflow id ("Series Rlc Transient"); that is not a subject.
  const leaked = run?.subject && recipe && String(run.subject).toLowerCase().replace(/[_\s]+/g, "-") === recipe.toLowerCase();
  if (run?.subject && !leaked) return run.subject;
  if (recipe && SUBJECT_TAGS[recipe]) return SUBJECT_TAGS[recipe];
  if (recipe.includes("control")) return "Control";
  if (recipe.includes("power")) return "Power";
  if (recipe.includes("circuit")) return "Circuits";
  if (recipe.includes("signal")) return "Signals";
  if (String(run?.id || "").startsWith("cs-")) return "Control";
  const r = recipe.toLowerCase();
  const RULES = [
    ["Control", /control|bode|pid|lti|step|nyquist|routh/],
    ["Power electronics", /rectifier|buck|boost|inverter|converter|dcdc/],
    ["Power", /power|smib|swing|fault|dispatch|agc|relay|load-?flow/],
    ["Signals", /signal|fft|fourier|convol|sampling|alias/],
    ["Measurements", /bridge|meter|measure/],
    ["Machines", /machine|transformer|induction|motor|dc-drive/],
    ["Circuits", /circuit|rlc|divider|thevenin|spice|op-?amp|transient|netlist|photo/],
  ];
  const hit = RULES.find(([, re]) => re.test(r));
  return hit ? hit[0] : "General";
}

export function displayTitle(run) {
  const title = String(run?.display_title || run?.title || "").trim();
  if (title && title !== run?.id) return title;
  const recipe = String(run?.recipe_id || "");
  if (recipe === "solve-circuit-problem") return "Voltage divider · Vout";
  if (String(run?.id || "").startsWith("cs-")) return "PID on DC motor";
  if (recipe === "unmatched-cosolver") return "Open question";
  if (recipe.startsWith("explain-")) {
    const subj = recipe.replace("explain-", "").replace(/-/g, " ");
    return `${subj.charAt(0).toUpperCase()}${subj.slice(1)} explanation`;
  }
  if (recipe) return recipe.replace(/-/g, " ");
  return "Untitled run";
}

export function runIdHint(run) {
  return String(run?.id || "");
}
