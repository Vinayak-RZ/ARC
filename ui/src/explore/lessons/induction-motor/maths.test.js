import test from "node:test";
import assert from "node:assert/strict";
import { MOTOR, atFrequency, breakdown, rotorAmps, runsAt, syncRpm, torque } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

/** The same circuit solved directly with complex numbers, using no Thevenin step. */
function direct(m, s) {
  const k = m.hz / 50;
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const rotor = [m.r2 / s, m.x2 * k];
  const mag = [0, m.xm * k];
  const par = div(mul(rotor, mag), [rotor[0] + mag[0], rotor[1] + mag[1]]);
  const i1 = div([m.volts / Math.sqrt(3), 0], [m.r1 + par[0], m.x1 * k + par[1]]);
  const i2 = div(mul(i1, mag), [rotor[0] + mag[0], rotor[1] + mag[1]]);
  const amps = Math.hypot(...i2);
  return { amps, torque: (3 * amps ** 2 * (m.r2 / s)) / ((4 * Math.PI * m.hz) / m.poles) };
}

test("a 4-pole motor on 50 Hz has a field turning at 1500 rpm", () => assert.equal(syncRpm(MOTOR), 1500));

test("torque and rotor current match a direct solution of the circuit", () => {
  for (const m of [MOTOR, { ...MOTOR, r2: 1.6 }, atFrequency(MOTOR, 20)]) {
    for (const s of [0.01, 0.04, 0.2, 1]) {
      near(torque(m, s), direct(m, s).torque, 1e-9 * direct(m, s).torque + 1e-9);
      near(rotorAmps(m, s), direct(m, s).amps, 1e-9);
    }
  }
});

test("rotor resistance moves the peak but not its height", () => {
  const [a, b] = [breakdown(MOTOR), breakdown({ ...MOTOR, r2: 1.2 })];
  near(b.slip / a.slip, 3, 1e-9);
  near(b.torque, a.torque, 1e-9);
  const best = Math.max(...Array.from({ length: 10000 }, (_, i) => torque(MOTOR, (i + 1) / 10000)));
  near(best, a.torque, 1e-3);
});

test("each goal starts unmet and can be met", () => {
  const top = breakdown(MOTOR).torque;
  assert.ok(runsAt(MOTOR, 40) && !runsAt(MOTOR, Math.ceil(top + 1)));
  assert.ok(torque(MOTOR, 1) < 120 && torque({ ...MOTOR, r2: 1.4 }, 1) >= 120, `${torque(MOTOR, 1)} ${torque({ ...MOTOR, r2: 1.4 }, 1)}`);
  const slow = runsAt(atFrequency(MOTOR, 21), 50);
  assert.ok(slow && slow.rpm > 540 && slow.rpm < 620, `${slow?.rpm}`);
});
