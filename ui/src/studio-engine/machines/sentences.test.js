// What the pages say in words, held to the numbers it speaks about, over thousands of settings: the usual ones, odd ones, and the ends of the scales.
import test from "node:test";
import assert from "node:assert/strict";
import * as dc from "./dc.js";
import { lineSentence, peakSentence, sentence as dcSays, wireSentence } from "./dcWords.js";
import * as gen from "./generator.js";
import { arrowSentence, partsSentence, sentence as genSays } from "./genWords.js";
import { fix } from "./numbers.js";
import * as tf from "./transformer.js";
import { curveSentence, partSentence, sentence as tfSays } from "./transWords.js";

/** The same numbers every time. */
function dice(seed) {
  let s = seed;
  const next = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  return { next, pick: (list) => list[Math.floor(next() * list.length)], log: (lo, hi) => lo * (hi / lo) ** next() };
}
const number = (words, pattern) => { const m = pattern.exec(words); return m ? Number(m[1].replace("−", "-")) : null; };
/** A printed number may be off by its rounding, and no more. */
const says = (words, pattern, want, what, room = Math.abs(want) < 1 ? 0.00051 : Math.abs(want) < 20 ? 0.051 : 0.51) => {
  const got = number(words, pattern);
  assert.notEqual(got, null, `${what}: no ${pattern} in "${words}"`);
  assert.ok(Math.abs(got - want) <= room + 1e-9 * Math.abs(want), `${what}: says ${got}, is ${want} in "${words}"`);
};
const clean = (words, what) => assert.ok(!/NaN|undefined|Infinity|null|e[+-]\d/.test(words), `${what}: "${words}"`);

/* ---- the generator ---- */
function* generators() {
  const ids = gen.LOADS.map((l) => l.id);
  for (let bits = 0; bits < 32; bits += 1) for (const e of [100, 150, 242.6, 260, gen.START.e, 400]) for (const [xs, ra] of [[8, 0.5], [8, 0], [0.5, 6], [25, 1]]) yield { ...gen.START, e, xs, ra, on: ids.filter((_, i) => bits & (1 << i)) };
  for (let i = 15; i <= 45; i += 0.25) for (const ra of [0, 0.5]) yield { ...gen.withLoad(gen.START, { p: 0, q: -i }), ra }; // through resonance, which is at 28.75 A
  const d = dice(7);
  for (let n = 0; n < 6000; n += 1) {
    const v = d.pick([1, 12, 230, 230, 230, 6350]), i = d.pick([0, 0.01, d.log(0.1, 100), d.log(0.1, 100), 60]) * (v / 230), pf = d.pick([0, 0.2, 0.8, 0.99, 1, d.next()]);
    const g = { ...gen.START, v, e: v * d.log(0.3, 3), xs: d.pick([0.001, 1, 8, 8, 8, 30]), ra: d.pick([0, 0.5, 0.5, 8]), on: ids.filter(() => d.next() < 0.5) };
    yield gen.withLoad(g, { p: i * pf, q: d.pick([-1, 1]) * i * Math.sqrt(1 - pf * pf) });
  }
}

test("generator: what it says about the voltage and the loads is so", () => {
  let wild = 0, fans = 0;
  for (const g of generators()) {
    const now = gen.solve(g), what = JSON.stringify(g), load = gen.total(g), idle = Math.hypot(load.p, load.q) < 1e-9;
    for (const id of [null, ...gen.LOADS.map((l) => l.id)]) {
      let last = null;
      if (id) { // as if this one was pressed just now
        const before = gen.solve({ ...g, on: g.on.includes(id) ? g.on.filter((k) => k !== id) : [...g.on, id] });
        if (before.wild || now.wild) continue;
        last = { name: id, on: g.on.includes(id), by: now.v - before.v };
      }
      const words = genSays(g, now, last);
      clean(words, what);
      assert.equal(words.startsWith("Resonance"), now.wild, what);
      if (now.wild) continue;
      assert.equal(words.includes("Nothing is switched on"), idle && !g.on.length, `${what}: "${words}"`);
      if (idle) { says(words, /All ([\d.]+) V/, now.v, what); continue; }
      if (/dim|less than/.test(words)) assert.ok(now.v < g.v, words);
      if (/burn out|more than/.test(words)) assert.ok(now.v > g.v, words);
      if (/lamps/.test(words)) { assert.ok(g.on.some((k) => k.startsWith("lamp")), words); says(words, /At ([\d.]+) V/, now.v, what); }
      if (/Still close/.test(words)) assert.ok(Math.abs(now.v / g.v - 1) <= 0.08, words);
      if (/magnet up/.test(words)) assert.ok(gen.solve({ ...g, e: g.e * 1.01 }).v > now.v && now.v < g.v, words);
      if (/switch off a fan/.test(words)) { fans += 1; assert.ok(["fan1", "fan2"].some((f) => g.on.includes(f) && gen.solve({ ...g, on: g.on.filter((k) => k !== f) }).v > now.v), `${what}: "${words}"`); }
      if (/pulled|pushed/.test(words)) { assert.equal(words.includes("pulled the voltage down"), last.by < 0, words); says(words, /by ([\d.]+) V/, Math.abs(last.by), what); }
    }
    if (now.wild) wild += 1;
  }
  assert.ok(wild > 20 && fans > 50, `${wild} at resonance, ${fans} with advice about a fan`);
});

