/**
 * The signal bench: blocks wired into a chain, each with a live output.
 * One second of signal on a fixed grid, computed here in the browser. Sources use whole frequencies,
 * so the second repeats without a seam and every spectrum line falls exactly on a bin.
 */
export const RATE = 8192; // samples in one second; a power of two for the FFT

const TAU = 2 * Math.PI;

/** p: [key, name, min, max, step, start, unit] or [key, name, [[id, label]], , , start] */
export const BLOCKS = {
  sine: { name: "Sine", group: "Sources", inputs: 0, params: [["f", "Frequency", 1, 100, 1, 5, "Hz"], ["a", "Amplitude", 0, 2, 0.05, 1, ""], ["ph", "Phase", -180, 180, 5, 0, "°"]] },
  square: { name: "Square", group: "Sources", inputs: 0, params: [["f", "Frequency", 1, 50, 1, 3, "Hz"], ["a", "Amplitude", 0, 2, 0.05, 1, ""]] },
  triangle: { name: "Triangle", group: "Sources", inputs: 0, params: [["f", "Frequency", 1, 50, 1, 3, "Hz"], ["a", "Amplitude", 0, 2, 0.05, 1, ""]] },
  pulse: { name: "Pulse", group: "Sources", inputs: 0, params: [["at", "Starts at", 0, 0.9, 0.01, 0.2, "s"], ["w", "Width", 0.01, 0.8, 0.01, 0.2, "s"], ["a", "Height", 0, 2, 0.05, 1, ""]] },
  noise: { name: "Noise", group: "Sources", inputs: 0, params: [["a", "Amplitude", 0, 1, 0.05, 0.3, ""]] },
  add: { name: "Add", group: "Combine", inputs: 3, params: [] },
  multiply: { name: "Multiply", group: "Combine", inputs: 2, params: [] },
  gain: { name: "Gain", group: "Change", inputs: 1, params: [["k", "Gain", -4, 4, 0.1, 2, "×"]] },
  delay: { name: "Delay", group: "Change", inputs: 1, params: [["t", "Delay", 0, 0.5, 0.005, 0.05, "s"]] },
  rectify: { name: "Rectify", group: "Change", inputs: 1, params: [] },
  lowpass: { name: "Low-pass", group: "Change", inputs: 1, params: [["fc", "Cutoff", 1, 200, 1, 10, "Hz"], ["order", "Order", 2, 8, 2, 4, ""]] },
  highpass: { name: "High-pass", group: "Change", inputs: 1, params: [["fc", "Cutoff", 1, 200, 1, 10, "Hz"], ["order", "Order", 2, 8, 2, 4, ""]] },
  sample: { name: "Sampler", group: "Change", inputs: 1, params: [["fs", "Sampling rate", 2, 200, 1, 20, "Hz"]] },
};

export const startsOf = (type) => Object.fromEntries(BLOCKS[type].params.map((row) => [row[0], row[5]]));

/** One Butterworth low- or high-pass section (bilinear transform). */
function biquad(x, fc, q, high) {
  const w = (TAU * fc) / RATE;
  const alpha = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const a0 = 1 + alpha;
  const b1 = (high ? -(1 + c) : 1 - c) / a0;
  const b0 = (high ? (1 + c) / 2 : (1 - c) / 2) / a0;
  const a1 = (-2 * c) / a0;
  const a2 = (1 - alpha) / a0;
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  // Run the repeating second until the filter has settled, and keep the last run. Low cutoffs settle slowly.
  for (let turn = 0; turn < 2 + Math.ceil(12 / fc); turn += 1) {
    for (let i = 0; i < x.length; i += 1) {
      const out = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = out;
      y[i] = out;
    }
  }
  return y;
}

function filter(x, { fc, order }, high) {
  let y = x;
  for (let k = 0; k < order / 2; k += 1) y = biquad(y, fc, 1 / (2 * Math.cos((Math.PI * (2 * k + 1)) / (2 * order))), high);
  return y;
}

const fill = (fn) => Float64Array.from({ length: RATE }, (_, i) => fn(i / RATE, i));

