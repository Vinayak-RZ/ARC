import test from "node:test";
import assert from "node:assert/strict";
import { BARE, BEST, COIL, PAD, RX, coupling, joined, left, power, received } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the field on the axis of a round coil falls to 1/2^1.5 one radius away (Biot and Savart)", () => {
  near(coupling(PAD.radius) / coupling(0), 0.35355, 1e-5);
  near(received(0), 7.2);
});

test("coils in series: L1 + L2 + 2M one way, L1 + L2 - 2M the other", () => {
  near(joined(0, 1), 2 * COIL);
  near(joined(1, 1), 4 * COIL); // twice the turns, four times the inductance
  near(joined(1, -1), 0);
  near((joined(0.5, 1) - joined(0.5, -1)) / 4, 50); // how M is measured
});

test("the capacitor cancels the coil at 1 / (w^2 L)", () => {
  const nf = 1e9 / (RX.w ** 2 * RX.l);
  near(nf, 112.58, 0.01);
  near(left(nf), 0, 1e-9);
  near(BEST, 8);
  near(BARE, 32 / (4 + 88.826), 1e-3);
});

test("each goal starts unmet and can be met with the slider's own steps", () => {
  const gap = (mm) => received(mm) >= 5 && received(mm) <= 5.5;
  assert.ok(!gap(25) && gap(10) && !gap(0));
  const quiet = (k, way) => joined(k, way) <= 20;
  assert.ok(!quiet(0.5, 1) && !quiet(1, 1) && quiet(0.95, -1));
  const tuned = (nf) => power(left(nf)) >= 0.97 * BEST;
  assert.ok(!tuned(200) && tuned(112) && !tuned(60));
});