test("generator: what it says about the arrows, Ra and Xs is so", () => {
  const seen = {};
  for (const g of generators()) {
    const now = gen.solve(g), words = arrowSentence(g, now), parts = partsSentence(g, now), what = JSON.stringify(g);
    clean(words, what); clean(parts, what);
    if (now.wild) { assert.match(words, /Almost nothing is left/); assert.match(parts, /runs away/); continue; }
    if (now.amps < 1e-6) { assert.match(words, /^No current/); assert.match(parts, /^No current/); continue; }
    // The coils' arrow again, from the two drops themselves.
    const along = now.i[0] * g.ra - now.i[1] * g.xs, across = now.i[1] * g.ra + now.i[0] * g.xs, lost = Math.hypot(along, across), missing = g.e - now.v;
    if (/coils take [\d.]/.test(words)) says(words, /take ([\d.]+) V/, lost, what);
    if (/most of that comes straight off/.test(words)) { assert.ok(along * (1 + 1e-9) >= Math.abs(across) && missing > lost / 2, `${what}: "${words}"`); seen.off = 1; }
    if (/mostly sideways/.test(words)) { assert.ok(Math.abs(across) * (1 + 1e-9) >= Math.abs(along) && /only/.test(words) === missing < lost / 2, `${what}: "${words}"`); seen.side = 1; }
    if (/points backwards/.test(words)) { assert.ok(now.v + along < 0 && lost > now.v, `${what}: "${words}"`); seen.back = 1; }
    if (/missing outside/.test(words) && !/Almost/.test(words)) says(words, /([\d.]+) V are missing/, missing, what);
    if (/More comes out/.test(words)) { assert.ok(now.v > g.e && now.type === "lead", words); says(words, /: ([\d.]+) V more/, now.v - g.e, what); seen.more = 1; }
    if (/Almost nothing is missing/.test(words)) assert.ok(Math.abs(missing) < 0.002 * g.e, words);
    if (/almost nothing here/.test(words)) assert.ok(lost < 0.002 * g.e, words);
    // Each part alone, from the closed formula.
    const load = gen.total(g), alone = (ra, xs) => g.e / Math.hypot(1 + (load.p * ra + load.q * xs) / g.v, (load.p * xs - load.q * ra) / g.v) - g.e;
    for (const [pattern, by] of [[/now (.+?) compared/, now.v - g.e], [/Ra alone that is (.+?), with/, alone(g.ra, 0)], [/Xs alone (.+?)\.$/, alone(0, g.xs)]]) {
      const said = pattern.exec(parts)[1];
      if (/almost no/.test(said)) assert.ok(Math.abs(by) < 0.001 * g.e, parts);
      else if (/no end/.test(said)) assert.ok(by > 3.9 * g.e, parts);
      else { says(said, /([\d.]+) V/, Math.abs(by), what); assert.equal(said.endsWith("less"), by < 0, parts); }
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), ["back", "more", "off", "side"]);
});

