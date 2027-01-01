/* Original tunes, made from simple oscillators and noise. No recordings and no one else's music. */
export const STEMS = ["Drums", "Bass", "Chords", "Melody"];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export const TUNES = {
  evening: {
    name: "Slow evening", bpm: 78, swing: 0.15, style: "soft",
    chords: [[53, 57, 60, 64, 67], [52, 55, 59, 62, 67], [50, 53, 57, 60, 64], [48, 52, 55, 59, 62], [53, 57, 60, 64, 67], [52, 55, 59, 62, 66], [50, 53, 57, 60, 64], [43, 53, 57, 59, 64]],
    bass: [41, 40, 38, 36, 41, 40, 38, 43],
    melody: [[0.5, 76, 1], [1.5, 79, 0.5], [2, 81, 1.5], [4.5, 79, 1], [5.5, 74, 1.5], [8.5, 72, 0.5], [9, 74, 0.5], [9.5, 76, 2], [13, 74, 0.5], [13.5, 71, 2], [16.5, 76, 1], [17.5, 79, 0.5], [18, 84, 1.5], [20.5, 83, 1], [21.5, 79, 1.5], [24.5, 77, 0.5], [25, 76, 0.5], [25.5, 74, 1.5], [28.5, 72, 0.5], [29, 74, 2.5]],
  },
  arcade: {
    name: "Arcade", bpm: 124, swing: 0, style: "chip",
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]],
    bass: [33, 29, 36, 31, 33, 29, 38, 28],
    melody: [[0, 76, 0.5], [0.75, 72, 0.5], [1.5, 69, 0.5], [2, 72, 0.5], [2.5, 76, 1], [4, 77, 0.5], [4.75, 76, 0.5], [5.5, 72, 1.5], [8, 79, 0.5], [8.75, 76, 0.5], [9.5, 72, 0.5], [10, 76, 0.5], [10.5, 79, 1], [12, 74, 0.5], [12.75, 71, 0.5], [13.5, 74, 1.5], [16, 76, 0.5], [16.75, 81, 0.5], [17.5, 84, 1.5], [20, 81, 0.5], [20.75, 77, 0.5], [21.5, 81, 1.5], [24, 77, 0.5], [24.75, 74, 0.5], [25.5, 77, 1], [27, 74, 0.5], [28, 76, 0.5], [28.75, 71, 0.5], [29.5, 68, 1.5]],
  },
  morning: {
    name: "Bright morning", bpm: 102, swing: 0.06, style: "wood",
    chords: [[48, 55, 64, 67], [47, 55, 62, 67], [45, 52, 60, 64], [41, 53, 60, 69], [48, 55, 64, 67], [47, 55, 62, 67], [41, 53, 60, 69], [43, 55, 59, 65]],
    bass: [36, 35, 33, 29, 36, 35, 29, 31],
    melody: [[0, 79, 0.5], [0.5, 76, 0.5], [1, 79, 0.5], [2, 84, 1], [3.5, 83, 0.5], [4, 79, 1], [5.5, 74, 0.5], [6, 79, 1.5], [8, 76, 0.5], [8.5, 72, 0.5], [9, 76, 0.5], [10, 81, 1], [11.5, 79, 0.5], [12, 77, 1], [13.5, 72, 0.5], [14, 76, 1.5], [16, 79, 0.5], [16.5, 76, 0.5], [17, 79, 0.5], [18, 86, 1], [19.5, 84, 0.5], [20, 83, 1], [21.5, 79, 0.5], [22, 74, 1.5], [24, 77, 0.5], [24.5, 81, 0.5], [25, 84, 1], [26.5, 81, 0.5], [27, 79, 0.5], [28, 77, 0.5], [28.5, 74, 0.5], [29, 71, 0.5], [30, 74, 1.5]],
  },
};

const LEVEL = { soft: [0.5, 0.25, 0.95, 0.66], chip: [0.4, 0.2, 0.85, 0.5], wood: [0.42, 0.24, 1, 0.56] };
const TAIL = 3;

export function noiseBuffer(ctx, seconds, seed = 7) {
  const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0);
  let s = seed;
  for (let i = 0; i < d.length; i += 1) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
  return b;
}

