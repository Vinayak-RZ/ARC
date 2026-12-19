import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Revision map", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem("arc.revision.confidence");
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

  test("mastering a concept raises the progress count", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=laplace`, { waitUntil: "networkidle" });
    await expect(page.getByText("0 / 53")).toBeVisible({ timeout: 20000 });
    await page.getByRole("button", { name: "Mastered" }).click();
    await expect(page.getByText("1 / 53")).toBeVisible();
    await expect(page.locator('[data-concept="laplace"]')).toHaveClass(/is-solid/);
  });

  test("tracing dims unrelated concepts", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=laplace`, { waitUntil: "networkidle" });
    await expect(page.locator('[data-concept="laplace"].is-selected')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-concept="rlc"]')).not.toHaveClass(/is-dim/);
    await expect(page.locator('[data-concept="boolean"]')).toHaveClass(/is-dim/);
  });

  test("revision path lists prerequisites earliest first and ticking marks solid", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=compensation`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Revise what this needs" }).click();
    const tray = page.getByTestId("rm-tray");
    await expect(tray).toBeVisible();
    const rows = tray.locator("ol li");
    await expect(rows.first()).toContainText("Differential equations");
    const n = await rows.count();
    expect(n).toBeGreaterThan(5);
    await rows.first().getByRole("checkbox").click();
    await expect(rows.first()).toHaveClass(/is-done/);
    await expect(page.locator('[data-concept="odes"]')).toHaveClass(/is-solid/);
  });

  test("shaky concept appears in weak spots with its dependants", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=revision&focus=laplace`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Shaky" }).first().click();
    await expect(page.locator('[data-concept="laplace"]')).toHaveClass(/is-shaky/);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Level \d/ }).click();
    const home = page.getByTestId("rm-panel-home");
    await expect(home.getByText("Laplace transform")).toBeVisible();
    await expect(home.getByText(/later concepts? needs? it/)).toBeVisible();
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

  test("phone shows the outline", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${BASE}/?view=learn&tab=revision`, { waitUntil: "networkidle" });
    await expect(page.getByTestId("rm-outline")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("rm-root")).toHaveCount(0);
  });
});
