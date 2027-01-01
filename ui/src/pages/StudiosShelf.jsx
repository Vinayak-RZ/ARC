import { useCallback, useEffect, useRef, useState } from "react";
import { isYours, yoursFirst } from "../onboarding/profile.js";
import "./studios-shelf.css";

/* Faithful React port of design-system/references/pages/studios/c.html.
   Twelve vertical colour-spine blocks with live formula curves, interactive sliders,
   gentle idle sway, and direct navigation into every real ARC studio. */

const PI = Math.PI;
const TAU = 2 * PI;
const INK = "#16202c";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const line = (f, n = 420, a = 0, b = 1) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / n;
    return [x, f(x)];
  });
const num = (v, d = 0) => v.toFixed(d).replace("-", "\u2212");
const dstr = (p) => p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("");
const walk = (pts, n = 420) => {
  let len = 0;
  const d = pts.map((p, i) => {
    const q = i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0;
    len += q;
    return q;
  });
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const k = Math.max(1, Math.round((n * d[i]) / len));
    for (let j = 1; j <= k; j++) out.push([lerp(pts[i - 1][0], pts[i][0], j / k), lerp(pts[i - 1][1], pts[i][1], j / k)]);
  }
  return out;
};
const step2 = (t, wn, z, k = 1) => {
  if (z < 0.9999) {
    const wd = wn * Math.sqrt(1 - z * z);
    const s = z * wn;
    return k * (1 - Math.exp(-s * t) * (Math.cos(wd * t) + (s / wd) * Math.sin(wd * t)));
  }
  if (z < 1.0001) return k * (1 - Math.exp(-wn * t) * (1 + wn * t));
  const q = Math.sqrt(z * z - 1);
  const a = wn * (z - q);
  const b = wn * (z + q);
  return k * (1 - (b * Math.exp(-a * t) - a * Math.exp(-b * t)) / (b - a));
};

const MOTOR = { volts: 400, poles: 4, hz: 50, r1: 0.6, x1: 1.1, r2: 0.4, x2: 1.1, xm: 40 };
const syncRpm = (m) => (120 * m.hz) / m.poles;
const thev = (m) => {
  const d = m.r1 ** 2 + (m.x1 + m.xm) ** 2;
  return {
    v: ((m.volts / Math.sqrt(3)) * m.xm) / Math.sqrt(d),
    r: (m.r1 * m.xm ** 2) / d,
    x: (m.xm * (m.r1 ** 2 + m.x1 * (m.x1 + m.xm))) / d,
  };
};
const torqueAt = (m, s) => {
  if (Math.abs(s) < 1e-9) return 0;
  const t = thev(m);
  const ws = (TAU * syncRpm(m)) / 60;
  return (3 * t.v ** 2 * (m.r2 / s)) / (ws * ((t.r + m.r2 / s) ** 2 + (t.x + m.x2) ** 2));
};
const breakdownOf = (m) => {
  const t = thev(m);
  const s = m.r2 / Math.hypot(t.r, t.x + m.x2);
  return { s, t: torqueAt(m, Math.min(1, s)) };
};
const slipFor = (m, load) => {
  const b = breakdownOf(m);
  if (load > b.t) return null;
  let lo = 0;
  let hi = Math.min(1, b.s);
  for (let i = 0; i < 50; i++) {
    const c = (lo + hi) / 2;
    if (torqueAt(m, c) < load) lo = c;
    else hi = c;
  }
  return hi;
};
const circlePts = (cx, cy, r, a, from, to, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const th = lerp(from, to, i / n);
    return [cx + (r * Math.cos(th)) / a, cy + r * Math.sin(th)];
  });

const COL = {
  circuit: "#285fc5",
  control: "#b93a34",
  digital: "#17706f",
  signals: "#e07a3f",
  dcdc: "#8a5a3c",
  rectifier: "#74492f",
  inverter: "#94634a",
  machine: "#35773f",
  power: "#d9a02b",
  smith: "#1f4fa8",
  bridge: "#59697c",
  meter: "#465568",
};
const DARK_ON = { signals: 1, power: 1 };
/** The subject each studio belongs to, so favourites can come first. */
const SUBJECT_OF = {
  circuit: "circuits",
  control: "control",
  digital: "electronics",
  signals: "signals",
  dcdc: "pe",
  rectifier: "pe",
  inverter: "pe",
  machine: "machines",
  power: "power",
  smith: "comms",
  bridge: "measure",
  meter: "measure",
};

