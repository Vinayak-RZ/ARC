// What each block shows inside itself: a stacked fraction in s, or a few parameter lines.
// Pure functions, no React. Text stays plain so it can also be a tooltip.

const SUP = { 2: "²", 3: "³", 4: "⁴" };

export function fmtNum(x, digits = 3) {
  const n = Number(x);
  if (!Number.isFinite(n)) return String(x ?? "");
  if (n === 0) return "0";
  return String(Number(n.toPrecision(digits)));
}

function term(c, pow, digits) {
  const n = Number(c);
  if (!Number.isFinite(n) || n === 0) return null;
  if (pow === 0) return fmtNum(n, digits);
  const sym = pow === 1 ? "s" : `s${SUP[pow] || `^${pow}`}`;
  return n === 1 ? sym : `${fmtNum(n, digits)}${sym}`;
}

// coeffs: highest power first, e.g. [0.2, 1] is 0.2s+1.
export function polyStr(coeffs, digits = 3) {
  const top = coeffs.length - 1;
  const parts = coeffs.map((c, i) => term(c, top - i, digits)).filter(Boolean);
  return parts.length ? parts.join("+").replace(/\+-/g, "−") : "0";
}

function termTex(c, pow, digits) {
  const n = Number(c);
  if (!Number.isFinite(n) || n === 0) return null;
  if (pow === 0) return fmtNum(n, digits);
  const sym = pow === 1 ? "s" : `s^{${pow}}`;
  return n === 1 ? sym : `${fmtNum(n, digits)}${sym}`;
}

// TeX twin of polyStr: [0.2, 1] is 0.2s+1.
export function polyTex(coeffs, digits = 3) {
  const top = coeffs.length - 1;
  const parts = coeffs.map((c, i) => termTex(c, top - i, digits)).filter(Boolean);
  return parts.length ? parts.join("+").replace(/\+-/g, "-") : "0";
}

// A user-typed expression ("s*(s+1)", "s^2+12*s+20") as TeX. Anything odd just renders as typed.
export function exprTex(raw) {
  return String(raw)
    .replace(/\s+/g, "")
    .replace(/\*\*(\d+)/g, "^{$1}")
    .replace(/\^(\d+)/g, "^{$1}")
    .replace(/(\d)\*(?=\d)/g, "$1\\cdot ")
    .replace(/\*/g, "");
}

function stripOuter(raw) {
  let s = String(raw).trim();
  while (s.startsWith("(") && s.endsWith(")")) {
    let depth = 0;
    let wraps = true;
    for (let i = 0; i < s.length - 1; i += 1) {
      if (s[i] === "(") depth += 1;
      if (s[i] === ")") depth -= 1;
      if (depth === 0) {
        wraps = false;
        break;
      }
    }
    if (!wraps) break;
    s = s.slice(1, -1).trim();
  }
  return s;
}

function pretty(s) {
  return s.replace(/\s+/g, "").replace(/\^(\d)/g, (_, d) => SUP[d] || `^${d}`).replace(/\*/g, "");
}

export function tfFraction(tf) {
  const raw = String(tf || "1/(s+1)");
  const at = raw.indexOf("/");
  if (at < 0) return { num: pretty(stripOuter(raw)), den: "1" };
  return { num: pretty(stripOuter(raw.slice(0, at))), den: pretty(stripOuter(raw.slice(at + 1))) };
}

function dcMotorFraction(p, tex = false) {
  const P = tex ? polyTex : polyStr;
  const J = Number(p.J ?? 0.01);
  const b = Number(p.b ?? 0.1);
  const K = Number(p.K ?? 0.01);
  const R = Number(p.R ?? 1);
  const L = Number(p.L ?? 0.5);
  const a2 = L * J;
  if (!a2) return { num: fmtNum(K), den: "s" };
  // K / (LJ s² + (Lb+RJ) s + (Rb+K²)), divided through by LJ so the denominator is monic.
  return {
    num: fmtNum(K / a2, 2),
    den: P([1, (L * b + R * J) / a2, (R * b + K * K) / a2], 2),
  };
}

