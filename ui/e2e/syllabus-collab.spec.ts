import { expect, test } from "@playwright/test";

const BASE = process.env.STUDIO_URL ?? process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

test.use({ video: "on" });

test("dc-dc studio: agent result, then a human duty change", async ({ page, request }) => {
  const agent = await request.post(`${BASE}/api/syllabus/dcdc`, {
    data: { topology: "buck", vin: 12, duty: 0.5, l_h: 0.001, c_f: 0.0001, fs_hz: 10000, r_ohm: 10 },
  });
  expect(agent.ok()).toBeTruthy();
  const agentBody = await agent.json();
  expect(agentBody.vo_v).toBeCloseTo(6, 5);
  expect(agentBody.figures?.length).toBeGreaterThan(0);

  await page.goto(`${BASE}/?view=studio&tab=dcdc&pm=circuit`);
  await page.getByLabel("Duty, 0 to 1").fill("0.25");
  const out = page.locator(".pe-readout-strip > div", { hasText: "Output (V)" }).locator("dd");
  await expect(out).toHaveText("3.00", { timeout: 20_000 });
  await expect(page.getByText("Inductor current", { exact: true })).toBeVisible();
});