const STUDIOS = [
  {
    id: "circuit",
    routeTab: "circuits",
    name: "Circuit",
    knob: ["Resistor", "Ω", 10, 190, 5, 40],
    shape(R) {
      const wn = 1e4;
      const z = R / 200;
      const T = 2.4e-3;
      const tp = PI / (wn * Math.sqrt(1 - z * z));
      const k = 0.52;
      return {
        main: line((x) => 0.04 + k * step2(x * T, wn, z)),
        ghost: [[[0, 0.04 + k], [1, 0.04 + k]]],
        at: [tp / T, 0.04 + k * step2(tp, wn, z)],
        say: R > 150 ? "It settles almost without a bounce." : `The voltage bounces ${num(100 * Math.exp((-z * PI) / Math.sqrt(1 - z * z)))}% too high.`,
      };
    },
  },
  {
    id: "control",
    routeTab: "control",
    name: "Control",
    knob: ["Gain", "", 10, 200, 1, 90],
    shape(K) {
      const wn = Math.sqrt(20 + 2 * K);
      const z = 6 / wn;
      const f = K / (10 + K);
      const T = 1.6;
      const tp = PI / (wn * Math.sqrt(1 - z * z));
      const k = 0.6;
      return {
        main: line((x) => 0.04 + k * step2(x * T, wn, z, f)),
        ghost: [[[0, 0.04 + k], [1, 0.04 + k]]],
        at: [Math.min(1, tp / T), 0.04 + k * step2(tp, wn, z, f)],
        say: `The motor settles at ${num(100 * f)}% of the speed you asked for.`,
      };
    },
  },
  {
    id: "digital",
    routeTab: "digital",
    name: "Digital",
    knob: ["Number", "", 0, 15, 1, 10],
    shape(n) {
      const b = [3, 2, 1, 0].map((i) => (n >> i) & 1);
      const y = (v) => (v ? 0.82 : 0.12);
      const c = [[0, 0.12]];
      b.forEach((v, i) => {
        const x0 = 0.1 + i * 0.2;
        const x1 = x0 + 0.2;
        c.push([x0, c[c.length - 1][1]], [x0, y(v)], [x1, y(v)]);
      });
      c.push([0.9, 0.12], [1, 0.12]);
      const gx = 0.1 + (0.8 * (n + 0.5)) / 16;
      const bit = Math.min(3, Math.floor((gx - 0.1) / 0.2));
      return {
        main: walk(c),
        ghost: [1, 2, 3].map((i) => [[0.1 + i * 0.2, 0.02], [0.1 + i * 0.2, 0.92]]),
        at: [gx, y(b[bit])],
        xonly: true,
        say: `${n} in ones and zeros is ${b.join(" ")}.`,
      };
    },
  },
  {
    id: "signals",
    routeTab: "signals",
    name: "Signals",
    knob: ["Sine waves added", "", 1, 14, 1, 3],
    shape(N) {
      const f = (x) => {
        let s = 0;
        for (let k = 1; k <= N; k++) s += Math.sin(TAU * 2 * x * (2 * k - 1)) / (2 * k - 1);
        return 0.47 + 0.36 * (4 / PI) * s;
      };
      const gx = lerp(0.54, 0.71, (N - 1) / 13);
      return {
        main: line(f, 700),
        ghost: [[[0, 0.83], [0.25, 0.83], [0.25, 0.11], [0.5, 0.11], [0.5, 0.83], [0.75, 0.83], [0.75, 0.11], [1, 0.11]]],
        at: [gx, f(gx)],
        xonly: true,
        say: N === 1 ? "One sine wave. Not square at all." : `${N} smooth waves add up to this.`,
      };
    },
  },
  {
    id: "dcdc",
    routeTab: "dcdc",
    name: "DC to DC",
    knob: ["On for", "%", 10, 90, 1, 42],
    shape(p) {
      const d = p / 100;
      const n = 3;
      const hi = 0.86;
      const lo = 0.08;
      const c = [[0, lo]];
      for (let i = 0; i < n; i++) {
        const x = (i + 0.04) / n;
        c.push([x, lo], [x, hi], [x + (d * 0.96) / n, hi], [x + (d * 0.96) / n, lo]);
      }
      c.push([1, lo]);
      const avg = lo + (hi - lo) * d;
      return {
        main: walk(c, 700),
        ghost: [[[0, avg], [1, avg]]],
        at: [(1 + 0.04 + d * 0.96) / n, hi],
        xonly: true,
        say: `12 V goes in. ${num(12 * d, 1)} V comes out.`,
      };
    },
  },
  {
    id: "rectifier",
    routeTab: "rectifier",
    name: "Rectifiers",
    knob: ["Switch on at", "°", 0, 170, 1, 60],
    shape(a) {
      const h = 3;
      const y0 = 0.08;
      const k = 0.8;
      const f = (x) => {
        const th = (x * h) % 1;
        return y0 + (th * 180 >= a ? k * Math.sin(PI * th) : 0);
      };
      return {
        main: line(f, 900),
        ghost: [line((x) => y0 + k * Math.abs(Math.sin(PI * h * x)), 300)],
        at: [(1 + a / 180) / h, y0 + k * Math.sin((a * PI) / 180)],
        xonly: true,
        say: `230 V AC becomes ${num((230 * Math.SQRT2 * (1 + Math.cos((a * PI) / 180))) / PI)} V DC, on average.`,
      };
    },
  },
  {
    id: "inverter",
    routeTab: "inverter",
    name: "Inverters",
    knob: ["Sine height", "%", 10, 100, 1, 80],
    shape(p) {
      const m = p / 100;
      const mf = 18;
      const tri = (x) => {
        const q = (x * mf + 0.25) % 1;
        return q < 0.5 ? 4 * q - 1 : 3 - 4 * q;
      };
      const f = (x) => {
        const s = m * Math.sin(TAU * x);
        const c = tri(x);
        return (s > c ? 1 : 0) - (-s > c ? 1 : 0);
      };
      const c = [];
      let last = 0;
      for (let i = 0; i <= 4000; i++) {
        const x = i / 4000;
        const v = f(x);
        if (v !== last) {
          c.push([x, 0.47 + 0.4 * last], [x, 0.47 + 0.4 * v]);
          last = v;
        }
      }
      c.unshift([0, 0.47]);
      c.push([1, 0.47 + 0.4 * last]);
      return {
        main: walk(c, 1100),
        ghost: [line((x) => 0.47 + 0.4 * m * Math.sin(TAU * x), 200)],
        at: [0.25, 0.47 + 0.4 * m],
        say: `The pulses average to a sine wave ${p}% as tall as the DC.`,
      };
    },
  },
  {
    id: "machine",
    routeTab: "machine",
    name: "Machines",
    knob: ["Load", "N·m", 5, 150, 1, 60],
    shape(T) {
      const top = breakdownOf(MOTOR).t;
      const k = 0.8 / top;
      const s = slipFor(MOTOR, T) ?? 0.2;
      return {
        main: line((x) => 0.05 + k * torqueAt(MOTOR, 1 - x * 0.9999), 420),
        ghost: [[[0, 0.05 + k * T], [1, 0.05 + k * T]]],
        at: [1 - s, 0.05 + k * T],
        say: `It turns at ${num(1500 * (1 - s))} rpm. Its field turns at 1500.`,
      };
    },
  },
  {
    id: "power",
    routeTab: "power",
    name: "Power",
    knob: ["Town takes", "MW", 0.5, 12, 0.1, 6],
    shape(P) {
      const E = 11;
      const X = 5;
      const Pm = (E * E) / (2 * X);
      const d = Math.asin(Math.min(1, P / Pm)) / 2;
      const V = E * Math.cos(d);
      const px = (p) => (p / Pm) * 0.94;
      const c = Array.from({ length: 421 }, (_, i) => {
        const q = (PI / 2) * (i / 420);
        return [px(Pm * Math.sin(2 * q)), 0.05 + 0.85 * Math.cos(q)];
      });
      return {
        main: c,
        ghost: [[[px(P), 0], [px(P), 0.05 + (0.85 * V) / E]]],
        at: [px(P), 0.05 + (0.85 * V) / E],
        say: P > 11.6 ? `The town gets ${num(V, 1)} kV. A little more and it collapses.` : `11 kV leaves the station. The town gets ${num(V, 1)} kV.`,
      };
    },
  },
  {
    id: "smith",
    routeTab: "smith",
    name: "Transmission lines",
    knob: ["Load", "Ω", 0, 300, 1, 100],
    shape(R, a) {
      const k = 0.45;
      const G = (R - 50) / (R + 50);
      const px = (u, v) => [0.5 + (k * u) / a, 0.5 + k * v];
      const outer = circlePts(0.5, 0.5, k, a, 0, TAU, 260);
      const mid = Array.from({ length: 121 }, (_, i) => px(1 - i / 60, 0));
      const rc = [0.5, 1, 2].map((r) => circlePts(0.5 + ((k * r) / (1 + r)) / a, 0.5, k / (1 + r), a, 0, TAU, 80));
      const xc = [1, -1].map((s) =>
        Array.from({ length: 61 }, (_, i) => {
          const r = Math.tan((PI / 2) * (i / 60.001));
          const d = (r + 1) ** 2 + 1;
          return px((r * r) / d, (2 * s) / d);
        }),
      );
      const back = 100 * G * G;
      return {
        main: [...outer, ...mid],
        ghost: [...rc, ...xc],
        at: px(G, 0),
        say: R === 50 ? "On a 50 Ω line, nothing comes back. The load matches." : `On a 50 Ω line, ${back < 1 ? "under 1" : num(back)}% of the power comes back.`,
      };
    },
  },
  {
    id: "bridge",
    routeTab: "bridge",
    name: "Bridges",
    knob: ["Dial", "Ω", 50, 800, 1, 330],
    shape(R, a) {
      const w = 0.42 / a;
      const L = [0.5 - w, 0.48];
      const Rr = [0.5 + w, 0.48];
      const Tt = [0.5, 0.92];
      const B = [0.5, 0.04];
      const v = 10 * (R / (R + 200) - 0.5);
      const th = clamp(v / 3.2, -1, 1) * 1.05;
      const tip = [0.5 + (0.21 * Math.sin(th)) / a, 0.38 + 0.21 * Math.cos(th)];
      return {
        main: walk([[0, 0.48], L, Tt, Rr, B, L, B, Rr, [1, 0.48]], 700),
        ghost: [circlePts(0.5, 0.48, 0.2, a, 0, TAU, 80), [[0.5, 0.92], [0.5, 0.68]], [[0.5, 0.04], [0.5, 0.28]]],
        needle: [[0.5, 0.38], tip],
        at: tip,
        say: Math.abs(R - 200) < 3 ? "Balanced. The hidden resistor is 200 Ω." : `The needle leans ${v > 0 ? "right" : "left"}. Bring it to the middle.`,
      };
    },
  },
  {
    id: "meter",
    routeTab: "meter",
    name: "Meters",
    knob: ["Current", "mA", 0, 100, 1, 62],
    shape(I, a) {
      const c = [0.5, 0.12];
      const r = 0.74;
      const th = lerp(PI * 0.8, PI * 0.2, I / 100);
      const p = (q, rr) => [c[0] + (rr * Math.cos(q)) / a, c[1] + rr * Math.sin(q)];
      const arc = Array.from({ length: 121 }, (_, i) => p(lerp(PI * 0.8, PI * 0.2, i / 120), r));
      return {
        main: walk([[0, arc[0][1]], ...arc, [1, arc[120][1]]], 420),
        ghost: Array.from({ length: 11 }, (_, i) => {
          const q = lerp(PI * 0.8, PI * 0.2, i / 10);
          return [p(q, r - (i % 5 ? 0.04 : 0.08)), p(q, r)];
        }),
        needle: [c, p(th, r - 0.1)],
        at: p(th, r - 0.1),
        say: `The coil carries only ${num(I / 100, 2)} mA. The rest goes round it.`,
      };
    },
  },
];

