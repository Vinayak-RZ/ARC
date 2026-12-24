import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { coordination, idmtTime } from "./idmt.js";

describe("idmt", () => {
  it("standard PSM10 TMS1", () => {
    const t = idmtTime({ i_fault_a: 1000, ct_primary_a: 100, plug_setting: 1, tms: 1, curve: "standard" });
    assert.ok(Math.abs(t - 2.971) < 0.01, String(t));
  });
  it("a coordination interval of 0 is not replaced by 0.3 s", () => {
    const relay = { i_fault_a: 1000, r1_ct_primary_a: 100, r1_plug_setting: 1, r1_tms: 0.1, r2_ct_primary_a: 200, r2_plug_setting: 1 };
    assert.ok(Math.abs(coordination({ ...relay, cti_s: 0 }).cti) < 1e-12);
    assert.ok(Math.abs(coordination({ ...relay }).cti - 0.3) < 1e-12);
  });
});
