// Maps Arc pack ids, lesson areas, and revision lanes to Big colour data-subject keys.
const MAP = {
  circuits: "circuits",
  circuit: "circuits",
  electronics: "electronics",
  electronic: "electronics",
  digital: "electronics",
  signals: "signals",
  signal: "signals",
  control: "control",
  machines: "machines",
  machine: "machines",
  power: "power",
  "power systems": "power",
  power_systems: "power",
  pe: "pe",
  power_electronics: "pe",
  "power electronics": "pe",
  measure: "measure",
  measurements: "measure",
  measurement: "measure",
  maths: "maths",
  math: "maths",
  mathematics: "maths",
  comms: "comms",
  communication: "comms",
  communications: "comms",
  em: "comms",
  "em fields": "comms",
  ml: "ml",
  "machine learning": "ml",
};

export function bcSubject(raw, fallback = "circuits") {
  if (!raw) return fallback;
  const key = String(raw).trim().toLowerCase();
  if (MAP[key]) return MAP[key];
  if (key.includes("power electronic") || key.includes("converter") || key.includes("rectifier") || key.includes("inverter")) return "pe";
  if (key.includes("power") || key.includes("grid") || key.includes("transmission")) return "power";
  if (key.includes("machine") || key.includes("motor") || key.includes("transformer")) return "machines";
  if (key.includes("control") || key.includes("bode") || key.includes("pid") || key.includes("nyquist")) return "control";
  if (key.includes("signal") || key.includes("fourier") || key.includes("laplace") || key.includes("dsp")) return "signals";
  if (key.includes("electron") || key.includes("diode") || key.includes("op-amp") || key.includes("digital") || key.includes("logic") || key.includes("vlsi")) return "electronics";
  if (key.includes("measure") || key.includes("sensor") || key.includes("instrument") || key.includes("bridge")) return "measure";
  if (key.includes("math") || key.includes("calculus") || key.includes("matrix") || key.includes("linear")) return "maths";
  if (key.includes("comm") || key.includes("em") || key.includes("electromagnet") || key.includes("antenna") || key.includes("microwave")) return "comms";
  if (key.includes("ml") || key.includes("machine learn") || key.includes("neural")) return "ml";
  return fallback;
}

const STAGE_COLORS = {
  circuits:    { bg: "#285fc5", on: "#ffffff" },
  electronics: { bg: "#17706f", on: "#ffffff" },
  signals:     { bg: "#dc6d34", on: "#1b2430" },
  control:     { bg: "#b93832", on: "#ffffff" },
  machines:    { bg: "#2f7340", on: "#ffffff" },
  power:       { bg: "#ffc53d", on: "#1b2430" },
  pe:          { bg: "#80502f", on: "#ffffff" },
  measure:     { bg: "#4a596c", on: "#ffffff" },
  maths:       { bg: "#6c5ba8", on: "#ffffff" },
  comms:       { bg: "#a13c66", on: "#ffffff" },
  ml:          { bg: "#56671f", on: "#ffffff" },
};

export function bcStageColors(raw) {
  return STAGE_COLORS[bcSubject(raw)] || STAGE_COLORS.circuits;
}

/** Sync the topbar colour CSS variables on .product-shell while a dynamic stage is mounted. */
export function useStageTopBar(subjectKey) {
  const { bg, on } = bcStageColors(subjectKey);
  return () => {
    const shell = typeof document !== "undefined" ? document.querySelector(".product-shell") : null;
    if (!shell) return undefined;
    shell.style.setProperty("--bc-topbar-bg", bg);
    shell.style.setProperty("--bc-topbar-on", on);
    return () => {
      shell.style.removeProperty("--bc-topbar-bg");
      shell.style.removeProperty("--bc-topbar-on");
    };
  };
}
