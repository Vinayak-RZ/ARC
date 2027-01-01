import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXAMPLES, LIMITS, START, advance, at, baseOf, circuit, derive, join, overlay, peak, rest, sentMotor, settle, trim } from "./motor.js";

const reference = JSON.parse(readFileSync(new URL("./reference.json", import.meta.url), "utf8"));
const near = (got, want, what, rel = 1e-6) => assert.ok(Math.abs(got - want) <= Math.max(1e-6, Math.abs(want) * rel), `${what}: ${got} is not ${want}`);
const motor = (values = {}) => overlay(START, values);
/** The speed after this many seconds on the page, one picture at a time. */
const run = (c, rpm, load, seconds) => { let n = rpm; for (let t = 0; t < seconds; t += 1 / 60) n = advance(c, n, load, 1 / 60); return n; };

test("every number agrees with Arc's Python solver, on both sides of the curve", () => {
  assert.deepEqual(EXAMPLES, reference.examples);
  assert.deepEqual(LIMITS, reference.limits);
  for (const { example, set, want } of reference.cases) {
    const name = `${example} ${JSON.stringify(set)}`;
    const doc = overlay({ ...START, ...EXAMPLES[example] }, set), c = circuit(doc), d = derive(doc);
    near(at(c, d.peak.slip).torque, want.peak_nm, `${name} peak`); // also when the peak is past standstill
    near(d.peak.slip, want.peak_slip, `${name} peak slip`, 1e-4);
    near(d.start, want.start_nm, `${name} starting torque`);
    const q = settle(c, doc.load_nm);
    assert.equal(q === null, want.stalls, name);
    assert.equal(rest(c, 0, doc.load_nm) !== null, want.starts, name);
    const a = d.chosen !== null ? at(c, 1 - d.chosen / d.ns) : q ?? at(c, 1);
    near(a.slip, want.slip, `${name} slip`);
    near(a.rpm, want.speed_rpm, `${name} speed`);
    near(a.torque, want.torque_nm, `${name} torque`);
    near(a.current, want.current_a, `${name} current`);
    // Generating: the server divides the other way round, so the page shows the server's number only.
    if (want.efficiency_pct === null) assert.equal(a.efficiency, null, name);
    else if (a.efficiency !== null) near(a.efficiency, want.efficiency_pct, `${name} efficiency`);
  }
});

test("it runs up, holds, stalls past its best pull, and starts again only when the load is light enough", () => {
  const c = circuit(motor());
  assert.equal(run(c, 0, 50, 4), settle(c, 50).rpm);
  const at110 = run(c, settle(c, 50).rpm, 110, 4);
  assert.equal(at110, settle(c, 110).rpm); // a running motor takes more than it could start
  assert.equal(run(c, at110, 210, 6), 0);
  assert.equal(run(c, 0, 110, 4), 0); // 110 N·m is more than it pulls from standstill
  assert.equal(run(c, 0, 50, 4), settle(c, 50).rpm);
  const brass = circuit(motor({ r2_ohm: 0.92 }));
  assert.equal(run(brass, 0, 110, 12), settle(brass, 110).rpm);
});

test("no motor shakes: each one arrives at its settled speed and stays", () => {
  for (const values of [{ r2_ohm: 0.001 }, { v_line_v: 6600 }, { f_hz: 1, v_follows_f: true }, { f_hz: 400 }, { poles: 48 }]) {
    const doc = motor(values), c = circuit(doc), load = peak(c).torque * 0.2;
    const n = run(c, settle(c, load).rpm * 0.999, load, 5);
    near(n, settle(c, load).rpm, JSON.stringify(values));
  }
});

test("changes are laid over the state the way the server does it", () => {
  const held = overlay(START, { speed_rpm: 900 });
  assert.equal(overlay(held, { slip: 0.1 }).speed_rpm, null);
  assert.deepEqual(overlay(held, { follow_load: true, load_nm: 50 }), START);
  assert.deepEqual(join({ speed_rpm: 900, r2_ohm: 1 }, { load_nm: 20, follow_load: true }), { r2_ohm: 1, load_nm: 20, follow_load: true });
  assert.deepEqual(join({ follow_load: true }, { speed_rpm: 900 }), { speed_rpm: 900 });
  assert.equal(START.motor.r2_ohm, 0.4);
});

test("a motor sent from another page opens with its own values", () => {
  const sent = sentMotor({ kind: "induction", v: "460", f_hz: 60, slip: 0.03, r2: null });
  assert.deepEqual(sent, { ...START.motor, v_line_v: 460, f_hz: 60, f_rated_hz: 60, slip: 0.03 });
  assert.equal(sentMotor({ kind: "induction", v: "abc" }), null);
});

test("the faint curve behind is the course motor this one came from", () => {
  assert.equal(baseOf({ ...EXAMPLES["460v_60hz"].motor, r2_ohm: 0.9, f_hz: 30 }), "460v_60hz");
  assert.equal(baseOf({ ...EXAMPLES["400v_50hz"].motor, r2_ohm: 0.9, v_line_v: 230 }), "400v_50hz");
  assert.equal(derive(motor({ r2_ohm: 0.92 })).metal, "brass");
});

test("numbers are short", () => {
  assert.deepEqual([trim(50), trim(166.18), trim(-0.01), trim(-4.25, 2)], ["50", "166.2", "0", "−4.25"]);
});