/* Putting the mouse on a spine opens it at once. A click aimed at the spine can then land on
   the opened studio; ignore one that arrives soon after, from the same spot, so it cannot move
   a slider or enter the studio by accident. */
const LATE_CLICK_MS = 400;
const LATE_CLICK_PX = 24;

const showVal = (s, v) => `${num(v, s.knob[4] < 1 ? 1 : 0)}${s.knob[1] ? (s.knob[1] === "%" || s.knob[1] === "°" ? "" : " ") + s.knob[1] : ""}`;

const pullTo = (s, x, y, a, curV) => {
  const [, , lo, hi, st] = s.knob;
  let best = curV;
  let bd = 1e9;
  const n = Math.round((hi - lo) / st);
  const skip = Math.max(1, Math.floor(n / 90));
  const test = (i) => {
    const v = +(lo + i * st).toFixed(4);
    const g = s.shape(v, a);
    const d = (g.at[0] - x) ** 2 * a * a + (g.xonly ? 0 : (g.at[1] - y) ** 2);
    if (d < bd) {
      bd = d;
      best = v;
    }
  };
  for (let i = 0; i <= n; i += skip) test(i);
  const mid = Math.round((best - lo) / st);
  for (let i = Math.max(0, mid - skip); i <= Math.min(n, mid + skip); i++) test(i);
  return best;
};

