import { test, expect, Page } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function open(page: Page, view = "") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?view=studio&tab=signals${view ? `&sv=${view}` : ""}`);
  await expect(page.getByTestId("signals-studio")).toBeVisible({ timeout: 60_000 });
  return errors;
}

const readout = (page: Page, label: string | RegExp) => page.locator(".ss-readout").filter({ has: page.locator("dt", { hasText: label }) });

test("signals opens as its own studio with five views", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator(".syllabus-studio")).toHaveCount(0);
  for (const name of ["Convolution", "Fourier series", "Fourier transform", "Laplace / s-plane", "Sampling"]) {
    await expect(page.getByRole("tab", { name })).toBeVisible();
  }
  await expect(page.locator(".ss-formula .katex").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("discrete convolution is verified by the solver and follows the inputs", async ({ page }) => {
  const errors = await open(page, "convolution");
  await page.getByRole("radio", { name: "Discrete" }).click();
  const seq = readout(page, /^y\[0…/);
  await expect(seq.locator("dd")).toHaveText("1, 3, 6, 5, 3");
  await expect(seq.locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await page.getByLabel("h values").fill("1, -1");
  await expect(readout(page, /^y\[0…/).locator("dd")).toHaveText("1, 1, 1, -3");
  await expect(readout(page, /^y\[0…/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("more harmonics change the Fourier partial sum", async ({ page }) => {
  const errors = await open(page, "series");
  await expect(page.locator(".ss-legend").first()).toContainText("N = 5");
  await page.getByRole("slider", { name: "Harmonics N" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".ss-legend").first()).toContainText("N = 6");
  await expect(readout(page, "fundamental").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("a right-half-plane pole is flagged unstable", async ({ page }) => {
  const errors = await open(page, "laplace");
  await expect(page.locator(".ss-status")).toHaveText("Stable");
  await page.getByLabel("Preset").selectOption("unstable");
  await expect(page.locator(".ss-status")).toHaveText("Unstable");
  await page.getByLabel("Preset").selectOption("rlc");
  await expect(readout(page, /^h\(/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("sampling below Nyquist shows the alias, and oversampling clears it", async ({ page }) => {
  const errors = await open(page, "sampling");
  await expect(readout(page, "Meets Nyquist").locator("dd")).toHaveText("no");
  await expect(readout(page, "Apparent frequency").locator("dd")).toContainText("1");
  await page.getByRole("button", { name: /Oversample/ }).click();
  await expect(readout(page, "Meets Nyquist").locator("dd")).toHaveText("yes");
  await expect(readout(page, "Meets Nyquist").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("Start animates the convolution slide and Stop freezes it", async ({ page }) => {
  const errors = await open(page, "convolution");
  const time = page.getByRole("slider", { name: "Time t" });
  const at = async () => Number(await time.inputValue());
  const t0 = await at();
  await page.getByRole("button", { name: /Start/ }).click();
  await expect.poll(at).not.toBe(t0);
  await page.getByRole("button", { name: /Stop/ }).click();
  const frozen = await at();
  await page.waitForTimeout(400);
  expect(await at()).toBe(frozen);
  expect(errors).toEqual([]);
});
