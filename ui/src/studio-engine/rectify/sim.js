/**
 * A rectifier followed through one mains cycle in its steady state: ideal devices, a resistor as the load,
 * and optionally a capacitor across it or a coil in series. Angles are in degrees.
 * Supply volts are rms: phase to neutral for one phase, line to line for three.
 */
export const STEPS = 1440; // per mains cycle

export const TOPOLOGIES = {
  half: { name: "Half wave", legs: 1, bridge: false, three: false },
  bridge: { name: "Bridge", legs: 2, bridge: true, three: false },
  half3: { name: "3-phase half", legs: 3, bridge: false, three: true },
  bridge3: { name: "3-phase bridge", legs: 3, bridge: true, three: true },
};

/** Voltage of each supply leg at an angle. */
export function legs(topology, vrms, deg) {
  const t = TOPOLOGIES[topology];
  const rad = (d) => (d * Math.PI) / 180;
  if (t.three) return [0, 1, 2].map((k) => ((Math.SQRT2 * vrms) / Math.sqrt(3)) * Math.sin(rad(deg - 120 * k)));
  const v = Math.SQRT2 * vrms * Math.sin(rad(deg));
  return t.bridge ? [v / 2, -v / 2] : [v];
}

/** The device of the upper (or lower) row that was fired last, and how long ago. */
function lastFired(t, deg, alpha, lower) {
  const step = t.three ? 120 : 180;
  const first = (t.three ? 30 : 0) + alpha + (lower ? 180 : 0);
  const turn = Math.floor((deg - first) / step + 1e-9);
  const count = t.three ? 3 : 2;
  // Lower device k fires half a cycle after upper device k, on the same leg.
  const k = ((turn % count) + count) % count;
  return { k, since: deg - first - turn * step };
}

/**
 * p: { topology, vrms, f, alpha, r, filter: "none" | "cap" | "coil", c, l }.
 * Returns one cycle of samples and what the meters would show.
 */
export function solve(p) {
  const t = TOPOLOGIES[p.topology];
  const dt = 1 / (p.f * STEPS);
  const window = t.three ? 120 : 180;
  let on = false, i = 0, vc = 0;
  const run = (record) => {
    const out = record ? [] : null;
    for (let n = 0; n < STEPS; n += 1) {
      const deg = (360 * n) / STEPS;
      const v = legs(p.topology, p.vrms, deg);
      const up = t.legs === 1 ? { k: 0, since: (((deg - p.alpha) % 360) + 360) % 360 } : lastFired(t, deg, p.alpha, false);
      const down = t.bridge ? lastFired(t, deg, p.alpha, true) : null;
      const vs = v[up.k] - (down ? v[down.k] : 0);
      // A device starts only while its gate is driven; once carrying current it needs no gate.
      const gated = up.since < window && (!down || down.since < window);
      let vo = 0, source = 0;
      if (p.filter === "cap") {
        const decayed = vc * Math.exp(-dt / (p.r * p.c));
        if (gated && vs > decayed) on = true;
        if (on) {
          source = (p.c * (vs - vc)) / dt + vs / p.r;
          if (source <= 0) { on = false; source = 0; }
        }
        vc = on ? vs : decayed;
        vo = vc;
        i = on ? source : 0;
      } else if (p.filter === "coil") {
        if (gated && vs > 0) on = true;
        if (on) {
          const full = vs / p.r;
          i = full + (i - full) * Math.exp((-p.r * dt) / p.l);
          if (i <= 0) { i = 0; on = false; }
        }
        vo = on ? vs : 0;
        source = i;
      } else {
        on = vs > 0 && (on || gated);
        vo = on ? vs : 0;
        i = vo / p.r;
        source = i;
      }
      if (record) out.push({ deg, legs: v, vo, io: p.filter === "cap" ? vo / p.r : i, source, on, up: up.k, down: down ? down.k : null });
      // Behind a coil the load sees the current through its resistance, not the voltage the devices put out.
      if (record) out[n].load = p.filter === "coil" ? i * p.r : vo;
    }
    return out;
  };
  for (let n = 0; n < 400; n += 1) {
    const before = [i, vc];
    run(false);
    if (n > 2 && (p.filter === "cap" || Math.abs(i - before[0]) < 1e-6 * (1 + Math.abs(i))) && Math.abs(vc - before[1]) < 1e-6 * (1 + vc)) break;
  }
  const samples = run(true);
  let sum = 0, amps = 0, lo = Infinity, hi = -Infinity, carrying = 0;
  for (const s of samples) {
    sum += s.vo; amps += s.io; carrying += s.on ? 1 : 0;
    lo = Math.min(lo, s.load); hi = Math.max(hi, s.load);
  }
  const mean = sum / STEPS;
  return { samples, mean, current: amps / STEPS, ripple: hi - lo, stops: carrying < STEPS - 2 };
}

/** The textbook mean output on a plain resistor: a second way to the same number. */
export function formula(p) {
  const a = (p.alpha * Math.PI) / 180;
  const vm = Math.SQRT2 * p.vrms;
  if (p.topology === "half") return (vm / (2 * Math.PI)) * (1 + Math.cos(a));
  if (p.topology === "bridge") return (vm / Math.PI) * (1 + Math.cos(a));
  const ph = vm / Math.sqrt(3);
  if (p.topology === "half3") return p.alpha <= 30 ? ((3 * Math.sqrt(3) * ph) / (2 * Math.PI)) * Math.cos(a) : ((3 * ph) / (2 * Math.PI)) * (1 + Math.cos(Math.min(Math.PI, a + Math.PI / 6)));
  return p.alpha <= 60 ? ((3 * vm) / Math.PI) * Math.cos(a) : ((3 * vm) / Math.PI) * (1 + Math.cos(Math.min(Math.PI, a + Math.PI / 3)));
}

/** Games to try, each met on the stated supply. */
export const MISSIONS = [
  { id: "dim", name: "Dim to half", topology: "bridge", brief: "Dim the lamp: bring the average to 104 V, half of full.", check: (p, m) => p.topology === "bridge" && p.filter === "none" && Math.abs(m.mean / 103.5 - 1) <= 0.03, target: 103.5 },
  { id: "smooth", name: "Stop the flicker", topology: "bridge", brief: "Stop the lamp flickering: ripple under 10% of the average.", check: (p, m) => p.topology === "bridge" && m.mean > 150 && m.ripple / m.mean <= 0.1 },
  { id: "bare", name: "Smooth with no parts", topology: "bridge3", brief: "Get the ripple under 15% with no capacitor and no coil.", check: (p, m) => p.filter === "none" && m.mean > 150 && m.ripple / m.mean <= 0.15 },
];