/**
 * view: { title, frac?: {num, den}, lines?: string[], expo?: string, tip: string }
 * Title is the short kind label; frac/lines/expo are the content shown inside the block.
 */
const SHORT_KIND = {
  transfer_function: "G(s)",
  plant_first_order: "Plant",
  plant_dc_motor: "DC motor",
  plant_agc_area: "AGC area",
  lead: "Lead",
  lag: "Lag",
  lead_lag: "Lead-lag",
  integrator: "Integrator",
  derivative: "Derivative",
  delay: "Delay",
  saturation: "Saturation",
  gain: "Gain",
  step: "Step",
  ramp: "Ramp",
  sine: "Sine",
};

// The block's own label when it has a real one, else a short kind name.
export function blockTitle(type, rawLabel) {
  const l = String(rawLabel || "").trim();
  if (l && l !== type && !l.includes("_")) return l;
  return SHORT_KIND[type] || String(type || "").replace(/^plant_/, "").replace(/_/g, " ");
}

export function blockView(type, params, rawLabel) {
  const p = params || {};
  const title = blockTitle(type, rawLabel);
  switch (type) {
    case "transfer_function": {
      const frac = tfFraction(p.tf);
      return { title, frac, tip: `${frac.num} / ${frac.den}` };
    }
    case "gain": {
      const k = fmtNum(p.k ?? p.gain ?? 1);
      return { title, lines: [`K = ${k}`], tip: `Gain K = ${k}` };
    }
    case "plant_first_order": {
      const k = Number(p.k ?? 1);
      const tau = Number(p.tau ?? 1);
      const frac = { num: fmtNum(k), den: polyStr([tau, 1]) };
      return { title, frac, tip: `${frac.num} / ${frac.den}` };
    }
    case "plant_dc_motor": {
      const frac = dcMotorFraction(p);
      return {
        title,
        frac,
        tip: `K/((Js+b)(Ls+R)+K²) with J=${fmtNum(p.J ?? 0.01)}, b=${fmtNum(p.b ?? 0.1)}, K=${fmtNum(p.K ?? 0.01)}, R=${fmtNum(p.R ?? 1)}, L=${fmtNum(p.L ?? 0.5)}`,
      };
    }
    case "lead": {
      const a = Number(p.alpha ?? 2);
      const t = Number(p.tau ?? 0.1);
      const frac = { num: polyStr([a * t, 1]), den: polyStr([t, 1]) };
      return { title, frac, tip: `Lead α=${fmtNum(a)}, τ=${fmtNum(t)}` };
    }
    case "lag": {
      const b = Number(p.beta ?? 5);
      const t = Number(p.tau ?? 1);
      const frac = { num: polyStr([t, 1]), den: polyStr([b * t, 1]) };
      return { title, frac, tip: `Lag β=${fmtNum(b)}, τ=${fmtNum(t)}` };
    }
    case "lead_lag": {
      const a = fmtNum(p.alpha ?? 2);
      const b = fmtNum(p.beta ?? 5);
      const t = fmtNum(p.tau ?? 0.1);
      const tl = fmtNum(p.tau_lag ?? 1);
      return {
        title,
        lines: [`α ${a} · β ${b}`, `τ ${t} · ${tl}`],
        tip: `Lead-lag α=${a}, τ=${t}; β=${b}, τ lag=${tl}`,
      };
    }
    case "integrator":
      return { title, frac: { num: "1", den: "s" }, tip: "Integrator 1/s" };
    case "derivative":
      return { title, lines: ["s"], tip: "Derivative s" };
    case "delay": {
      const T = fmtNum(p.tau_s ?? p.tau ?? 0.1);
      return { title, expo: `−${T}s`, tip: `Delay e^(−sT), T=${T} s (Padé)` };
    }
    case "saturation": {
      const lo = fmtNum(p.lower ?? -1);
      const hi = fmtNum(p.upper ?? 1);
      return { title, lines: [`${lo} … ${hi}`], tip: `Saturation between ${lo} and ${hi}` };
    }
    case "step":
      return { title, lines: [`A = ${fmtNum(p.amplitude ?? 1)}`], tip: `Step of amplitude ${fmtNum(p.amplitude ?? 1)}` };
    case "ramp":
      return { title, lines: [`slope ${fmtNum(p.slope ?? 1)}`], tip: `Ramp, slope ${fmtNum(p.slope ?? 1)}` };
    case "sine":
      return {
        title,
        lines: [`A ${fmtNum(p.amplitude ?? 1)}`, `${fmtNum(p.frequency_hz ?? 1)} Hz`],
        tip: `Sine, amplitude ${fmtNum(p.amplitude ?? 1)}, ${fmtNum(p.frequency_hz ?? 1)} Hz`,
      };
    case "plant_agc_area": {
      const lines = p.area != null ? [`Area ${p.area}`] : [];
      return { title, lines, tip: p.area != null ? `AGC area ${p.area}` : title };
    }
    default: {
      const skip = new Set(["case", "unit", "order"]);
      const first = Object.entries(p).find(([k, v]) => !skip.has(k) && (typeof v === "number" || typeof v === "string"));
      return { title, lines: first ? [`${first[0]} ${first[1]}`] : [], tip: title };
    }
  }
}

