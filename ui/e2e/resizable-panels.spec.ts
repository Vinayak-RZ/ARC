// Resizable panels: every split region has a keyboard- and pointer-operable separator.
import { test, expect, Page, APIRequestContext } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";
const DESKTOP = { width: 1440, height: 900 };

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  // The shipped curriculum has no topics, and without them the topics column never renders.
  await page.route("**/api/learn/curriculum", async (route) => {
    const response = await route.fetch({ maxRetries: 2 }); // a dropped kept-alive connection
    const json = await response.json();
    for (const sem of json.semesters) for (const sub of sem.subjects) {
      if (sub.id === "eec-303") sub.topics = [1, 2, 3].map((i) => ({ id: `t${i}`, title: `Topic ${i}`, done: false }));
    }
    await route.fulfill({ response, json });
  });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("arc-test-cleared")) {
      for (const k of Object.keys(localStorage)) if (k.startsWith("arc.layout.")) localStorage.removeItem(k);
      sessionStorage.setItem("arc-test-cleared", "1");
    }
  });
});

test.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

async function controlUrl(request: APIRequestContext) {
  const res = await request.post(`${BASE}/api/control-studio/sessions`, { data: { title: "E2E resize", golden: "pid_dc_motor" } });
  expect(res.ok()).toBeTruthy();
  const { session_id } = await res.json();
  return `${BASE}/?view=studio&session=${session_id}`;
}

const sepOf = (page: Page, name: string) => page.getByRole("separator", { name });
const size = (page: Page, sel: string, axis: "w" | "h" = "w") =>
  page.locator(sel).first().evaluate((el, a) => el.getBoundingClientRect()[a === "w" ? "width" : "height"], axis);

async function drag(page: Page, name: string, dx: number, dy = 0) {
  const sep = sepOf(page, name);
  await sep.hover(); // scrolls it into view and waits until the page has stopped moving
  const box = (await sep.boundingBox())!;
  const top = Math.max(box.y, 0);
  const x = box.x + box.width / 2;
  const y = top + Math.min((Math.min(box.y + box.height, page.viewportSize()!.height) - top) / 2, 300);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}

test.describe("Control Studio", () => {
  test("drag, persist, reset, keyboard and canvas minimum", async ({ page, request }) => {
    await page.goto(await controlUrl(request));
    await expect(page.locator(".studio-results")).toBeVisible({ timeout: 60_000 });
    const sep = sepOf(page, "Resize results panel");
    await expect(sep).toBeVisible();
    await expect(sep).toHaveAttribute("aria-orientation", "vertical");

    const w0 = await size(page, ".studio-results");
    const c0 = await size(page, ".cs-canvas-col");
    await drag(page, "Resize results panel", -120);
    const w1 = await size(page, ".studio-results");
    expect(w1).toBeGreaterThanOrEqual(w0 + 100);
    expect(await size(page, ".cs-canvas-col")).toBeLessThan(c0 - 100);

    await page.reload();
    await expect(page.locator(".studio-results")).toBeVisible({ timeout: 60_000 });
    expect(Math.abs((await size(page, ".studio-results")) - w1)).toBeLessThan(2);

    await sepOf(page, "Resize results panel").dblclick();
    expect(Math.abs((await size(page, ".studio-results")) - w0)).toBeLessThan(2);

    await sepOf(page, "Resize results panel").focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
    expect(Math.abs((await size(page, ".studio-results")) - (w0 + 48))).toBeLessThan(2);
    await page.keyboard.press("Enter");
    expect(Math.abs((await size(page, ".studio-results")) - w0)).toBeLessThan(2);

    await drag(page, "Resize results panel", -1200);
    expect(await size(page, ".cs-canvas-col")).toBeGreaterThanOrEqual(355);
    await sepOf(page, "Resize results panel").focus();
    await page.keyboard.press("End");
    expect(await size(page, ".cs-canvas-col")).toBeGreaterThanOrEqual(355);

    await sepOf(page, "Resize results panel").dblclick();
    const pal = await size(page, ".studio-palette-pane");
    await drag(page, "Resize block palette", 60);
    expect(await size(page, ".studio-palette-pane")).toBeGreaterThanOrEqual(pal + 50);
  });

  test("no separators on a phone", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(await controlUrl(request));
    await expect(page.locator(".studio-results")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("separator")).toHaveCount(0);
  });
});

type Surface = {
  name: string;
  url: (r: APIRequestContext) => Promise<string>;
  ready: string;
  prep?: (p: Page) => Promise<void>;
  sep: string;
  panel: string;
  axis: "w" | "h";
  dx: number;
  dy: number;
  grows: boolean;
};

