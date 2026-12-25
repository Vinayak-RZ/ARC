// Run: STUDIO_URL=http://127.0.0.1:8765/?view=studio npx playwright test -c ui/e2e/playwright.config.ts
import { test, expect, Page } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function studioUrl(request: import("@playwright/test").APIRequestContext) {
  const env = process.env.STUDIO_URL;
  if (env && env.includes("session=")) return env;
  const res = await request.post(`${BASE}/api/control-studio/sessions`, {
    data: { title: "E2E layout", golden: "pid_dc_motor" },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const origin = env ? new URL(env).origin : BASE;
  return `${origin}/?view=studio&session=${body.session_id}`;
}
const AREAS = {
  canvas: ".studio-canvas",
  palette: ".studio-palette-pane",
  inspector: ".studio-inspector",
  results: ".studio-results",
} as const;
type Box = { x: number; y: number; width: number; height: number };

const overlap = (a: Box, b: Box) => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0.5 && h > 0.5 ? { w, h } : null;
};

async function boxes(page: Page) {
  const out = {} as Record<keyof typeof AREAS, Box>;
  for (const [name, sel] of Object.entries(AREAS)) {
    const loc = page.locator(sel).first();
    const visible = await loc.isVisible().catch(() => false);
    if (!visible) continue;
    const b = await loc.boundingBox();
    expect(b, `${name} (${sel}) must be visible`).not.toBeNull();
    out[name as keyof typeof AREAS] = b!;
  }
  for (const required of ["canvas", "palette", "results"] as const) {
    expect(out[required], `${required} must be present`).toBeTruthy();
  }
  return out;
}

async function assertNoOverlap(page: Page, label: string) {
  const b = await boxes(page);
  const names = Object.keys(b) as (keyof typeof b)[];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const hit = overlap(b[names[i]], b[names[j]]);
      expect(hit, `${label}: ${names[i]} overlaps ${names[j]} by ${JSON.stringify(hit)}\n${JSON.stringify(b)}`).toBeNull();
    }
  }
  const studio = (await page.locator(".studio").first().boundingBox())!;
  for (const n of names) {
    const r = b[n];
    expect(r.x, `${label}: ${n} left edge`).toBeGreaterThanOrEqual(studio.x - 0.5);
    expect(r.y, `${label}: ${n} top edge`).toBeGreaterThanOrEqual(studio.y - 0.5);
    expect(r.x + r.width, `${label}: ${n} right edge`).toBeLessThanOrEqual(studio.x + studio.width + 0.5);
    expect(r.y + r.height, `${label}: ${n} bottom edge`).toBeLessThanOrEqual(studio.y + studio.height + 0.5);
  }
  expect(b.canvas.height, `${label}: canvas height`).toBeGreaterThanOrEqual(280);
  expect(b.canvas.width, `${label}: canvas width`).toBeGreaterThanOrEqual(400);
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]) {
  test(`studio areas never intersect at ${vp.width}x${vp.height}, before and after Simulate`, async ({ page, request }) => {
    await page.setViewportSize(vp);
    await page.goto(await studioUrl(request));
    await page.locator(AREAS.canvas).waitFor();
    await page.waitForTimeout(400);
    await assertNoOverlap(page, "before Simulate");

    if (process.env.NO_SIM) return;
    await page.locator(".cs-simulate-btn").click();
    await page.locator(".studio-results-stage .studio-step-svg").first().waitFor({ timeout: 120000 });
    await page.waitForFunction(() => {
      const svg = document.querySelector(".studio-results-stage .studio-step-svg");
      const i = document.querySelector<HTMLImageElement>(".studio-results-stage img");
      return !!svg && svg.getBoundingClientRect().height >= 120 && !!i && i.complete && i.naturalWidth > 0;
    });
    await page.waitForTimeout(250);
    await assertNoOverlap(page, "after Simulate");

    const stageBox = (await page.locator(".studio-results-stage.is-step").boundingBox())!;
    const plot = (await page.locator(".studio-results-stage.is-step .studio-step-svg").boundingBox())!;
    expect(plot.y + plot.height).toBeLessThanOrEqual(stageBox.y + stageBox.height + 2);
    const dt = page.locator(".studio-margin dt");
    for (let i = 0; i < (await dt.count()); i++) {
      const t = (await dt.nth(i).boundingBox())!;
      expect(overlap(t, (await boxes(page)).canvas), `margin caption ${i} hidden`).toBeNull();
    }
  });
}