export function StudiosShelf({ onOpen }) {
  const shelfRef = useRef(null);
  const [studios] = useState(() => yoursFirst(STUDIOS, (s) => SUBJECT_OF[s.id]));
  const [activeId, setActiveId] = useState(() => (isYours(SUBJECT_OF[studios[0].id]) ? studios[0].id : "machine"));
  const [vals, setVals] = useState(() => Object.fromEntries(STUDIOS.map((s) => [s.id, s.knob[5]])));
  const [size, setSize] = useState({ w: 1200, h: 420 });
  const touchedRef = useRef(false);
  const swayRef = useRef(0);
  const hoverRef = useRef({ at: -Infinity, x: 0, y: 0 });
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  const activeStudio = STUDIOS.find((s) => s.id === activeId) || STUDIOS[0];
  const activeBg = COL[activeId];
  const activeFg = DARK_ON[activeId] ? INK : "#ffffff";

  // Keep topbar colour matched to the active studio
  useEffect(() => {
    const shell = document.querySelector(".product-shell");
    if (!shell) return undefined;
    shell.style.setProperty("--bc-topbar-bg", activeBg);
    shell.style.setProperty("--bc-topbar-on", activeFg);
    return () => {
      shell.style.removeProperty("--bc-topbar-bg");
      shell.style.removeProperty("--bc-topbar-on");
    };
  }, [activeBg, activeFg]);

  // Measure open stage width & plot box height
  useEffect(() => {
    const shelf = shelfRef.current;
    if (!shelf) return undefined;
    const measure = () => {
      const W = shelf.clientWidth;
      const spineW = W <= 1080 ? 44 : 56;
      const isSmall = W <= 899;
      const openW = isSmall ? W : Math.max(320, W - 11 * spineW);
      shelf.style.setProperty("--open", `${openW}px`);
      const activeBlk = shelf.querySelector(".bc-st-blk.on .bc-st-pic");
      const ph = activeBlk?.clientHeight || (isSmall ? 260 : 380);
      setSize({ w: openW, h: ph, isSmall });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(shelf);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeId]);

  // Gentle idle sway when untouched (exact studios/c.html behaviour)
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) return undefined;
    let last = performance.now();
    let raf = 0;
    const tick = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      if (!touchedRef.current && !document.hidden) {
        swayRef.current += dt;
        const s = STUDIOS.find((x) => x.id === activeIdRef.current);
        if (s) {
          const [, , lo, hi, st, v0] = s.knob;
          const k = Math.sin((swayRef.current * TAU) / 9);
          const v = v0 + (k > 0 ? (hi - v0) * 0.75 : (v0 - lo) * 0.75) * k;
          const q = +(lo + Math.round((v - lo) / st) * st).toFixed(4);
          setVals((prev) => (prev[s.id] === q ? prev : { ...prev, [s.id]: q }));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const openUp = useCallback((id) => {
    touchedRef.current = false;
    swayRef.current = 0;
    setActiveId(id);
    const s = STUDIOS.find((x) => x.id === id);
    if (s) setVals((prev) => ({ ...prev, [id]: s.knob[5] }));
  }, []);

  // On pointermove, not pointerenter: when a block expands, other spines slide under a still
  // mouse, and that must not set off a chain of openings.
  const hoverOpen = (id, e) => {
    if (e.pointerType !== "mouse" || e.buttons || id === activeIdRef.current) return;
    if (window.matchMedia("(max-width: 899px)").matches) return; // stacked: blocks would jump away
    activeIdRef.current = id;
    openUp(id);
    hoverRef.current = { at: performance.now(), x: e.clientX, y: e.clientY };
  };

  const dropLateClick = (e) => {
    const h = hoverRef.current;
    if (performance.now() - h.at < LATE_CLICK_MS && Math.hypot(e.clientX - h.x, e.clientY - h.y) < LATE_CLICK_PX) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return (
    <div
      className="bc-st-shelf"
      ref={shelfRef}
      onPointerDownCapture={dropLateClick}
      onClickCapture={dropLateClick}
      onKeyDown={(e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d && e.target.classList?.contains("bc-st-spine")) {
          e.preventDefault();
          const i = studios.findIndex((s) => s.id === activeId);
          const next = studios[(i + d + studios.length) % studios.length];
          openUp(next.id);
        }
      }}
    >
      {studios.map((s) => {
        const isOn = s.id === activeId;
        const v = vals[s.id];
        const pad = size.isSmall ? 22 : 34;
        const boxW = Math.max(200, (size.isSmall ? size.w - 40 : size.w - 80) - 2 * pad);
        const boxH = Math.max(140, size.h - 2 * pad);
        const aspect = boxW / boxH;
        const g = s.shape(v, aspect);
        const px = (p) => [pad + p[0] * boxW, pad + (1 - p[1]) * boxH];
        const ball = px(g.at);
        const [label, , lo, hi, st] = s.knob;

        const handlePull = (e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - rect.left - pad) / boxW;
          const y = 1 - (e.clientY - rect.top - pad) / boxH;
          const nextV = pullTo(s, x, y, aspect, v);
          setVals((prev) => ({ ...prev, [s.id]: nextV }));
        };

        return (
          <section
            key={s.id}
            className={`bc-st-blk${isOn ? " on" : ""}`}
            aria-label={s.name}
            style={{ "--bg": COL[s.id], "--on": DARK_ON[s.id] ? INK : "#ffffff" }}
          >
            <button type="button" className="bc-st-spine" onClick={() => openUp(s.id)}
              onPointerMove={(e) => hoverOpen(s.id, e)}
            >
              <span>{s.name}</span>
            </button>
            <div className="bc-st-page">
              <div
                className="bc-st-pic"
                onPointerDown={(e) => {
                  touchedRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handlePull(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) handlePull(e);
                }}
              >
                <svg viewBox={`0 0 ${boxW + 2 * pad} ${boxH + 2 * pad}`} aria-hidden="true">
                  <g>
                    {g.ghost.map((q, k) => (
                      <path key={k} className="bc-st-soft" d={dstr(q.map(px))} />
                    ))}
                  </g>
                  <path className={s.id === "inverter" ? "bc-st-big many" : "bc-st-big"} d={dstr(g.main.map(px))} />
                  {g.needle ? <path className="bc-st-big" d={dstr(g.needle.map(px))} /> : null}
                  <circle className="bc-st-ball" cx={ball[0]} cy={ball[1]} r={size.isSmall ? 20 : 25} />
                </svg>
              </div>
              <h2>{s.name}</h2>
              <div className="bc-st-row">
                <p>{g.say}</p>
                <button type="button" className="bc-st-pill" onClick={() => onOpen?.(s.routeTab)}>
                  Open {s.name}
                </button>
                <label className="bc-st-label">
                  <span>{label}</span>
                  <input
                    type="range"
                    min={lo}
                    max={hi}
                    step={st}
                    value={v}
                    aria-label={label}
                    onChange={(e) => {
                      touchedRef.current = true;
                      setVals((prev) => ({ ...prev, [s.id]: +e.target.value }));
                    }}
                  />
                  <output>{showVal(s, v)}</output>
                </label>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