/* ---- the DC motor ---- */
test("DC motor: what it says about the speed, the current and the line is so", () => {
  const d = dice(11), seen = {};
  for (let n = 0; n < 12000; n += 1) {
    const m = { ...dc.START };
    if (n % 3) Object.assign(m, { v: d.log(1, 600), ra: d.log(0.05, 10), kt: d.log(0.02, 5) });
    else m[d.pick(["v", "ra", "kt"])] *= d.pick([0.3, 0.8, 1.25, 1]);
    const load = m.t_load = d.pick([0, 0.4, 20, 50, d.next() * 1.3 * dc.most(m), d.next() * dc.most(m)]);
    const goal = dc.settle(m, load), rpm = d.pick([goal, 0, goal * d.next(), goal * (1 + d.next()), dc.free(m) * d.next() * 1.5]), on = d.next() > 0.1, what = JSON.stringify({ m, rpm });
    const a = on ? dc.at(m, rpm) : { ...dc.at({ ...m, v: 0 }, 0), rpm, back: (m.kt * rpm) / dc.RPM };
    const words = dcSays({ m, load, a, on, goal: on ? goal : 0 }), back = (m.kt * rpm * Math.PI) / 30, i = on ? (m.v - back) / m.ra : 0;
    clean(words, what);
    assert.equal(words.startsWith("Switched off"), !on, what);
    if (on) {
      if (/Nothing on the rope/.test(words)) { seen.free = 1; assert.ok(load === 0 && Math.abs(i) < 1e-9 * dc.rush(m), `${what}: "${words}"`); }
      if (/hardly pushes back/.test(words)) { seen.hardly = 1; assert.ok(back < 0.25 * m.v && rpm < goal, `${what}: "${words}"`); says(words, /so ([\d.]+) A/, i, what); }
      if (/Speeding up/.test(words)) assert.ok(rpm < goal && back >= 0.25 * m.v, words);
      if (/Slowing down/.test(words)) assert.ok(rpm > goal && i >= 0, words);
      if (/back into the supply/.test(words)) { seen.brake = 1; assert.ok(i < 0 && back > m.v && rpm > goal, `${what}: "${words}"`); }
      if (/Too heavy|Stuck/.test(words)) { assert.ok((m.kt * m.v) / m.ra <= load * (1 + 1e-12), words); seen[words.slice(0, 5)] = 1; }
      if (/Lifting/.test(words)) { seen.lift = 1; assert.equal(rpm, goal); says(words, /takes ([\d.]+) A/, load / m.kt, what); assert.ok(load > 0); }
    }
    const line = lineSentence({ m, load }, dc.START), same = (k) => m[k] === dc.START[k];
    clean(line, what);
    if (/cannot turn/.test(line)) assert.ok(goal === 0, line);
    if (/whole line/.test(line)) assert.ok(same("ra") && same("kt") && (/down/.test(line) ? m.v < dc.START.v : m.v > dc.START.v), line);
    if (/steeper/.test(line)) assert.ok(m.ra > dc.START.ra && dc.free(m) === dc.free(dc.START), line);
    if (/flatter/.test(line)) assert.ok(m.ra < dc.START.ra && dc.free(m) === dc.free(dc.START), line);
    if (/Weaker/.test(line)) assert.ok(dc.free(m) > dc.free(dc.START) && dc.settle(m, 1) > dc.settle(dc.START, 1), line);
    if (/Stronger/.test(line)) assert.ok(dc.free(m) < dc.free(dc.START), line);
    if (/with no load\.$/.test(line)) assert.equal(load, 0);
    if (/^This load slows it by [\d.]+%/.test(line)) says(line, /by ([\d.]+)%/, 100 * (1 - goal / dc.free(m)), what, 0.051);
    if (/Twice the load would stop/.test(line)) assert.equal(dc.settle(m, 2 * load), 0, line);
    if (/twice as much/.test(line)) { const by = (t) => dc.free(m) - dc.settle(m, t); assert.ok(Math.abs(by(2 * load) - 2 * by(load)) < 1e-6 * dc.free(m), `${what}: "${line}"`); }

    // The wire: the magnet's edges are 57 degrees either side of its middle, and torque on a wire is its current times the field it is in.
    const hand = Math.floor(d.next() * 121) * 3, wire = wireSentence({ m, a, on, hand }), from = (x) => Math.min(Math.abs(hand - x), 360 - Math.abs(hand - x));
    clean(wire, what);
    if (/No current/.test(wire)) assert.ok(Math.abs(i) < 1e-8 * dc.rush(m), `${what}: "${wire}"`);
    else if (/between/.test(wire)) assert.ok(from(0) >= 57 && from(180) >= 57, `${hand}: "${wire}"`);
    else {
      assert.ok(from(/under N\./.test(wire) ? 180 : 0) <= 57, `${hand}: "${wire}"`);
      const field = /under N\./.test(wire) ? 1 : -1, way = /towards you/.test(wire) ? 1 : -1;
      assert.equal(Math.sign(field * way), Math.sign(i), `${what} ${hand}: "${wire}"`); // motoring: towards you under N, away under S
      assert.equal(/braked/.test(wire), i < 0, wire);
      if (/keeps turning/.test(wire)) assert.ok(goal > 0, wire);
      if (/not hard enough/.test(wire)) assert.equal(goal, 0, wire);
    }
    const all = wireSentence({ m, a, on, hand: null });
    if (/times a second/.test(all)) { assert.ok(on && rpm > 0 && i !== 0); assert.ok(Math.abs(number(all, /round ([\d.]+) times/) - (2 * rpm) / 60) < 0.51, all); } // both brushes, once a turn each
    else assert.ok(!on || rpm === 0 || Math.abs(i) < 1e-8 * dc.rush(m), `${what}: "${all}"`);
    const peak = Math.max(0, i) + d.next() * 100, most = peakSentence(peak, a, on);
    if (on && i >= 0) { const [x, y] = [/was ([\d.]+) A/, /takes ([\d.]+) A/].map((r) => number(most, r)); assert.ok(x >= y, most); }
    if (on && i < -0.001) assert.match(most, /gives [\d.]+ A back/);
    if (!on) assert.match(most, /switched off/);
  }
  assert.deepEqual(Object.keys(seen).sort(), ["Stuck", "Too h", "brake", "free", "hardly", "lift"]);
});