test("block text never renders below 11px on screen", async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(await studioUrl(request));
  await page.locator(".studio-block").first().waitFor();
  await page.waitForTimeout(1600);
  const smallest = await page.evaluate(() => {
    const vp = document.querySelector(".react-flow__viewport") as HTMLElement | null;
    const zoom = vp ? new DOMMatrix(getComputedStyle(vp).transform).a : 1;
    let min = Infinity;
    let where = "";
    document.querySelectorAll(".studio-block *").forEach((el) => {
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent || "").trim());
      if (!hasText) return;
      // Typeset maths: sub/superscripts are smaller by design, so measure the formula's own size.
      if (el.closest(".katex-mathml")) return;
      const root = el.closest(".katex");
      const px = parseFloat(getComputedStyle(root ?? el).fontSize) * zoom;
      if (px < min) {
        min = px;
        where = (el.textContent || "").trim().slice(0, 30);
      }
    });
    return { min, zoom, where };
  });
  expect(smallest.zoom, "fit zoom").toBeGreaterThanOrEqual(0.8);
  expect(smallest.min, `smallest block text ("${smallest.where}") at zoom ${smallest.zoom.toFixed(2)}`).toBeGreaterThanOrEqual(10.9);
});

test("step chart and Bode are both visible at 1440x900 after Simulate", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await page.locator(AREAS.canvas).waitFor();
  await page.locator(".cs-simulate-btn").click();
  const step = page.locator(".studio-results-stage.is-step .studio-step-svg");
  const bode = page.locator(".studio-results-stage.is-aux img");
  await expect(step).toBeVisible({ timeout: 120_000 });
  await expect(bode).toBeVisible({ timeout: 120_000 });
  await page.waitForFunction(() => {
    const i = document.querySelector<HTMLImageElement>(".studio-results-stage.is-aux img");
    return !!i && i.complete && i.naturalWidth > 0;
  });
  const [s, b, results] = await Promise.all([step.boundingBox(), bode.boundingBox(), page.locator(AREAS.results).boundingBox()]);
  expect(s!.height, "step chart height").toBeGreaterThanOrEqual(120);
  expect(b!.height, "Bode height").toBeGreaterThanOrEqual(120);
  expect(overlap(s!, b!), "step and Bode must not overlap").toBeNull();
  for (const [name, box] of [["step", s!], ["Bode", b!]] as const) {
    expect(box.y, `${name} top inside viewport`).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, `${name} bottom inside viewport`).toBeLessThanOrEqual(900);
    expect(box.x + box.width, `${name} inside results column`).toBeLessThanOrEqual(results!.x + results!.width + 1);
  }
});

test("palette keeps its labels and the layout does not jump when a block is selected", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await page.locator(AREAS.canvas).waitFor();
  const before = await boxes(page);
  await expect(page.locator(".studio-palette-row span").first()).toBeVisible();
  await page.locator(".react-flow__node", { hasText: "PID" }).click();
  await page.locator(".studio-inspector:not(.studio-inspector-float)").waitFor();
  await page.waitForTimeout(300);
  await expect(page.locator(".studio-palette-row span").first()).toBeVisible();
  await expect(page.locator(".studio-palette-search")).toBeVisible();
  const after = await boxes(page);
  expect(after.palette.width, "palette width").toBeCloseTo(before.palette.width, 0);
  expect(after.palette.x, "palette x").toBeCloseTo(before.palette.x, 0);
  expect(after.results.x, "results column x").toBeCloseTo(before.results.x, 0);
  expect(after.results.width, "results column width").toBeCloseTo(before.results.width, 0);
  expect(after.canvas.x, "canvas x").toBeCloseTo(before.canvas.x, 0);
  expect(after.canvas.width, "canvas width").toBeCloseTo(before.canvas.width, 0);
  const insp = (await page.locator(".studio-inspector").first().boundingBox())!;
  expect(insp.y, "inspector strip sits under the canvas").toBeGreaterThanOrEqual(after.canvas.y + after.canvas.height - 1);
});

