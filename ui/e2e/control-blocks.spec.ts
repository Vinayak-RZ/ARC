import { test, expect, type Page } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const nodes = (page: Page) => page.locator(".react-flow__node");
const gain = (page: Page) => page.getByLabel("Block palette").getByRole("button", { name: "Gain", exact: true });
const ids = (page: Page) => nodes(page).evaluateAll((els) => els.map((e) => e.getAttribute("data-id")));
const saved = (page: Page) => page.waitForResponse((r) => r.url().endsWith("/diagram") && r.request().method() === "PUT" && r.ok());

async function open(page: Page) {
  await page.goto(`${BASE}/?view=studio&tab=control`);
  await expect(nodes(page)).toHaveCount(5, { timeout: 30_000 });
  await expect(page.getByText("Simulating…")).toHaveCount(0, { timeout: 60_000 });
}

test("dragging a block in adds exactly one, and so does clicking it", async ({ page }) => {
  await open(page);
  let done = saved(page);
  await gain(page).dragTo(page.locator(".studio-canvas-inner"), { targetPosition: { x: 330, y: 120 } });
  await done;
  await expect(nodes(page)).toHaveCount(6);
  done = saved(page);
  await gain(page).click();
  await done;
  await expect(nodes(page)).toHaveCount(7);
});

test("a deleted block and its wires stay deleted, and its id is not reused", async ({ page }) => {
  await open(page);
  const wires = page.locator(".react-flow__edge");
  await expect(wires).toHaveCount(5); // wires are drawn a moment after the blocks
  const before = await wires.count();
  const pid = nodes(page).filter({ hasText: "PID" });
  const gone = await pid.getAttribute("data-id");
  let done = saved(page);
  await pid.click();
  await page.keyboard.press("Delete");
  await done;
  await page.reload();
  await expect(nodes(page)).toHaveCount(4, { timeout: 30_000 });
  await expect(wires).toHaveCount(before - 2);
  expect(await ids(page)).not.toContain(gone);
  done = saved(page);
  await gain(page).click();
  await done;
  await expect(nodes(page)).toHaveCount(5);
  const now = await ids(page);
  expect(new Set(now).size).toBe(now.length);
});