/* ---- the transformer ---- */
test("transformer: what it says about the losses, the top of the curve and the rating is so", () => {
  const d = dice(13), seen = {};
  for (let n = 0; n < 12000; n += 1) {
    const t = { ...tf.START, on: [] };
    if (n % 2) Object.assign(t, { oc_p: d.log(0.5, 460), sc_p: d.log(0.5, 480), pf: d.pick([0, 0.1, 0.8, 1, d.next()]) });
    if (n % 4 === 3) Object.assign(t, { kva: d.log(0.5, 500), v_hv: d.log(400, 33000) });
    if (n % 8 === 2) { t.oc_p /= 2; t.sc_p /= 2; }
    const best = Math.sqrt(t.oc_p / (t.sc_p * ((t.kva * 1000) / t.v_hv / t.sc_i) ** 2));
    t.own = t.kva * d.pick([0, 0.6, 0.8, 1, 1.5, d.next() * 1.5, Math.min(1.5, best), Math.min(1.5, best * (0.9 + 0.2 * d.next()))]);
    const x = t.own / t.kva, a = tf.at(t), what = JSON.stringify(t), words = tfSays(t, a), curve = curveSentence(t, a), parts = partSentence(t, a);
    const copper = x * x * t.sc_p * ((t.kva * 1000) / t.v_hv / t.sc_i) ** 2, eff = (q) => (100 * q * t.kva * 1000 * t.pf) / (q * t.kva * 1000 * t.pf + t.oc_p + (copper / (x * x)) * q * q);
    for (const w of [words, curve, parts]) clean(w, what);
    if (x < 1e-9) { assert.match(words, /Nothing is connected/); assert.match(curve, /nothing connected/); continue; }
    says(words, /([\d.]+) W in the copper/, copper, what); says(words, /([\d.]+) W in the iron/, t.oc_p, what);
    assert.equal(/overheat/.test(words), x > 1.0005, `${what}: "${words}"`); // the warning never gives way to another remark
    if (/overheat/.test(words)) says(words, /is ([\d.]+)% of/, 100 * x, what, 0.051);
    if (/Balanced\./.test(words)) { seen.top = 1; assert.ok(Math.abs(copper / t.oc_p - 1) < 0.03 && eff(best) - eff(x) < 0.01, `${what}: "${words}"`); }
    if (/Nearly balanced/.test(words)) { seen.near = 1; assert.ok(Math.abs(copper / t.oc_p - 1) < 0.25 && eff(best) - eff(x) < 0.05, `${what}: "${words}"`); }
    if (/load off/.test(words)) assert.ok(copper > t.oc_p && best < x, words);
    if (/can carry more/.test(words)) assert.ok(copper < t.oc_p && x < best && best <= 1, words);
    if (/Even fully loaded/.test(words)) assert.ok(copper / (x * x) < t.oc_p, words);
    if (/power factor of 0/.test(words + curve)) assert.equal(t.pf, 0);
    if (/This is the top/.test(curve)) { says(curve, /at ([\d.]+)% load/, 100 * best, what, 0.51); assert.ok(Math.abs(number(curve, /curve: ([\d.]+)%/) - eff(best)) < 0.061, `${what}: "${curve}"`); }
    if (/at ([\d.]+)% load\. (Right|Left|Here)/.test(curve)) says(curve, /at ([\d.]+)% load/, 100 * best, what, 0.51);
    if (/Right of it/.test(curve)) assert.ok(x > best, curve);
    if (/Left of it/.test(curve)) assert.ok(x < best, curve);
    const was = 100 * Math.sqrt(tf.START.oc_p / (tf.START.sc_p * ((t.kva * 1000) / t.v_hv / t.sc_i) ** 2));
    if (/stays at/.test(parts)) { seen.stays = 1; assert.equal(fix(was), fix(100 * best), parts); } else {
      says(parts, /from ([\d.]+)%/, was, what, 0.51); says(parts, /to ([\d.]+)%/, 100 * best, what, 0.51);
      assert.equal(/light loads/.test(parts), 100 * best < was, `${what}: "${parts}"`);
      assert.equal(/the iron loses less/.test(parts), t.oc_p / tf.START.oc_p < t.sc_p / tf.START.sc_p, `${what}: "${parts}"`);
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), ["near", "stays", "top"]);
});
