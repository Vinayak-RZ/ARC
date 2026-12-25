import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Revision map", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem("arc.revision.confidence");
        if (!window.localStorage.getItem("arc.revision.view")) window.localStorage.setItem("arc.revision.view", "map");
      } catch {
        /* ignore */
      }
    });
  });

  test("tab opens the map and a concept shows its note, needs and unlocks", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Revision map" }).click();
    await page.waitForURL(/tab=revision/);
    await expect(page.getByTestId("rm-root")).toBeVisible({ timeout: 20000 });
    await page.locator('[data-concept="laplace"]').click();
    const panel = page.getByTestId("rm-concept-panel");
    await expect(panel.getByRole("heading", { name: "Laplace transform" })).toBeVisible();
    await expect(panel.getByText("The idea")).toBeVisible();
    await expect(panel.getByText(/^Unlocks \(/)).toBeVisible();
    await expect(page).toHaveURL(/focus=laplace/);
  });

  test("a concept shows its formulas rendered, in a box beside the node", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=laplace`, { waitUntil: "networkidle" });
    const pop = page.getByRole("dialog", { name: /Laplace transform details/ });
    await expect(pop).toBeVisible({ timeout: 20000 });
    await expect(pop.locator(".katex").first()).toBeVisible();
    await expect(pop.locator(".rm-formula-label", { hasText: "Final value" })).toBeVisible();
    await expect(page.locator(".rm-panel")).toHaveCount(0);
  });

  test("tracing dims unrelated concepts", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=laplace`, { waitUntil: "networkidle" });
    await expect(page.locator('[data-concept="laplace"].is-selected')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-concept="rlc"]')).not.toHaveClass(/is-dim/);
    await expect(page.locator('[data-concept="boolean"]')).toHaveClass(/is-dim/);
  });

  test("revision path lists prerequisites earliest first", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=compensation`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Revise what this needs" }).click();
    const tray = page.getByTestId("rm-tray");
    await expect(tray).toBeVisible();
    const rows = tray.locator("ol li");
    await expect(rows.first()).toContainText("Differential equations");
    expect(await rows.count()).toBeGreaterThan(5);
    await expect(page.locator('[data-concept="odes"] .rm-orb-step')).toHaveText("1");
    await tray.getByRole("button", { name: "Flip through" }).click();
    await expect(tray.getByTestId("rm-flip")).toBeVisible();
    await tray.getByRole("button", { name: "Next" }).click();
    await expect(tray.getByText("The idea")).toBeVisible();
  });

  test("links are straight and only the nearest ones show until you ask for all", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await expect(page.locator(".rm-orb-node").first()).toBeVisible({ timeout: 20000 });
    const rest = await page.locator(".react-flow__edge-path.rm-edge").count();
    expect(rest).toBeGreaterThan(0);
    const d = await page.locator(".react-flow__edge-path.rm-edge").first().getAttribute("d");
    expect(d).toMatch(/^M [\d.\-]+ [\d.\-]+ L /);
    await page.getByRole("button", { name: "All links" }).click();
    expect(await page.locator(".react-flow__edge-path.rm-edge").count()).toBeGreaterThan(rest);
  });

  test("full screen button puts the map on its own", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Full screen" }).click();
    await expect(page.getByRole("button", { name: "Exit full screen" })).toBeVisible();
    expect(await page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await page.getByRole("button", { name: "Exit full screen" }).click();
    await expect(page.getByRole("button", { name: "Full screen" })).toBeVisible();
  });

  test("search finds a concept and selects it", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await page.getByLabel("Search concepts").fill("nyquist");
    await page.getByRole("option", { name: /Bode and Nyquist/ }).click();
    await expect(page.getByTestId("rm-concept-panel").getByRole("heading", { name: "Bode and Nyquist" })).toBeVisible();
  });

  test("outline view offers the same concepts and panel", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Outline" }).click();
    await expect(page.getByTestId("rm-outline")).toBeVisible();
    await page.getByRole("button", { name: /Routh stability/ }).click();
    await expect(page.getByTestId("rm-concept-panel").getByRole("heading", { name: "Routh stability" })).toBeVisible();
  });

  test("suggest a change saves feedback", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=routh`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Suggest a change" }).click();
    await page.getByLabel("What is wrong").selectOption("note_needs_work");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(/Saved/)).toBeVisible();
  });

  test("subject page links into the map with a course lens", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&subject=eec-204`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "What this builds on" }).click();
    await page.waitForURL(/tab=revision/);
    await expect(page.getByLabel("Course lens")).toHaveValue("eec-204", { timeout: 20000 });
  });

  test("a phone offers the roadmap and the outline, and neither scrolls sideways", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    const views = page.getByRole("group", { name: "View" });
    await expect(views.getByRole("button")).toHaveText(["Roadmap", "Outline"]);
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await expect(page.getByTestId("rm-outline")).toBeVisible({ timeout: 20000 }); // the map was remembered, and it needs a wide page
    expect(await sideways()).toBeLessThanOrEqual(0);
    await views.getByRole("button", { name: "Roadmap" }).click();
    await expect(page.getByTestId("rd-roadmap")).toBeVisible();
    expect(await sideways()).toBeLessThanOrEqual(0);
  });
});

test.describe("Revision map views", () => {
  test("opens on the roadmap, numbers what a topic needs, and remembers the chosen view", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    const roadmap = page.getByTestId("rd-roadmap");
    await expect(roadmap).toBeVisible({ timeout: 20000 });
    await expect(roadmap.locator("[data-topic]")).toHaveCount(53);
    await roadmap.locator('[data-topic="compensation"]').click();
    await expect(page.getByTestId("rm-concept-panel").getByRole("heading", { name: "PID and compensation" })).toBeVisible();
    await expect(roadmap.locator('[data-topic="odes"] .rd-step')).toContainText("1");

    await page.getByRole("button", { name: "Board", exact: true }).click();
    const board = page.getByTestId("rd-board");
    await expect(board.locator('[data-topic="compensation"]')).toHaveAttribute("aria-pressed", "true");
    await expect(board.locator(".rd-lines path").first()).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("rm-concept-panel")).toHaveCount(0);

    await page.reload({ waitUntil: "networkidle" });
    await expect(board).toBeVisible({ timeout: 20000 });
  });

  test("each stage offers a lesson, and a finished one makes way for the next", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    const lessons = page.locator(".rd-lesson");
    await expect(lessons).toHaveCount(9, { timeout: 20000 });
    const first = await lessons.first().locator("strong").innerText();
    await lessons.first().click();
    await expect(page).toHaveURL(/tab=explore&focus=/);
    const id = new URL(page.url()).searchParams.get("focus")!;
    await page.evaluate((x) => localStorage.setItem("arc-lessons-done", JSON.stringify({ [x]: { steps: [0], total: 1 } })), id);
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await expect(lessons.first().locator("strong")).not.toHaveText(first);
  });

  test("Enter in the search opens the best match, and a link brings its topic on screen", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await page.getByLabel("Find a topic").fill("per-unit");
    await page.getByLabel("Find a topic").press("Enter");
    await expect(page.getByTestId("rm-concept-panel").getByRole("heading", { level: 2 }).first()).toContainText("Per-unit");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator(".rd-topic.is-selected")).toBeInViewport();
  });

  test("a course link opens the map even when another view is remembered", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=subject:eec-204`, { waitUntil: "networkidle" });
    await expect(page.getByLabel("Course lens")).toHaveValue("eec-204", { timeout: 20000 });
  });
});