// Blocks whose text does not fit the 72 px slot grow to 96 px, centred on the slot (see .is-wide).
export function isWide(view) {
  const texts = [view.frac?.num, view.frac?.den, ...(view.lines || []), view.expo].filter(Boolean);
  if (!view.frac && !view.expo && String(view.title).length > 7) return true;
  return texts.some((t) => String(t).length > 7);
}

// TeX for what blockView shows: { frac:{num,den}, expo, lines:[...] } with TeX strings, or null when
// a block has nothing typeset (the caller then falls back to the plain text in blockView).
export function blockTex(type, params) {
  const p = params || {};
  switch (type) {
    case "transfer_function": {
      const raw = String(p.tf || "1/(s+1)");
      const at = raw.indexOf("/");
      if (at < 0) return { frac: { num: exprTex(stripOuter(raw)), den: "1" } };
      return { frac: { num: exprTex(stripOuter(raw.slice(0, at))), den: exprTex(stripOuter(raw.slice(at + 1))) } };
    }
    case "gain":
      return { lines: [`K = ${fmtNum(p.k ?? p.gain ?? 1)}`] };
    case "plant_first_order":
      return { frac: { num: fmtNum(Number(p.k ?? 1)), den: polyTex([Number(p.tau ?? 1), 1]) } };
    case "plant_dc_motor":
      return { frac: dcMotorFraction(p, true) };
    case "lead": {
      const a = Number(p.alpha ?? 2);
      const t = Number(p.tau ?? 0.1);
      return { frac: { num: polyTex([a * t, 1]), den: polyTex([t, 1]) } };
    }
    case "lag": {
      const b = Number(p.beta ?? 5);
      const t = Number(p.tau ?? 1);
      return { frac: { num: polyTex([t, 1]), den: polyTex([b * t, 1]) } };
    }
    case "lead_lag":
      return {
        lines: [
          `\\alpha = ${fmtNum(p.alpha ?? 2)},\\ \\beta = ${fmtNum(p.beta ?? 5)}`,
          `\\tau = ${fmtNum(p.tau ?? 0.1)},\\ \\tau_l = ${fmtNum(p.tau_lag ?? 1)}`,
        ],
      };
    case "integrator":
      return { frac: { num: "1", den: "s" } };
    case "derivative":
      return { lines: ["s"] };
    case "delay":
      return { expo: `-${fmtNum(p.tau_s ?? p.tau ?? 0.1)}s` };
    case "saturation":
      return { lines: [`[${fmtNum(p.lower ?? -1)},\\ ${fmtNum(p.upper ?? 1)}]`] };
    case "step":
      return { lines: [`A = ${fmtNum(p.amplitude ?? 1)}`] };
    case "ramp":
      return { lines: [`m = ${fmtNum(p.slope ?? 1)}`] };
    case "sine":
      return { lines: [`A = ${fmtNum(p.amplitude ?? 1)}`, `${fmtNum(p.frequency_hz ?? 1)}\\,\\mathrm{Hz}`] };
    default:
      return null;
  }
}
