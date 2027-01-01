import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=signals`;

test("the bench opens first, and a block can be added, set and removed", async ({ page }) => {
  await page.goto(OPEN);
  await expect(page.locator(".sb-block")).toHaveCount(4);
  await page.getByRole("button", { name: "Gain", exact: true }).click();
  await expect(page.locator(".sb-block")).toHaveCount(5);
  await expect(page.locator(".react-flow__edge")).toHaveCount(4);
  await page.getByRole("slider", { name: /Gain/ }).fill("3");
  await expect(page.locator(".sb-block.is-selected")).toContainText("3 ×");
  await page.reload();
  await expect(page.locator(".sb-block")).toHaveCount(5);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".sb-block")).toHaveCount(4);
});

test("sampling too slowly shows the alias, and a faster rate shows the tone", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByLabel("Start from").selectOption("alias");
  const lines = page.getByRole("img", { name: /frequencies/ });
  await expect(lines).toHaveAttribute("aria-label", /: 3 Hz$/);
  await page.locator(".sb-block", { hasText: "Sampler" }).click();
  await page.getByRole("slider", { name: /Sampling rate/ }).fill("100");
  await page.locator(".sb-block", { hasText: "Low-pass" }).click();
  await expect(lines).not.toHaveAttribute("aria-label", /: 3 Hz/);
});

test("a game is won by matching the dashed wave, and the signal can be heard", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Rescue the tone" }).click();
  const goal = page.getByRole("status").filter({ hasText: "match" });
  await expect(goal).toContainText("needs 85%");
  await page.locator(".sb-block", { hasText: "Low-pass" }).click();
  await page.getByRole("slider", { name: /Cutoff/ }).fill("7");
  await expect(goal).toContainText("Done");
  // Picking another block keeps the stage on the output being matched.
  await page.locator(".sb-block", { hasText: "Noise" }).click();
  await expect(page.getByRole("img", { name: /^Output against time/ })).toBeVisible();
  await page.getByRole("button", { name: /Listen/ }).click();
  await expect(page.getByRole("button", { name: /Listening/ })).toHaveAttribute("aria-pressed", "true");
});

test("Explore keeps the eight pages, and its links still open them", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Explore", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Convolution" })).toBeVisible();
  await page.goto(`${OPEN}&sv=sampling`);
  await expect(page.getByRole("tab", { name: "Sampling" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Build", exact: true }).click();
  await expect(page.getByTestId("signals-bench")).toBeVisible();
});

test("the bench fits a phone and passes the accessibility scan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(OPEN);
  await expect(page.locator(".sb-block")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const scan = await new AxeBuilder({ page }).include(".ss-studio").analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
});

test("Undo brings back what Reset and Remove took away, and a damaged save does not blank the page", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Gain", exact: true }).click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator(".sb-block")).toHaveCount(4);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".sb-block")).toHaveCount(5);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".sb-block")).toHaveCount(5);
  // Written as the next load starts, before the app runs: written any sooner, the open page can save over it.
  await page.addInitScript(() => localStorage.setItem("arc.signals.bench", JSON.stringify({ blocks: [{ id: "s", type: "sine", x: 0, y: 0 }], wires: [] })));
  await page.reload();
  await expect(page.locator(".sb-block")).toHaveCount(1);
});