const SURFACES: Surface[] = [
  { name: "Circuit inspector", url: async () => `${BASE}/?view=studio&tab=circuits`, ready: ".studio-circuit-inspector",
    sep: "Resize inspector", panel: ".studio-circuit-inspector", axis: "w", dx: -80, dy: 0, grows: true },
  { name: "Circuit dock", url: async () => `${BASE}/?view=studio&tab=circuits`, ready: ".studio-circuit-results",
    prep: async (p) => { await p.getByRole("tab", { name: "Waveforms" }).click(); },
    sep: "Resize waveform dock", panel: ".studio-circuit-results", axis: "h", dx: 0, dy: -80, grows: true },
  { name: "Circuit activity", url: async (r) => {
      const res = await r.post(`${BASE}/api/examples/rlc-step/run`, { data: {} });
      return `${BASE}/?view=studio&tab=circuits&run=${(await res.json()).run_id}`; },
    ready: ".studio-lab-drawer", sep: "Resize activity panel", panel: ".studio-lab-drawer", axis: "w", dx: -80, dy: 0, grows: true },
  // Every Digital section sets its own default grid, so each one needs its own check.
  ...[
    { section: "state machine", golden: "sequence_detector_101", ready: ".ds-state-node" },
    { section: "logic", golden: "hazard_static1", ready: "[data-testid=logic-canvas]" },
    { section: "sequential", golden: "setup_hold_window", ready: "[data-testid=seq-canvas]", side: "parameters panel" },
  ].flatMap(({ section, golden, ready, side = "palette" }): Surface[] => {
    const url = async (r: APIRequestContext) => {
      const res = await r.post(`${BASE}/api/digital-studio/sessions`, { data: { title: golden, golden } });
      return `${BASE}/?view=studio&tab=digital&session=${(await res.json()).session_id}`;
    };
    return [
      { name: `Digital ${section} ${side}`, url, ready, sep: `Resize ${side}`, panel: ".studio-palette-pane", axis: "w", dx: 60, dy: 0, grows: true },
      { name: `Digital ${section} results`, url, ready, sep: "Resize results panel", panel: ".ds-dock", axis: "h", dx: 0, dy: -80, grows: true },
    ];
  }),
  { name: "Signals parameters", url: async () => `${BASE}/?view=studio&tab=signals&sv=convolution`, ready: ".ss-side",
    sep: "Resize parameters panel", panel: ".ss-side", axis: "w", dx: -80, dy: 0, grows: true },
  { name: "Revision outline", url: async () => `${BASE}/?view=learn&tab=revision`, ready: "[role=group][aria-label=View]",
    prep: async (p) => { await p.getByRole("button", { name: "Outline" }).click(); await p.getByTestId("rm-outline").waitFor(); },
    sep: "Resize concept panel", panel: ".rm-panel", axis: "w", dx: -80, dy: 0, grows: true },
  { name: "Learn subject nav", url: async () => `${BASE}/?view=learn&subject=eec-303`, ready: ".bc-subj-actions", phonePrep: true,
    prep: async (p) => { await p.getByRole("button", { name: /^(Open course notes|Practice & labs)$/ }).click(); await p.locator(".learn-outline ol").waitFor(); },
    sep: "Resize topics column", panel: ".learn-outline", axis: "w", dx: 60, dy: 0, grows: true },
  { name: "Problem parameters", url: async (r) => {
      const res = await r.post(`${BASE}/api/examples/divider/run`, { data: {} });
      return `${BASE}/?problem=${(await res.json()).run_id}`; },
    ready: ".problem-detail-body",
    prep: async (p) => { await p.getByRole("button", { name: /Parameters/ }).first().click(); await p.locator(".parameters-drawer").waitFor(); },
    sep: "Resize parameters drawer", panel: ".parameters-drawer", axis: "w", dx: -60, dy: 0, grows: true },
  { name: "Lab controls", url: async () => `${BASE}/?view=studio&tab=labs&lab=rectifier`, ready: ".lab-controls",
    sep: "Resize controls column", panel: ".lab-controls", axis: "w", dx: 60, dy: 0, grows: true },
];

for (const s of SURFACES) {
  test(`${s.name}: separator resizes at desktop width, and the size survives a reload`, async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.goto(await s.url(request), { waitUntil: "domcontentloaded" });
    await page.locator(s.ready).first().waitFor({ timeout: 60_000 });
    await s.prep?.(page);
    const sep = sepOf(page, s.sep);
    await expect(sep).toBeVisible({ timeout: 20_000 });
    const before = await size(page, s.panel, s.axis);
    await drag(page, s.sep, s.dx, s.dy);
    const after = await size(page, s.panel, s.axis);
    expect(after).toBeGreaterThanOrEqual(before + 40);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(s.ready).first().waitFor({ timeout: 60_000 });
    if (!(await sep.isVisible())) await s.prep?.(page);
    await expect(sep).toBeVisible({ timeout: 20_000 });
    // An animated course page can take seconds to answer one measurement on a busy machine.
    await expect.poll(async () => Math.abs((await size(page, s.panel, s.axis)) - after), { timeout: 30_000 }).toBeLessThan(2);
  });
}

test("no separators at phone width on split surfaces", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const s of SURFACES.filter((x) => !x.prep || x.phonePrep)) {
    await page.goto(await s.url(request), { waitUntil: "domcontentloaded" });
    await page.locator(s.ready).first().waitFor({ timeout: 60_000 });
    if (s.phonePrep) await s.prep!(page);
    await expect(page.getByRole("separator"), s.name).toHaveCount(0);
  }
});
