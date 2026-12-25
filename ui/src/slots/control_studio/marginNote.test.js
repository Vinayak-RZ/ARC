import test from "node:test";
import assert from "node:assert/strict";
import { marginNote } from "./marginNote.js";

test("the verdict shows even when there is no final value", () => {
  assert.equal(marginNote({ routh: { stable: false, stability: "unstable" }, error_constants: null }), "Closed loop unstable");
  assert.equal(marginNote({ routh: { stable: false, stability: "marginal" }, error_constants: null }), "Closed loop on the edge of stability");
  assert.equal(marginNote({ routh: { stable: true, stability: "stable" }, error_constants: { ess_step: 0.0909 } }), "Closed loop stable, step error 0.0909");
  assert.equal(marginNote({ routh: { stable: true, stability: "stable" }, error_constants: { ess_step: 0 } }), "Closed loop stable, step error 0");
  assert.equal(marginNote(null), "");
});
