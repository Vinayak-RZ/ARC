import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { alphaFromPhi, findPhaseMargin, leadDesign, plantGainPhase } from "./lead.js";

describe("lead", () => {
  it("alpha at 40 deg", () => {
    const a = alphaFromPhi(40);
    assert.ok(Math.abs(a - 4.599) < 0.02, String(a));
  });

  it("PM unc for K=10 a=1 b=0 near 17.96", () => {
    const { pm } = findPhaseMargin(10, 1, 0);
    assert.ok(pm != null);
    assert.ok(Math.abs(pm - 17.96) < 0.5, String(pm));
  });

  // |G(jw)| = 1 solved with scipy brentq, PM = 90 - atan(w/a) - atan(w/b); python-control's margin() agrees.
  it("third-order plant margins are not wrapped by 360 deg", () => {
    for (const [K, pm, wgc] of [[4, 11.425, 1.1432], [6, 0, Math.SQRT2], [20, -28.081, 2.42526], [100, -53.253, 4.46574]]) {
      const got = findPhaseMargin(K, 1, 2);
      assert.ok(Math.abs(got.pm - pm) < 0.001, `K=${K} PM ${got.pm}`);
      assert.ok(Math.abs(got.wgc - wgc) < 1e-4, `K=${K} wgc ${got.wgc}`);
    }
    assert.ok(Math.abs(plantGainPhase(20, 1, 2, 100).phase - -268.28) < 0.01);
  });

  it("lead design reaches |G| = -10 log10(alpha) at wm", () => {
    const d = leadDesign({ K: 40, a: 2, b: 0, pmTarget: 50, epsilon: 5 }); // Ogata 4K/(s(s+2)), Kv = 20
    assert.ok(Math.abs(d.pmUnc - 17.96) < 0.01, String(d.pmUnc));
    assert.ok(Math.abs(d.alpha - alphaFromPhi(50 - d.pmUnc + 5)) < 1e-12);
    assert.ok(Math.abs(plantGainPhase(40, 2, 0, d.wm).magDb + 10 * Math.log10(d.alpha)) < 1e-9);
    assert.ok(d.feasible && d.pmComp > 49, String(d.pmComp));
  });

  it("has no design when one lead section cannot give the phase", () => {
    assert.equal(leadDesign({ K: 100, a: 1, b: 2, pmTarget: 50 }).feasible, false); // needs 111 deg
    assert.equal(leadDesign({ K: 1, a: 2, b: 0, pmTarget: 50 }).feasible, false); // already has 76 deg
  });
});
