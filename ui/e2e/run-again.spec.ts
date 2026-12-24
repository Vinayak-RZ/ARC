import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

async function open(page, recipe: string) {
  const { runs } = await (await page.request.get(`${BASE}/api/runs`)).json();
  const run = runs.find((r) => r.recipe_id === recipe && r.sample);
  test.skip(!run, `no sample run of ${recipe}`);
  await page.goto(`${BASE}/?problem=${run.id}`);
  return run.id;
}

test("changing a value and running gives a new answer and keeps the old one", async ({ page }) => {
  const old = await open(page, "simulate-power-fault");
  await page.getByRole("button", { name: "Parameters" }).click();
  const z0 = page.getByLabel("z0", { exact: true });
  const run = page.getByRole("button", { name: "Run with these values" });
  await expect(run).toBeDisabled();
  await z0.fill("0.4x");
  await expect(page.getByText("Type a number")).toBeVisible();
  await expect(run).toBeDisabled();
  await z0.fill("0.4");
  await run.click();
  await expect(page).not.toHaveURL(new RegExp(old));
  // 3 / (0.1 + 0.1 + 0.4)
  await expect(page.locator(".answer-card")).toContainText("5");
  await expect(z0).toHaveValue("0.4");
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(old));
  await expect(page.locator(".answer-card")).toContainText("6");
});

test("a problem that brings its own circuit sends you to it", async ({ page }) => {
  const id = await open(page, "series-rlc-transient");
  await page.getByRole("button", { name: "Parameters" }).click();
  await page.getByRole("button", { name: "Open the circuit" }).click();
  await expect(page).toHaveURL(new RegExp(`tab=circuits.*run=${id}|run=${id}.*tab=circuits`));
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
});