test("changing a parameter marks results out of date until Simulate", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120_000 });
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveCount(0);
  await page.locator(".react-flow__node", { hasText: "PID" }).click();
  await page.getByLabel("Kd").fill("4");
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveText(
    "Diagram changed since this run. Simulate to update.",
  );
  await expect(page.getByTestId("cs-results-status")).toHaveText("Unchecked");
  await page.getByRole("button", { name: "Simulate" }).click();
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveCount(0, { timeout: 120_000 });
});

test("preset picker lists all five goldens and starts the chosen one", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  const select = page.getByLabel("Preset");
  // New goldens may be appended; the original five stay first. allTextContents() does not wait,
  // so wait for the toolbar to render its options first.
  await expect(select.locator("option").first()).toBeAttached({ timeout: 60_000 });
  // "Choose" is there only until the session has loaded.
  await expect(select.locator("option", { hasText: "Choose" })).toHaveCount(0);
  const options = await select.locator("option").allTextContents();
  expect(options.slice(0, 5)).toEqual([
    "PID · DC motor",
    "Unity first order",
    "Lead compensator",
    "Two-area AGC",
    "Low-gain open loop",
  ]);
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120_000 });
  const first = new URL(page.url()).searchParams.get("session");
  await select.selectOption("lead_compensator");
  await expect.poll(() => new URL(page.url()).searchParams.get("session"), { timeout: 30_000 }).not.toBe(first);
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120_000 });
  await expect(select).toHaveValue("lead_compensator");
});

test("one Simulate click sends exactly one simulate request and never shows the stale line", async ({ page, request }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120_000 });
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  await page.waitForTimeout(2000); // let the load-time simulate settle
  // Delay the diagram PUT response so its SSE echo can arrive first (the race that caused a second simulate).
  await page.route("**/diagram", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    const resp = await route.fetch();
    await new Promise((r) => setTimeout(r, 1000));
    await route.fulfill({ response: resp });
  });
  let sims = 0;
  page.on("request", (q) => {
    if (q.method() === "POST" && q.url().endsWith("/simulate")) sims += 1;
  });
  await page.getByRole("button", { name: "Simulate" }).click();
  const chip = page.getByTestId("cs-results-status");
  await expect(page.getByTestId("cs-toolbar-status")).toHaveCount(0);
  const seen = new Set<string>();
  const until = Date.now() + 90_000;
  let settled = 0;
  while (Date.now() < until && settled < 12) {
    const text = await chip.textContent();
    seen.add(`${text}|stale=${await page.locator(".studio-results .cs-stale-banner").count()}`);
    settled = text === "Verified" ? settled + 1 : 0; // keep watching a while after it settles
    await page.waitForTimeout(150);
  }
  expect(sims, "simulate requests for one click").toBe(1);
  expect([...seen].sort()).toEqual(["Checking|stale=0", "Verified|stale=0"]);
});

test("an edit made in another page of the same session shows up, marked out of date", async ({ browser, request }) => {
  test.setTimeout(240_000);
  const url = await studioUrl(request);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await ctx.newPage();
  const b = await ctx.newPage();
  for (const p of [a, b]) {
    await p.goto(url);
    await p.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120_000 });
    await expect(p.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  }
  await a.locator(".react-flow__node", { hasText: "PID" }).click();
  await a.getByLabel("Kp").fill("37");
  await expect(b.locator(".react-flow__node", { hasText: "PID" })).toContainText("Kp 37", { timeout: 15_000 });
  await expect(b.locator(".studio-results .cs-stale-banner")).toHaveText(
    "Diagram changed since this run. Simulate to update.",
    { timeout: 15_000 },
  );
  await ctx.close();
});

test("an agent edit over REST reloads and re-simulates without the stale line", async ({ page, request }) => {
  test.setTimeout(240_000);
  const url = await studioUrl(request);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  const sid = new URL(page.url()).searchParams.get("session");
  const api = `${new URL(url).origin}/api/control-studio/sessions/${sid}`;
  const sess = await (await request.get(api)).json();
  const diagram = sess.diagram;
  diagram.blocks.find((b: { id: string }) => b.id === "pid1").params.kp = 41;
  const put = await request.put(`${api}/diagram`, { data: { diagram, author: "agent", op: "set_param", target: "pid1" } });
  expect(put.ok()).toBeTruthy();
  await expect(page.locator(".react-flow__node", { hasText: "PID" })).toContainText("Kp 41", { timeout: 20_000 });
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveCount(0);
});

