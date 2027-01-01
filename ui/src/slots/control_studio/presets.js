// Backend goldens (src/electrical_engineer/control_studio/goldens.py GOLDENS), plain names.
export const PRESETS = [
  { id: "pid_dc_motor", title: "PID · DC motor", blurb: "Summing junction, PID, DC motor plant, and scope — the default simulate loop." },
  { id: "unity_first_order", title: "Unity first order", blurb: "Unity feedback around a first-order plant." },
  { id: "lead_compensator", title: "Lead compensator", blurb: "Lead compensator in the loop, for margin work." },
  { id: "two_area_agc", title: "Two-area AGC", blurb: "Aggregate two-area load-frequency control." },
  { id: "open_loop_low_gain", title: "Low-gain open loop", blurb: "Open loop below 0 dB; phase margin is not defined." },
  { id: "p_second_order", title: "P · 2nd-order plant", blurb: "Proportional gain on a second-order plant: underdamped step, about 22% overshoot, and a steady-state offset." },
  { id: "pi_dc_motor", title: "PI · DC motor speed", blurb: "PI control of a DC motor: the integrator drives the steady-state error to zero." },
  { id: "lag_compensator", title: "Lag · steady-state error", blurb: "Gain plus a lag network raises the low-frequency gain and cuts the step error from 50% to 10%." },
  { id: "type1_integrator", title: "Type 1 · integrator", blurb: "An integrator in the loop gives zero step error and a finite ramp error." },
  { id: "delay_pade", title: "Delay · lost phase margin", blurb: "A 0.4 s transport delay (Padé) cuts the phase margin to about 29 degrees." },
];

// Status words are only Verified / Unchecked / Checking (docs/design/DESIGN.md, Honesty rules).
// "Verified" requires the backend to say so: simulate and analyze both return `unchecked: false`.
export function runVerified(sim) {
  if (!sim || sim.ok !== true || sim.unchecked !== false) return false;
  const an = sim.analyze;
  return Boolean(an && an.ok === true && an.unchecked === false);
}

/** Why a run is unchecked: every reason from simulate and analyze, each once. */
export function uncheckedReasons(sim) {
  return [...new Set([...(sim?.unchecked_reasons || []), ...(sim?.analyze?.unchecked_reasons || [])])];
}
