import { test, expect, Page, APIRequestContext } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function openDigital(page: Page, request: APIRequestContext) {
  const r = await request.post(`${BASE}/api/digital-studio/sessions`, {
    data: { title: "Sequence detector 101", golden: "sequence_detector_101" },
  });
  const body = await r.json();
  const session_id = body.session_id as string;
  expect(session_id).toBeTruthy();
  await page.goto(`${BASE}/?view=studio&tab=digital&session=${session_id}`);
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  return { session_id };
}

for (const width of [1280, 1440]) {
  test(`digital studio simulate shows timing strip (${width})`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await openDigital(page, request);
    await expect(page.locator(".ds-state-node")).toHaveCount(4);
    await page.getByRole("button", { name: "Simulate", exact: true }).first().click();
    await page.getByRole("tab", { name: "Sim" }).click();
    await expect(page.locator(".ds-timing")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".ds-sop").first()).toContainText(/[01]/);
    expect(errors).toEqual([]);
  });
}
