import { test, expect, Page } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function open(page: Page, view = "") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?view=studio&tab=signals${view ? `&sv=${view}` : ""}`);
  await expect(page.getByTestId("signals-studio")).toBeVisible({ timeout: 60_000 });
  return errors;
}

// The studio's values are shared with MCP agents and kept on disk, so start each test clean.
test.beforeEach(async ({ request }) => {
  await request.post(`${BASE}/api/signals/reset`, { data: {} });
});

/** Change values the way an MCP agent's signals_studio_set does (same state, author "agent"). */
async function agentSet(view: string, params: object) {
  const { execFileSync } = await import("node:child_process");
  const code = [
    "import json, sys",
    "from electrical_engineer.signals_studio.mcp_tools import handle_tool",
    "out = handle_tool('signals_studio_set', json.loads(sys.argv[1]))",
    "assert 'error' not in out, out",
  ].join("\n");
  execFileSync("uv", ["run", "python", "-c", code, JSON.stringify({ view, params })], { cwd: "..", stdio: "pipe" });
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

test("students can type any value, including course-style values beyond the slider", async ({ page }) => {
  const errors = await open(page, "convolution");
  // x(t) = rect(t/4): wider than the slider's 0.2…4 s default range.
  const width = page.getByLabel("Width w value");
  await width.fill("7.5");
  await width.press("Enter");
  await expect(width).toHaveValue("7.5");
  await expect(page.getByRole("slider", { name: "Width w" })).toHaveValue("7.5");
  // h(t) = e^(−5t)u(t − 2), typed as arithmetic.
  const rate = page.getByLabel("Decay rate a value");
  await rate.fill("10/2");
  await rate.press("Enter");
  await expect(rate).toHaveValue("5");
  await page.getByLabel("Shift t₀ value").nth(1).fill("2");
  await page.getByLabel("Shift t₀ value").nth(1).press("Enter");
  await expect(page.locator(".ss-formula")).toContainText("e−5(t−2)");
  // A width of zero is refused with a reason, and the value doesn't change.
  await width.fill("0");
  await expect(page.locator(".ss-field-error")).toContainText("above 0");
  await width.press("Enter");
  await expect(width).toHaveValue("7.5");
  expect(errors).toEqual([]);
});

test("course examples load with their values and the results card shows the check", async ({ page }) => {
  const errors = await open(page, "transform");
  await page.getByLabel("Course example").selectOption({ label: "rect(t/4)·cos 10t" });
  await expect(page.getByLabel("Width w value")).toHaveValue("4");
  await expect(page.getByLabel("Carrier f_c value")).toHaveValue("1.59");
  await page.getByRole("tab", { name: "Sampling" }).click();
  await page.getByLabel("Course example").selectOption({ label: "sinc²(5t) undersampled at 5 Hz" });
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toBeVisible();
  await expect(readout(page, "Meets Nyquist").locator("dd")).toHaveText("no");
  await expect(readout(page, "Meets Nyquist").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("values an agent sets over MCP appear in the open studio", async ({ page, request }) => {
  const errors = await open(page, "convolution");
  await agentSet("series", { wave: "triangle", N: 40, T: 2 });
  await expect(page.getByRole("tab", { name: "Fourier series" })).toHaveAttribute("aria-selected", "true", { timeout: 10_000 });
  await expect(page.locator(".ss-agent-note")).toContainText("Agent set waveform, harmonics N, period in Fourier series");
  await expect(page.getByLabel("Harmonics N value")).toHaveValue("40");
  await expect(page.getByLabel("Period T value")).toHaveValue("2");

  // The studio reports its numbers back for the agent, filed under the agent's revision.
  await expect
    .poll(async () => {
      const st = await (await request.get(`${BASE}/api/signals/state`)).json();
      return st.views.series.N;
    })
    .toBe(40);

  // A student's edit goes the other way.
  const box = page.getByLabel("Harmonics N value");
  await box.fill("7");
  await box.press("Enter");
  await expect
    .poll(async () => (await (await request.get(`${BASE}/api/signals/state`)).json()).views.series.N, { timeout: 10_000 })
    .toBe(7);
  expect(errors).toEqual([]);
});