/** One loop of the tune as four separate signals. Echoes that run past the end are folded onto the start, so it loops cleanly. */
export async function render(tune, rate = 44100) {
  const beat = 60 / tune.bpm, beats = tune.chords.length * 4, loop = Math.round(beats * beat * rate);
  const ctx = new OfflineAudioContext(4, loop + TAIL * rate, rate);
  const merge = ctx.createChannelMerger(4); merge.connect(ctx.destination);
  const noise = noiseBuffer(ctx, 1);
  const room = ctx.createConvolver();
  { const ir = noiseBuffer(ctx, 1.7, 99), d = ir.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] *= (1 - i / d.length) ** 3.2; room.buffer = ir; }
  // Each stem has its own dry level and its own share of room echo.
  const bus = STEMS.map((_, i) => { const g = ctx.createGain(); g.gain.value = LEVEL[tune.style][i]; g.connect(merge, 0, i); return g; });
  const wet = STEMS.map((_, i) => {
    const send = ctx.createGain(); send.gain.value = [0.1, 0, 0.3, 0.34][i];
    if (!send.gain.value) return send;
    const c = ctx.createConvolver(); c.buffer = room.buffer; const soft = ctx.createBiquadFilter(); soft.frequency.value = 3800;
    send.connect(c).connect(soft).connect(bus[i]); return send;
  });
  const at = (b) => { const half = Math.floor(b * 2), rest = b * 2 - half; return (half / 2 + rest / 2 + (half % 2 ? tune.swing : 0)) * beat; };
  const env = (t, peak, attack, decay, out) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + attack + decay); out.forEach((o) => g.connect(o)); return g; };
  const osc = (type, f, t, len, to, cents = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(t); o.stop(t + len); return o; };
  const hiss = (t, len, type, f, q, to) => { const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(); n.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; n.connect(b).connect(to); n.start(t, (t * 0.37) % 0.6, len); };

  const kick = (t, v = 1) => { const g = env(t, v, 0.003, 0.3, [bus[0]]); const o = osc("sine", 48, t, 0.35, g); o.frequency.setValueAtTime(135, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); };
  const snare = (t, v = 1) => { hiss(t, 0.25, "bandpass", 1900, 0.6, env(t, 0.55 * v, 0.002, 0.17, [bus[0], wet[0]])); osc("triangle", 185, t, 0.14, env(t, 0.32 * v, 0.002, 0.1, [bus[0]])); };
  const hat = (t, v = 1, len = 0.045) => hiss(t, len + 0.03, "highpass", 7200, 0.5, env(t, 0.5 * v, 0.001, len, [bus[0]]));

  const low = (t, m, len) => {
    const f = ctx.createBiquadFilter(); f.frequency.value = tune.style === "chip" ? 1100 : 750;
    f.connect(env(t, 0.9, 0.012, len, [bus[1]])); osc("sine", hz(m), t, len + 0.1, f);
    const g = ctx.createGain(); g.gain.value = 0.6; g.connect(f); osc(tune.style === "chip" ? "square" : "triangle", hz(m), t, len + 0.1, g);
  };
  const keys = (t, m, len, v) => { // an electric piano: one sine bending another, brightest as it is struck
    const g = env(t, v, 0.006, len, [bus[2], wet[2]]), o = osc("sine", hz(m), t, len + 0.1, g);
    const bend = ctx.createGain(); bend.gain.setValueAtTime(hz(m) * 1.5, t); bend.gain.exponentialRampToValueAtTime(hz(m) * 0.12, t + 0.5); bend.connect(o.frequency); osc("sine", hz(m), t, len + 0.1, bend);
  };
  const lead = (t, m, len, v) => {
    const chip = tune.style === "chip", wood = tune.style === "wood", ring = wood ? 0.55 : chip ? len * beat + 0.12 : len * beat + 0.7;
    const f = ctx.createBiquadFilter(); f.frequency.value = chip ? 3600 : 3000;
    f.connect(env(t, v, wood ? 0.002 : 0.012, ring, [bus[3], wet[3]]));
    osc(chip ? "square" : "sine", hz(m), t, ring + 0.1, f);
    const g = ctx.createGain(); g.gain.value = wood ? 0.3 : chip ? 0 : 0.28; g.connect(f); osc(wood ? "sine" : "triangle", hz(m) * (wood ? 4 : 1), t, ring + 0.1, g, wood ? 0 : 6);
  };

  for (let bar = 0; bar < tune.chords.length; bar += 1) {
    const b = bar * 4, chord = tune.chords[bar], root = tune.bass[bar];
    if (tune.style === "soft") {
      kick(at(b)); kick(at(b + 2.5), 0.8); if (bar % 2) kick(at(b + 1.75), 0.5); snare(at(b + 1), 0.8); snare(at(b + 3), 0.85); if (bar % 4 === 3) snare(at(b + 3.75), 0.35);
      for (let i = 0; i < 8; i += 1) hat(at(b + i / 2), i % 2 ? 0.55 : 0.95, i === 7 ? 0.16 : 0.04);
      low(at(b), root, 1.3 * beat + 0.3); low(at(b + 1.5), root + 12, 0.5); low(at(b + 2.5), root + 7, 1.2 * beat);
      chord.forEach((m, i) => { keys(at(b) + i * 0.014, m, 2.2, 0.2); keys(at(b + 2.5) + i * 0.01, m, 1.3, 0.13); });
    } else if (tune.style === "chip") {
      for (let i = 0; i < 4; i += 1) { kick(at(b + i), 0.95); hat(at(b + i + 0.5), 1, 0.09); hat(at(b + i + 0.25), 0.4); hat(at(b + i + 0.75), 0.4); } snare(at(b + 1), 0.8); snare(at(b + 3), 0.8);
      for (let i = 0; i < 8; i += 1) low(at(b + i / 2), root + (i % 2 ? 12 : 0), 0.2);
      for (let i = 0; i < 16; i += 1) { const t = at(b + i / 4), f = ctx.createBiquadFilter(); f.frequency.value = 2600; f.connect(env(t, 0.34, 0.004, 0.16, [bus[2], wet[2]])); osc("square", hz(chord[i % chord.length] + (i % 6 > 2 ? 24 : 12)), t, 0.2, f); }
    } else {
      kick(at(b)); kick(at(b + 1.5), 0.6); kick(at(b + 2), 0.9); snare(at(b + 1), 0.55); snare(at(b + 3), 0.6); for (let i = 0; i < 8; i += 1) hat(at(b + i / 2), i % 2 ? 0.9 : 0.35, 0.05);
      low(at(b), root + 12, 0.7); low(at(b + 1.5), root + 12, 0.35); low(at(b + 2), root + 19, 0.5); low(at(b + 3), root + 12, 0.5);
      [0, 1, 2, 3, 2, 1, 3, 2].forEach((n, i) => keys(at(b + i / 2), chord[n], 1.1, n ? 0.34 : 0.26));
    }
  }
  tune.melody.forEach(([b, m, len], i) => lead(at(b), m, len, 0.5 + (i % 3 === 0 ? 0.1 : 0)));

  const out = await ctx.startRendering();
  return STEMS.map((_, c) => { const all = out.getChannelData(c), one = all.slice(0, loop); for (let i = 0; i < all.length - loop; i += 1) one[i] += all[loop + i]; return one; });
}

