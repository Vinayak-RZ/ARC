/** What each engine unlocks and how to install it. Used by Settings, Circuit Studio and the first-start steps. */

export const SYSTEMS = [
  { id: "windows", label: "Windows" },
  { id: "mac", label: "Mac" },
  { id: "linux", label: "Linux" },
];

export function detectSystem() {
  const p = typeof navigator !== "undefined" ? navigator.platform || "" : "";
  if (/win/i.test(p)) return "windows";
  return /mac|iphone|ipad/i.test(p) ? "mac" : "linux";
}

/** The same pip command on every system. */
const pip = (pkg) => {
  const steps = [{ label: "In the Python environment you run Arc from:", text: `pip install ${pkg}` }];
  return { windows: steps, mac: steps, linux: steps };
};

/** ngspice is a program, not a Python package, so each system uses its own package manager. */
const NGSPICE = {
  windows: [
    {
      label: "In PowerShell. Only if you do not have the Scoop installer yet (needs Git):",
      text: "Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser\nInvoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression",
    },
    { label: "Then install ngspice:", text: "scoop bucket add extras; scoop install extras/ngspice" },
  ],
  mac: [{ label: "In Terminal, with Homebrew:", text: "brew install ngspice" }],
  linux: [{ label: "In a terminal, on Debian or Ubuntu:", text: "sudo apt-get install -y ngspice" }],
};

const ENGINE_HELP = [
  { match: "numeric", plain: "Basic calculations", unlocks: "Algebraic checks on every workflow." },
  { match: "spice", plain: "Circuit simulation (ngspice or LTspice)", unlocks: "Runs your circuits and plots their waveforms.", install: NGSPICE },
  { match: "control", plain: "Control systems", unlocks: "Step, Bode and margin checks in Control Studio.", install: pip("control") },
  { match: "pandapower", plain: "Power systems (pandapower)", unlocks: "Load flow and fault studies.", install: pip("pandapower") },
  { match: "matlab", plain: "MATLAB", unlocks: "Optional second opinion through Arc.", note: "Needs a licensed MATLAB on this machine. Arc works without it." },
  { match: "simulink", plain: "Simulink", unlocks: "Optional plant models through Arc.", note: "Needs the Simulink Agentic Toolkit. Arc works without it." },
];

export function helpFor(name) {
  const n = name.toLowerCase();
  return ENGINE_HELP.find((h) => n.includes(h.match)) || { plain: name, unlocks: "" };
}

/** MATLAB and Simulink are licensed extras, so they never count as missing. */
export function engineSummary(engines) {
  const core = (engines || []).filter((e) => !e.optional);
  return { core, ready: core.filter((e) => e.available).length, total: core.length };
}
