import { useEffect, useRef, useState } from "react";
import { STEPS, balanced, hold, settle, start, step } from "./sim.js";

const SLOTS = 360;
const LIVE = { rate: 0.0016, window: () => 0.008 }; // simulated seconds per second on screen, and shown on the scope
const SLOW = { rate: (p) => 0.6 / p.fs, window: (p) => 3 / p.fs };

/**
 * Runs the converter while the page is open. Changing a value does not restart it, so the real transient
 * shows. `auto` is the wanted output when feedback is setting the duty, else null.
 */
export function useBench({ p, duty, auto, slow, playing }) {
  const now = useRef({});
  now.current = { p, duty, auto, slow, playing };
  const bench = useRef(null);
  const [frame, setFrame] = useState(null);

  const speed = () => (now.current.slow ? SLOW : LIVE);
  const windowOf = () => speed().window(now.current.p);

  /** Follow the circuit for `seconds`, filing what happens into the scope and the per-period reading. */
  const advance = (seconds) => {
    const b = bench.current;
    const { p: parts, auto: target } = now.current;
    const dt = 1 / (parts.fs * STEPS);
    const perSlot = windowOf() / SLOTS;
    for (let k = Math.max(1, Math.round(seconds / dt)); k > 0; k -= 1) {
      const d = target === null ? now.current.duty : b.duty;
      step(b.s, parts, d);
      const a = b.acc;
      a.n += 1; a.into += b.s.into; a.v += b.s.v; a.i += b.s.i;
      a.vLo = Math.min(a.vLo, b.s.v); a.vHi = Math.max(a.vHi, b.s.v);
      a.iLo = Math.min(a.iLo, b.s.i); a.iHi = Math.max(a.iHi, b.s.i);
      if (a.n >= STEPS) {
        const settled = balanced(parts, { iFrom: a.iFrom, iTo: b.s.i, into: a.into / a.n, v: a.v / a.n });
        b.reading = { v: a.v / a.n, i: a.i / a.n, ripple: a.vHi - a.vLo, iRipple: a.iHi - a.iLo, stops: a.iLo <= 1e-9, settled };
        // A single balanced period can happen mid-swing, so the label waits for a run of them.
        b.calm = settled ? b.calm + 1 : 0;
        if (target !== null) b.duty = hold(b.duty, target, b.reading.v, parts.vin);
        b.acc = fresh(b.s.i);
      }
      const slot = b.slot;
      slot.v = [Math.min(slot.v[0], b.s.v), Math.max(slot.v[1], b.s.v)];
      slot.i = [Math.min(slot.i[0], b.s.i), Math.max(slot.i[1], b.s.i)];
      slot.t += dt;
      if (slot.t >= perSlot) {
        b.slots.push(slot);
        if (b.slots.length > SLOTS) b.slots.shift();
        b.slot = empty();
      }
    }
  };

  const publish = () => {
    const b = bench.current;
    const vs = b.slots.map((s) => s.v[1]), is = b.slots.map((s) => s.i[1]);
    b.iFull = Math.max(b.iFull * 0.995, ...is, 0.2);
    b.vFull = Math.max(b.vFull * 0.995, ...vs, now.current.p.vin);
    setFrame({ on: b.s.on, diode: b.s.diode, i: b.s.i, v: b.s.v, flow: b.flow, reading: b.reading, slots: b.slots.slice(), still: b.calm < 20, duty: now.current.auto === null ? now.current.duty : b.duty, iFull: b.iFull, vFull: b.vFull, window: windowOf() });
  };

  /** Start again from the steady state, with the scope already full. */
  const restart = (most) => {
    const { p: parts } = now.current;
    const d = now.current.auto === null ? now.current.duty : bench.current?.duty ?? now.current.duty;
    const { s, last } = settle(parts, d, typeof most === "number" ? most : undefined);
    bench.current = { s: { ...start(), ...s }, duty: d, reading: last, calm: last.settled ? 20 : 0, slots: [], slot: empty(), acc: fresh(s.i), flow: bench.current?.flow || 0, iFull: 0.2, vFull: parts.vin };
    advance(windowOf());
    publish();
  };

  /** Switch on with the coil and capacitor empty, to watch the surge and the ringing. */
  const powerUp = () => {
    const b = bench.current;
    Object.assign(b, { s: start(), slots: [], slot: empty(), acc: fresh(0), calm: 0, reading: { v: 0, i: 0, ripple: 0, iRipple: 0, stops: true, settled: false }, iFull: 0.2 });
  };

  // A different converter or time scale starts from its steady state; so does any change while paused.
  useEffect(() => restart(), [p.topology, slow]);
  const key = `${p.vin}|${p.l}|${p.c}|${p.r}|${p.fs}|${duty}|${auto}`;
  useEffect(() => { if (!now.current.playing) restart(); }, [key, playing]);

  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const wall = Math.min(0.1, (t - last) / 1000);
      if (wall >= 0.032 && bench.current) {
        last = t;
        const rate = typeof speed().rate === "function" ? speed().rate(now.current.p) : speed().rate;
        advance(wall * rate);
        const b = bench.current;
        b.flow += wall * Math.min(220, 40 * (now.current.slow ? b.s.i : b.reading.i));
        publish();
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing]);

  /** Jump to where the circuit is heading, for parts so large that waiting takes minutes. */
  const skip = () => restart(400000);

  return [frame, powerUp, skip];
}

const fresh = (iFrom) => ({ iFrom, into: 0, n: 0, v: 0, i: 0, vLo: Infinity, vHi: -Infinity, iLo: Infinity, iHi: -Infinity });
const empty = () => ({ v: [Infinity, -Infinity], i: [Infinity, -Infinity], t: 0 });