/** Noise up to 200 Hz, so the scopes can show all of it: one cosine per whole frequency, each at a scattered phase. */
let unitNoise = null;
function noise() {
  if (unitNoise) return unitNoise;
  let s = 12345;
  const parts = Array.from({ length: 200 }, (_, k) => { s = (s * 16807) % 2147483647; return [k + 1, (TAU * s) / 2147483647]; });
  // Scaled to the strength of an even scatter between -1 and 1.
  const each = Math.sqrt(2 / (3 * parts.length));
  unitNoise = fill((t) => parts.reduce((sum, [f, ph]) => sum + each * Math.cos(TAU * f * t + ph), 0));
  return unitNoise;
}

function output(type, p, ins) {
  const [x, y, z] = ins;
  switch (type) {
    case "sine": return fill((t) => p.a * Math.sin(TAU * p.f * t + (p.ph * Math.PI) / 180));
    case "square": return fill((t) => ((t * p.f) % 1 < 0.5 ? p.a : -p.a));
    case "triangle": return fill((t) => p.a * (1 - 4 * Math.abs(((t * p.f + 0.25) % 1) - 0.5)));
    case "pulse": return fill((t) => (t >= p.at && t < p.at + p.w ? p.a : 0));
    case "noise": return noise().map((v) => p.a * v);
    case "add": return fill((_, i) => x[i] + y[i] + z[i]);
    case "multiply": return fill((_, i) => x[i] * y[i]);
    case "gain": return fill((_, i) => p.k * x[i]);
    case "delay": { const n = Math.round(p.t * RATE); return fill((_, i) => x[(i - n + RATE) % RATE]); }
    case "rectify": return fill((_, i) => Math.abs(x[i]));
    case "lowpass": return filter(x, p, false);
    case "highpass": return filter(x, p, true);
    case "sample": return fill((t) => x[Math.round(Math.floor(t * p.fs + 1e-9) * (RATE / p.fs)) % RATE]);
    default: throw new Error(`no block called ${type}`);
  }
}

/**
 * Every block's output. `wires` are { source, target, input }. An input with nothing on it is silent.
 * A loop has no answer here, so the blocks in it are listed in `looped`.
 */
export function run(blocks, wires) {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const out = new Map();
  const looped = new Set();
  const silent = new Float64Array(RATE);
  const visit = (id, path) => {
    if (out.has(id)) return out.get(id);
    if (path.has(id)) { const chain = [...path]; for (const p of chain.slice(chain.indexOf(id))) looped.add(p); return silent; }
    path.add(id);
    const block = byId.get(id);
    const ins = Array.from({ length: BLOCKS[block.type].inputs }, (_, k) => {
      const wire = wires.find((w) => w.target === id && w.input === k && byId.has(w.source));
      return wire ? visit(wire.source, path) : silent;
    });
    path.delete(id);
    const y = output(block.type, block.params, ins);
    out.set(id, y);
    return y;
  };
  for (const b of blocks) visit(b.id, new Set());
  return { out, looped };
}

/** Size of each whole frequency in the second, up to `top` Hz: a sine of amplitude A shows as A. */
export function spectrum(x, top = 200) {
  const n = x.length;
  const re = Float64Array.from(x);
  const im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= n; len *= 2) {
    const step = -TAU / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k += 1) {
        const c = Math.cos(step * k), s = Math.sin(step * k);
        const a = i + k, b = a + len / 2;
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
  return Array.from({ length: top + 1 }, (_, k) => ((k ? 2 : 1) * Math.hypot(re[k], im[k])) / n);
}

const block = (id, type, x, y, params = {}) => ({ id, type, x, y, params: { ...startsOf(type), ...params } });
const wire = (source, target, input = 0) => ({ source, target, input });