const STALE = "Diagram changed since this run. Simulate to update.";

test("selecting or moving a block does not mark results out of date; changing Kp does", async ({ page, request }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  const pid = page.locator(".react-flow__node", { hasText: "PID" });
  await pid.click();
  await page.waitForTimeout(800);
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveCount(0);
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified");
  const box = (await pid.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 32, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveCount(0);
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified");
  await page.getByLabel("Kp").fill("61");
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveText(STALE);
  await expect(page.getByTestId("cs-results-status")).toHaveText("Unchecked");
});

test("results are visible on open without pressing Simulate, with exactly one simulate request", async ({ page, request }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const url = await studioUrl(request);
  let sims = 0;
  page.on("request", (q) => {
    if (q.method() === "POST" && q.url().endsWith("/simulate")) sims += 1;
  });
  await page.goto(url);
  await expect(page.locator(".studio-results-stage.is-step .studio-step-svg")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  await page.waitForTimeout(2500);
  expect(sims, "simulate requests on open").toBe(1);
});

test("Expand opens the plot large and Esc closes it", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await expect(page.getByTestId("cs-results-status")).toHaveText("Verified", { timeout: 120_000 });
  const small = (await page.locator(".studio-results-stage.is-aux .studio-export-plot-frame").boundingBox())!;
  await page.getByRole("button", { name: "Expand plot" }).click();
  const overlay = page.getByTestId("cs-expand-overlay");
  await expect(overlay).toBeVisible();
  const big = (await overlay.locator(".studio-export-plot-frame").boundingBox())!;
  expect(big.width, "expanded plot is wider").toBeGreaterThan(small.width * 1.5);
  await overlay.getByRole("tab", { name: "Nyquist" }).click();
  await expect(overlay.getByRole("tab", { name: "Nyquist" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(overlay).toHaveCount(0);
  await page.getByRole("button", { name: "Expand plot" }).click();
  await overlay.getByRole("button", { name: "Close" }).click();
  await expect(overlay).toHaveCount(0);
});

test("switching preset never shows the previous result as Verified", async ({ page, request }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  const chip = page.getByTestId("cs-results-status");
  await expect(chip).toHaveText("Verified", { timeout: 120_000 });
  const first = new URL(page.url()).searchParams.get("session");
  await page.getByLabel("Preset").selectOption("lead_compensator");
  // From the selection until the new session has simulated, the chip must never read Verified.
  const until = Date.now() + 60_000;
  let sawVerifiedEarly = false;
  let newSession = false;
  while (Date.now() < until) {
    const text = await chip.textContent();
    const sid = new URL(page.url()).searchParams.get("session");
    newSession = sid !== first;
    if (text === "Verified") break;
    await page.waitForTimeout(40);
  }
  // Verified is only allowed once the new session's results are in: its step chart belongs to the new URL session.
  expect(newSession, "Verified appeared before the new session existed").toBe(true);
  void sawVerifiedEarly;
  await expect(page.locator(".studio-results-stage.is-step .studio-step-svg")).toBeVisible();
});


test("step chart plot is tall and its labels never overlap (1440x900)", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await studioUrl(request));
  await page.locator(".cs-simulate-btn").click();
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120000 });
  await page.waitForTimeout(400);
  const plot = (await page.locator(".studio-step-svg").boundingBox())!;
  // svg = plot area plus 12 px above and 40 px of axis numbers and title below
  expect(plot.height - 52, "plot area height").toBeGreaterThanOrEqual(200);
  const clashes = await page.evaluate(() => {
    const svg = document.querySelector(".studio-step-svg")!;
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const texts = [...svg.querySelectorAll("text")].map((n) => ({ t: n.textContent, r: n.getBoundingClientRect() }));
    const out: string[] = [];
    for (let i = 0; i < texts.length; i += 1)
      for (let j = i + 1; j < texts.length; j += 1)
        if (hit(texts[i].r, texts[j].r)) out.push(`"${texts[i].t}" overlaps "${texts[j].t}"`);
    return out;
  });
  expect(clashes).toEqual([]);
});
