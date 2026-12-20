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

async function openGoldenSession(page: Page, request: APIRequestContext, golden: string, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  const r = await request.post(`${BASE}/api/digital-studio/sessions`, { data: { title: golden, golden } });
  const body = await r.json();
  await page.goto(`${BASE}/?view=studio&tab=digital&session=${body.session_id}`);
  await expect(page.getByLabel("Preset")).toBeVisible({ timeout: 60_000 });
}

async function presetIds(page: Page): Promise<string[]> {
  return page.getByLabel("Preset").locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
}

test("examples follow the section and switching never opens a browser dialog", async ({ page, request }) => {
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await openGoldenSession(page, request, "sequence_detector_101");
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  const preset = page.getByLabel("Preset");

  // State machine + Moore: only Moore examples.
  await expect(preset).toHaveValue("sequence_detector_101");
  let ids = await presetIds(page);
  expect(ids.length).toBeGreaterThanOrEqual(5);
  expect(ids).toContain("traffic_light");
  expect(ids).not.toContain("sequence_detector_101_mealy");
  expect(ids).not.toContain("full_adder_carry");
  await expect(page.getByTestId("example-summary")).not.toBeEmpty();

  // Moore -> Mealy loads the first Mealy example, with in/out labels, without a dialog.
  await page.getByRole("button", { name: "Mealy", exact: true }).click();
  await expect(preset).toHaveValue("sequence_detector_101_mealy", { timeout: 30_000 });
  await expect(page.locator(".ds-state-node").first()).toBeVisible();
  ids = await presetIds(page);
  expect(ids.length).toBeGreaterThanOrEqual(5);
  expect(ids).toContain("sequence_detector_101_mealy");
  expect(ids).not.toContain("sequence_detector_101");
  await expect(page.locator(".ds-edge-label").first()).toContainText("/");
  await expect(page.locator(".ds-state-node .ds-out")).toHaveCount(0);

  // State machine -> Logic & timing loads the first logic example.
  await page.getByRole("button", { name: /Logic & timing/ }).click();
  await expect(page.getByTestId("logic-canvas")).toBeVisible({ timeout: 30_000 });
  await expect(preset).toHaveValue("full_adder_carry");
  ids = await presetIds(page);
  expect(ids.length).toBeGreaterThanOrEqual(5);
  expect(ids).toContain("hazard_static1");
  expect(ids).not.toContain("sequence_detector_101");
  await expect(page.getByTestId("logic-status")).toHaveText("Verified", { timeout: 30_000 });

  // And back: State machine returns to the Moore default.
  await page.getByRole("button", { name: "State machine" }).click();
  await expect(preset).toHaveValue("sequence_detector_101", { timeout: 30_000 });
  await expect(page.locator(".ds-state-node").first()).toBeVisible();
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
});

for (const width of [1280, 1440]) {
  test(`toolbar is identical in both views and does not scroll (${width})`, async ({ page, request }) => {
    await openGoldenSession(page, request, "sequence_detector_101", width);
    const bar = page.locator(".studio-bar");
    const fits = () => bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(await fits()).toBe(true);
    const x = async () => (await page.getByRole("group", { name: "Zoom" }).boundingBox())!.x;
    const before = await x();
    await page.getByRole("button", { name: /Logic & timing/ }).click();
    await expect(page.getByTestId("logic-canvas")).toBeVisible({ timeout: 30_000 });
    expect(await fits()).toBe(true);
    expect(Math.abs((await x()) - before)).toBeLessThan(1);
    await expect(page.locator(".react-flow__controls")).toHaveCount(0);
  });
}

test("multi-bit input machine simulates and shows one row per input bit", async ({ page, request }) => {
  await openGoldenSession(page, request, "vending_machine");
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Simulate", exact: true }).first().click();
  await page.getByRole("tab", { name: "Sim" }).click();
  await expect(page.locator(".ds-timing")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".ds-timing-row")).toHaveCount(4); // n, d, out, state
  await expect(page.getByLabel("Simulation input string")).toHaveValue("10 10 10 00 01 01");
});

test("two-bit Moore outputs show their full code", async ({ page, request }) => {
  await openGoldenSession(page, request, "counter_2bit");
  await expect(page.locator(".ds-state-node .ds-out").first()).toContainText(/z=[01]{2}/, { timeout: 60_000 });
});
