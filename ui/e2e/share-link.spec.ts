import { expect, test } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const STUDIO = `${BASE}/?view=studio&tab=circuits`;

test("a shared link opens the sender's circuit and leaves the reader's own alone", async ({ browser }) => {
  const sender = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const from = await sender.newPage();
  await from.goto(STUDIO);
  await expect(from.locator(".react-flow__node").first()).toBeVisible();
  await from.getByRole("button", { name: "Share" }).click();
  await expect(from.getByRole("status").filter({ hasText: "Link copied" })).toBeVisible();
  const link = await from.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("#c=");

  const reader = await (await browser.newContext()).newPage();
  await reader.goto(STUDIO);
  const parts = reader.locator(".react-flow__node");
  await expect(parts.first()).toBeVisible();
  const own = JSON.stringify({
    schema: "arc.circuit.v1",
    nodes: [{ id: "r9", type: "resistor", refdes: "R9", value: 5, unit: "ohm", x: 100, y: 100, rot: 0 }],
    edges: [],
  });
  await reader.evaluate((g) => localStorage.setItem("arc-circuit-sandbox-v1", g), own);

  await reader.goto("about:blank");
  await reader.goto(link);
  await expect(reader.getByText("This circuit was shared with you.")).toBeVisible();
  await expect(parts).toHaveCount(6);
  await reader.waitForTimeout(900); // longer than the autosave delay
  expect(await reader.evaluate(() => localStorage.getItem("arc-circuit-sandbox-v1"))).toBe(own);

  await reader.getByRole("button", { name: /^Undo/ }).first().click();
  await expect(parts).toHaveCount(1);
  expect(reader.url()).not.toContain("#c=");
});

test("a broken link says so and shows the reader's circuit", async ({ page }) => {
  await page.goto(`${STUDIO}#c=bm90LWEtY2lyY3VpdA`);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await expect(page.getByText("That link does not hold a circuit")).toHaveCount(1);
});