/** Things to start from. `span` is how many seconds the scopes show; `probe` is the block opened first. */
export const EXPERIMENTS = {
  noisy: {
    name: "Clean a noisy tone", span: 1, probe: "f",
    try: "Drag the cutoff down until the noise is gone. Keep going and the tone goes too.",
    blocks: [block("s", "sine", 0, 0, { f: 4 }), block("n", "noise", 0, 150, { a: 0.6 }), block("m", "add", 240, 60), block("f", "lowpass", 450, 60, { fc: 150 })],
    wires: [wire("s", "m", 0), wire("n", "m", 1), wire("m", "f")],
  },
  square: {
    name: "Build a square wave", span: 1, probe: "m",
    try: "These three sines are the start of a square wave. Change one and watch the corners.",
    blocks: [block("a", "sine", 0, 0, { f: 2, a: 1.25 }), block("b", "sine", 0, 130, { f: 6, a: 0.4 }), block("c", "sine", 0, 260, { f: 10, a: 0.25 }), block("m", "add", 270, 130)],
    wires: [wire("a", "m", 0), wire("b", "m", 1), wire("c", "m", 2)],
  },
  radio: {
    name: "Send a tone by AM radio", span: 1, probe: "x",
    try: "Multiplying by the carrier moves the tone up beside 60 Hz. Multiplying again brings it back.",
    blocks: [block("s", "sine", 0, 0, { f: 3 }), block("c", "sine", 0, 150, { f: 60 }), block("x", "multiply", 240, 60), block("r", "multiply", 450, 60), block("f", "lowpass", 660, 60, { fc: 8 })],
    wires: [wire("s", "x", 0), wire("c", "x", 1), wire("x", "r", 0), wire("c", "r", 1), wire("r", "f")],
  },
  alias: {
    name: "Sample too slowly", span: 1, probe: "f",
    try: "13 Hz sampled 16 times a second comes back as 3 Hz. Raise the sampling rate past 26, and the cutoff above 13, to get the real tone back.",
    blocks: [block("s", "sine", 0, 0, { f: 13 }), block("h", "sample", 240, 0, { fs: 16 }), block("f", "lowpass", 450, 0, { fc: 8, order: 8 })],
    wires: [wire("s", "h"), wire("h", "f")],
  },
};

/**
 * How alike two seconds of signal are, from 0 to 1, allowing for delay: a filter that only makes a tone
 * late has not spoiled it. `shift` is the delay (in samples) that lines the target up with the output.
 */
export function match(y, target, every = 8) {
  const n = RATE / every;
  let yy = 0, tt = 0;
  for (let i = 0; i < n; i += 1) { yy += y[i * every] ** 2; tt += target[i * every] ** 2; }
  let best = -Infinity, lag = 0;
  for (let l = 0; l < n; l += 1) {
    let dot = 0;
    for (let i = 0; i < n; i += 1) dot += y[((i + l) % n) * every] * target[i * every];
    if (dot > best) { best = dot; lag = l; }
  }
  const error = Math.sqrt(Math.max(0, yy + tt - 2 * best) / n);
  const size = Math.sqrt(tt / n) || 1;
  return { score: Math.max(0, 1 - error / size), shift: lag * every };
}

/** Games: make the chosen output look like the target. `need` is the match that wins. */
export const GAMES = {
  rescue: {
    ...EXPERIMENTS.noisy,
    name: "Rescue the tone", need: 0.85, goal: "A 4 Hz tone is buried in noise. Filter it until it matches the dashed wave.",
    target: () => output("sine", { f: 4, a: 1, ph: 0 }, []),
  },
  square: {
    name: "Make it square", need: 0.72, goal: "Add more sines until the output turns square. Each one must be a faster, smaller copy.",
    target: () => output("square", { f: 2, a: 1 }, []),
    probe: "m", span: 1,
    blocks: [block("a", "sine", 0, 0, { f: 2, a: 1.25 }), block("b", "sine", 0, 130, { f: 3, a: 0 }), block("c", "sine", 0, 260, { f: 4, a: 0 }), block("m", "add", 270, 130)],
    wires: [wire("a", "m", 0), wire("b", "m", 1), wire("c", "m", 2)],
  },
  chord: {
    name: "Copy the mystery chord", need: 0.92, goal: "Two tones make the dashed wave. Find both. The bars show which frequencies to hunt.",
    target: () => fill((t) => Math.sin(TAU * 3 * t) + 0.5 * Math.sin(TAU * 11 * t)),
    probe: "m", span: 1,
    blocks: [block("a", "sine", 0, 0, { f: 6, a: 1 }), block("b", "sine", 0, 150, { f: 8, a: 1 }), block("m", "add", 270, 70)],
    wires: [wire("a", "m", 0), wire("b", "m", 1)],
  },
  alias: {
    ...EXPERIMENTS.alias,
    name: "Catch the real tone", need: 0.85, goal: "The output should be a 13 Hz tone, but sampling turned it into something else. Fix it.",
    target: () => output("sine", { f: 13, a: 1, ph: 0 }, []),
  },
};
