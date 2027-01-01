import { test, expect, Page, APIRequestContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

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
    await expect(page.locator(".ds-timing")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("sim-summary").locator(".ds-sop")).toContainText(/[01]/);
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

  // And back: State machine returns to the Mealy machine we left, as it was.
  await page.getByRole("button", { name: "State machine" }).click();
  await expect(preset).toHaveValue("sequence_detector_101_mealy", { timeout: 30_000 });
  await expect(page.locator(".ds-state-node").first()).toBeVisible();
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
});

for (const width of [1280, 1440]) {
  test(`the top stays the same in both views and nothing scrolls sideways (${width})`, async ({ page, request }) => {
    await openGoldenSession(page, request, "sequence_detector_101", width);
    const fits = () => page.locator(".tb-page").evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(await fits()).toBe(true);
    const x = async () => (await page.getByRole("group", { name: "View", exact: true }).boundingBox())!.x;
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
  await expect(page.locator(".ds-timing")).toBeVisible({ timeout: 30_000 });
  // CLK, n, d, state and the one output row
  await expect(page.getByTestId("fsm-timing").locator("text.ds-tg-label")).toContainText(["CLK", "n", "d", "state", "dispense"]);
  await expect(page.getByLabel("Simulation input string")).toHaveValue("10 10 10 00 01 01");
});

test("two-bit Moore outputs show their full code", async ({ page, request }) => {
  await openGoldenSession(page, request, "counter_2bit");
  await expect(page.locator(".ds-state-node .ds-out").first()).toContainText(/z=[01]{2}/, { timeout: 60_000 });
});

/** Counts how often the full-page loading screen appears from now on. */
async function watchBootScreen(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __boot: number }).__boot = 0;
    new MutationObserver(() => {
      if (document.body.innerText.includes("Opening Digital Studio")) (window as unknown as { __boot: number }).__boot++;
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
}
const bootCount = (page: Page) => page.evaluate(() => (window as unknown as { __boot: number }).__boot);

test("switching sections never shows the opening screen and keeps each sections edits", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await openGoldenSession(page, request, "full_adder_carry");
  await expect(page.getByTestId("logic-canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("logic-status")).toHaveText("Verified", { timeout: 30_000 });
  await watchBootScreen(page);

  const gates = page.locator(".ds-gate-node");
  const before = await gates.count();
  await page.getByRole("button", { name: "Add NOT gate" }).click();
  await expect(gates).toHaveCount(before + 1);

  // Logic -> State machine (Moore) -> Mealy -> Logic: the added gate is still there.
  await page.getByRole("button", { name: "State machine" }).click();
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Preset")).toHaveValue("sequence_detector_101");
  await page.getByRole("button", { name: "Mealy", exact: true }).click();
  await expect(page.getByLabel("Preset")).toHaveValue("sequence_detector_101_mealy", { timeout: 30_000 });
  await page.getByRole("button", { name: /Logic & timing/ }).click();
  await expect(page.getByTestId("logic-canvas")).toBeVisible();
  await expect(gates).toHaveCount(before + 1);
  await expect(page.getByLabel("Preset")).toHaveValue("full_adder_carry");

  // Picking another example in a section does not show the opening screen either.
  await page.getByLabel("Preset").selectOption("hazard_static1");
  await expect(page.getByLabel("Preset")).toHaveValue("hazard_static1");
  await expect(page.getByTestId("logic-status")).toHaveText("Verified", { timeout: 30_000 });
  expect(await bootCount(page)).toBe(0);
  expect(errors).toEqual([]);
});

test("State machine opens as one page with every result already in", async ({ page, request }) => {
  await openGoldenSession(page, request, "sequence_detector_101", 1440);
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  // results are there without pressing anything or opening a tab
  await expect(page.getByTestId("sim-status")).toHaveText("Verified", { timeout: 30_000 });
  await expect(page.getByTestId("say")).toHaveText("In goes 1011, out comes 0010. It stops in S1.");
  for (const name of ["State table", "Simulation", "Timing"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  await expect(page.getByTestId("fsm-timing")).toBeVisible();
  await expect(page.getByTestId("sim-summary")).toContainText("0010");
  await expect(page.getByTestId("state-table").locator("tbody tr")).toHaveCount(4);
  await expect(page.getByTestId("sim-trace").locator("tbody tr")).toHaveCount(4);
  await expect(page.getByTestId("eq-D1")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("design-cost")).toContainText("2");
  await expect(page.getByTestId("fsm-fmax")).toContainText("212.8 MHz");
  await expect(page.getByTestId("slack-working")).toBeVisible();
  // the picture, its numbers and the set up share the first screen
  for (const name of ["Picture", "Set up"]) expect((await page.getByRole("region", { name, exact: true }).boundingBox())!.y).toBeLessThan(300);
});

test("the index moves through the page, and key numbers stay when the picture is gone", async ({ page, request }) => {
  await openGoldenSession(page, request, "sequence_detector_101", 1366);
  await expect(page.getByTestId("sim-status")).toHaveText("Verified", { timeout: 60_000 });
  const index = page.getByRole("navigation", { name: "On this page" });
  await expect(page.locator(".tb-strip")).not.toHaveClass(/is-on/);
  for (const name of ["Graphs", "Working", "Notes"]) {
    await index.getByRole("button", { name }).click();
    await expect(index.getByRole("button", { name })).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("heading", { name, exact: true, level: 2 })).toBeInViewport();
  }
  await expect(page.locator(".tb-strip")).toHaveClass(/is-on/);
  await expect(page.locator(".tb-strip")).toContainText("212.8 MHz");
});

test("the wheel scrolls the page even over the drawing", async ({ page, request }) => {
  await openGoldenSession(page, request, "sequence_detector_101", 1366);
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  const box = (await page.locator(".tb-canvas").boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 40);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.locator(".tb-page").evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
});

test("picking a state or a gate opens its settings in sight, on a phone too", async ({ page, request }) => {
  for (const [golden, node, panel] of [["sequence_detector_101", ".ds-state-node", "State inspector"], ["hazard_static1", '.react-flow__node:has-text("n1")', ""]]) {
    await openGoldenSession(page, request, golden, 390);
    await page.locator(node).first().click();
    const box = panel ? page.getByRole("region", { name: panel }) : page.getByTestId("logic-inspector");
    await expect(box).toBeInViewport({ timeout: 10_000 });
  }
});

test("what you change is listed in Notes", async ({ page, request }) => {
  await openGoldenSession(page, request, "sequence_detector_101");
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Add state", exact: true }).click();
  await expect(page.getByTestId("edit-history")).toContainText("You: added a state", { timeout: 30_000 });
});

for (const [golden, ready] of [["vending_machine", "fsm-numbers"], ["hazard_static1", "timing-summary"], ["register_path_fmax", "seq-numbers"], ["ripple_vs_sync_3bit", "seq-numbers"]]) {
  for (const width of [390, 1366]) {
    test(`${golden} fits and has no accessibility faults at ${width}`, async ({ page, request }) => {
      await openGoldenSession(page, request, golden, width);
      await expect(page.getByTestId(ready)).toContainText("Verified", { timeout: 60_000 });
      for (const name of ["Picture", "Numbers", "Set up", "Graphs", "Working", "Notes"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
      await expect.poll(() => page.locator(".tb-page").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      const found = await new AxeBuilder({ page }).include(".tb-page").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(found.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(", ")}`)).toEqual([]);
    });
  }
}

test("state machine: undo and redo an added state with the keyboard", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGoldenSession(page, request, "sequence_detector_101");
  const states = page.locator(".ds-state-node");
  await expect(states.first()).toBeVisible({ timeout: 60_000 });
  const before = await states.count();
  await page.getByRole("button", { name: "Add state", exact: true }).click();
  await expect(states).toHaveCount(before + 1, { timeout: 30_000 });
  await page.keyboard.press("Control+z");
  await expect(states).toHaveCount(before, { timeout: 30_000 });
  await page.keyboard.press("Control+y");
  await expect(states).toHaveCount(before + 1, { timeout: 30_000 });
});
