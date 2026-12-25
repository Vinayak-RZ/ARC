import { test, expect, Page } from "@playwright/test";
import { python } from "./python";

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
  const code = [
    "import json, sys",
    "from electrical_engineer.signals_studio.mcp_tools import handle_tool",
    "out = handle_tool('signals_studio_set', json.loads(sys.argv[1]))",
    "assert 'error' not in out, out",
  ].join("\n");
  python(code, JSON.stringify({ view, params }));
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
  await expect(seq.locator("dd").first()).toHaveText("1, 3, 6, 5, 3");
  await expect(seq.locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await page.getByLabel("h values").fill("1, -1");
  await expect(readout(page, /^y\[0…/).locator("dd").first()).toHaveText("1, 1, 1, -3");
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
  await expect(readout(page, "Meets Nyquist").locator("dd").first()).toHaveText("no");
  await expect(readout(page, "Apparent frequency").locator("dd").first()).toContainText("1");
  await page.getByRole("button", { name: /Oversample/ }).click();
  await expect(readout(page, "Meets Nyquist").locator("dd").first()).toHaveText("yes");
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
  await expect(readout(page, "Meets Nyquist").locator("dd").first()).toHaveText("no");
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

test("students type their own signal, and a formula that doesn't read is refused with a reason", async ({ page }) => {
  const errors = await open(page, "convolution");
  await page.getByLabel("Shape").first().selectOption({ label: "Type your own…" });
  const formula = page.getByLabel("Formula x(t)");
  await formula.fill("exp(-2x)");
  await expect(page.locator(".ss-field-error")).toContainText('Unknown name "x"');
  await formula.fill("exp(-t)*u(t)");
  await formula.press("Enter");
  await expect(page.locator(".ss-formula")).toContainText("exp(-t)*u(t)");
  // e^(−t)u(t) * e^(−t)u(t) = t·e^(−t)u(t): at t = 1, 1/e ≈ 0.3679.
  await page.getByLabel("Shape").nth(1).selectOption({ label: "Type your own…" });
  const h = page.getByLabel("Formula h(t)");
  await h.fill("exp(-t)*u(t)");
  await h.press("Enter");
  const t = page.getByLabel("Time t value");
  await t.fill("1");
  await t.press("Enter");
  await expect(readout(page, /^y\(t\)$/).locator("dd").first()).toHaveText(/^0\.36[78]/);
  expect(errors).toEqual([]);
});

test("an agent can type its own signal over MCP", async ({ page }) => {
  const errors = await open(page, "transform");
  await agentSet("transform", { signal: { expr: "exp(-2t)*u(t)" } });
  await expect(page.getByLabel("Formula g(t)")).toHaveValue("exp(-2t)*u(t)", { timeout: 10_000 });
  // X(0) = ∫ e^(−2t) dt = ½.
  await expect(readout(page, "X(0)").locator("dd").first()).toHaveText(/^0\.50/);
  expect(errors).toEqual([]);
});

test("Module 3: a typed periodic wave, symmetry, and a filter on the harmonics", async ({ page }) => {
  const errors = await open(page, "series");
  await page.getByLabel("Course example").selectOption({ label: "e^(−t/2) over 0 ≤ t < π, repeated" });
  // Lathi's example: a₀ = 0.504.
  await expect(readout(page, "a₀").locator("dd").first()).toHaveText(/^0\.504/);
  await expect(page.getByLabel("Symmetry")).toHaveCount(0);
  await page.getByLabel("Waveform", { exact: true }).selectOption({ label: "Square wave" });
  await expect(page.getByLabel("Symmetry")).toContainText("Half-wave");
  await page.getByLabel("Pass through").selectOption({ label: "Low-pass RC filter" });
  await expect(page.locator(".ss-legend").first()).toContainText("output y(t) after low-pass");
  await expect(readout(page, "|H| at the fundamental").locator("dd").first()).toHaveText("0.9876"); // T is still π: f₁ = 1/π, so 1/√(1 + (1/2π)²)
  expect(errors).toEqual([]);
});

test("Module 4: hold reconstruction, filters and the DTFS", async ({ page }) => {
  const errors = await open(page, "sampling");
  await page.getByLabel("Course example").selectOption({ label: "sinc²(5t) at 20 Hz, zero-order hold" });
  await expect(page.locator(".ss-legend").nth(1)).toContainText("ZOH gain");

  await page.getByRole("tab", { name: "Filters" }).click();
  await expect(readout(page, "Causal").locator("dd").first()).toHaveText("no");
  await page.getByRole("button", { name: "Make causal: t_d = L/2" }).click();
  await expect(readout(page, "Causal").locator("dd").first()).toHaveText("yes");

  await page.getByRole("tab", { name: "Discrete-time" }).click();
  await page.getByLabel("Course example").selectOption({ label: "cos(πn/4), period 8" });
  const r = readout(page, "Strongest harmonic r");
  await expect(r.locator("dd").first()).toHaveText("1");
  await expect(r.locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await expect(readout(page, "periodic?").locator("dd").first()).toHaveText("yes, N₀ = 8");
  expect(errors).toEqual([]);
});

test("frequency axes switch to ω and the plot reads values on hover", async ({ page }) => {
  const errors = await open(page, "transform");
  await page.getByRole("radio", { name: "ω rad/s" }).click();
  await expect(page.locator(".ss-axis-label", { hasText: "ω (rad/s)" }).first()).toBeVisible();
  const plot = page.locator(".ss-plot svg").nth(1);
  const box = await plot.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page.locator(".ss-hover")).toContainText("|X(ω)|");
  await page.getByRole("radio", { name: "f Hz" }).click();
  expect(errors).toEqual([]);
});

test("every view has a ? that explains its parameters; Esc closes it and focus returns", async ({ page }) => {
  const errors = await open(page);
  const views: [string, string, string][] = [
    ["convolution", "Continuous convolution", "Flip h, slide it by t"],
    ["series", "Fourier series", "Gibbs"],
    ["transform", "Fourier transform", "Only the phase tilts"],
    ["laplace", "Poles and zeros", "Faster ringing"],
    ["sampling", "Sampling", "The copies crowd together"],
    ["filters", "Ideal vs practical filters", "causal"],
    ["discrete", "Discrete-time spectra", "N₀ coefficients"],
    ["lti", "LTI system", "The output is the convolution"],
  ];
  for (const size of [{ width: 1536, height: 864 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    for (const [id, heading, sentence] of views) {
      await page.goto(`${BASE}/?view=studio&tab=signals&sv=${id}`);
      await expect(page.getByTestId("signals-studio")).toBeVisible({ timeout: 60_000 });
      const help = page.getByTestId("help-params");
      await expect(help).toBeVisible();
      const box = await help.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(31);
      await help.click();
      const dialog = page.getByRole("dialog", { name: heading });
      await expect(dialog.getByRole("heading", { name: heading })).toBeVisible();
      await expect(dialog).toContainText(sentence);
      if (size.width > 1200) {
        expect(await dialog.locator(".hd-body").evaluate((el) => el.scrollHeight <= el.clientHeight + 1), `${id} fits without scrolling`).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("help-dialog")).toHaveCount(0);
      await expect(help).toBeFocused();
    }
  }
  // the Results card explains Verified / Unchecked
  await page.getByTestId("help-results").click();
  await expect(page.getByRole("dialog")).toContainText("an independent solver recomputed the number");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("the Z-transform reads a typed H(z): poles, ROC and h[n] verified", async ({ page }) => {
  const errors = await open(page, "discrete");
  await page.getByRole("radio", { name: "Z-transform" }).click();
  await expect(page.getByRole("img", { name: /z-plane\. poles at 0\.5/ })).toBeVisible();
  const box = page.getByRole("textbox", { name: "H(z)" });
  await box.fill("(z+1)/(z^2-0.5z+0.06)");
  await box.press("Enter");
  await expect(readout(page, "Poles").locator("dd").first()).toHaveText("0.2, 0.3");
  await expect(readout(page, "ROC (causal)").locator("dd").first()).toHaveText("|z| > 0.3");
  await expect(readout(page, /^h\[3\]/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  // A non-causal H(z) is explained, not applied.
  await box.fill("z^2/(z-1)");
  await expect(page.locator(".ss-field-error")).toContainText("2 zeros but 1 poles");
  await box.press("Escape");
  // Keyboard: the n cursor moves with the arrow keys and the reading follows.
  await page.getByRole("slider", { name: "Sample n" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".ss-cursor-reading")).toContainText("At n = 4");
  expect(errors).toEqual([]);
});

test("a difference equation gives H(z), and an unstable one is flagged", async ({ page }) => {
  const errors = await open(page, "discrete");
  await page.getByRole("radio", { name: "Z-transform" }).click();
  await page.getByRole("radio", { name: "Difference equation" }).click();
  const box = page.getByRole("textbox", { name: "Difference equation" });
  await box.fill("y[n] = 1.1y[n-1] + x[n]");
  await box.press("Enter");
  await expect(readout(page, "Stable").locator("dd").first()).toContainText("no");
  await expect(readout(page, "Stable").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("the DFT pads with zeros and its bins sit on the DTFT", async ({ page }) => {
  const errors = await open(page, "discrete");
  await page.getByRole("radio", { name: "DFT / FFT" }).click();
  await expect(readout(page, "DFT length N").locator("dd").first()).toHaveText("32");
  await page.getByRole("button", { name: "N = L (no padding)" }).click();
  await expect(readout(page, "DFT length N").locator("dd").first()).toHaveText("8");
  await expect(readout(page, "Strongest non-DC bin").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  // The mode radios move with the arrow keys.
  await page.getByRole("radio", { name: "DFT / FFT" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Z-transform" })).toHaveAttribute("aria-checked", "true");
  expect(errors).toEqual([]);
});

test("the LTI view links convolution, Fourier and Laplace", async ({ page }) => {
  const errors = await open(page, "lti");
  await expect(page.getByRole("tab", { name: "LTI system" })).toHaveAttribute("aria-selected", "true");
  await expect(readout(page, /^y\(1\)/).locator("dd").first()).toHaveText("0.6321");
  await expect(readout(page, /^y\(1\)/).locator(".ss-chip")).toHaveText("Verified", { timeout: 20_000 });
  await expect(readout(page, "|H(jω)|").locator("dd").first()).toHaveText("0.7071");
  const hs = page.getByRole("textbox", { name: "H(s)" });
  await hs.fill("4/(s^2+2s+4)");
  await hs.press("Enter");
  await expect(page.locator(".ss-formula")).toContainText("poles");
  await page.getByRole("radio", { name: "Difference eq." }).click();
  await expect(readout(page, /^y\[3\]/).locator("dd").first()).toHaveText("1.875");
  await page.getByRole("slider", { name: "Sample n" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".ss-cursor-reading")).toContainText("At n = 4");
  expect(errors).toEqual([]);
});

test("a typed input goes through a Butterworth filter; the readouts are checked and the cursor works from the keyboard", async ({ page }) => {
  const errors = await open(page, "filters");
  await page.getByLabel("Design").selectOption("butterworth");
  const hc = readout(page, "|H| at the cutoff W");
  await expect(hc.locator("dd").first()).toHaveText(/−?-3\.01/);
  await expect(hc.locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await expect(readout(page, "Output peak").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await page.getByRole("slider", { name: "Order N", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("slider", { name: "Order N", exact: true })).toHaveValue("5");
  await expect(readout(page, "Group delay at DC").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  const cursor = page.getByRole("slider", { name: /Cursor on x\(t\) and y\(t\)/ });
  const before = await cursor.getAttribute("aria-valuenow");
  await cursor.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(cursor).not.toHaveAttribute("aria-valuenow", before ?? "");
  await expect(cursor).toHaveAttribute("aria-valuetext", /y\(t\) = /);
  await page.getByLabel("Design").selectOption("rc");
  await page.getByRole("radio", { name: "R and C" }).click();
  await expect(readout(page, "Cutoff f_c").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("discrete convolution of formulas in n steps through the sum", async ({ page }) => {
  const errors = await open(page, "convolution");
  await page.getByRole("radio", { name: "Discrete" }).click();
  await page.getByLabel("Course example").selectOption({ label: "Two 4-sample pulses: a triangle" });
  const seq = readout(page, /^y\[0…/);
  await expect(seq.locator("dd").first()).toHaveText("1, 2, 3, 4, 3, 2, 1");
  await expect(seq.locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await expect(readout(page, /^y\[3\]/).locator("dd").first()).toHaveText("4");
  await page.getByRole("button", { name: "Step forward one n" }).click();
  await expect(readout(page, /^y\[4\]/).locator("dd").first()).toHaveText("3");
  await expect(page.locator(".ss-running")).toContainText("k = 1: 1 → k = 2: 2 → k = 3: 3");
  await page.getByRole("button", { name: "Play" }).click();
  await expect(readout(page, /^y\[5\]/)).toBeVisible({ timeout: 5_000 });
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByLabel("x[n]", { exact: true }).fill("0.5^n*u(n)");
  await page.getByLabel("x[n]", { exact: true }).press("Enter");
  await expect(readout(page, /^y\[0…/).locator("dd").first()).toContainText("1, 1.5, 1.75");
  await expect(readout(page, /^y\[0…/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

// #94: typed H(s), typed inputs and the keyboard on the s-plane; sampling a typed x(t) and a sum of tones.
test("typed H(s) sets the roots, and moving a root by keyboard shows the new H(s)", async ({ page, request }) => {
  const errors = await open(page, "laplace");
  const box = page.getByLabel("Type H(s)");
  await box.fill("5/((s+1)(s+3))");
  await box.press("Enter");
  await expect(readout(page, /Partial fractions/).locator("dd").first()).toContainText("2.5/(s + 1) − 2.5/(s + 3)");
  await expect(readout(page, /Partial fractions/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await expect(readout(page, "H(0)").locator("dd").first()).toHaveText("1.667");
  // The server holds the same system.
  await expect
    .poll(async () => (await (await request.get(`${BASE}/api/signals/state`)).json()).views.laplace.H, { timeout: 10_000 })
    .toBe("5/((s+1)(s+3))");

  // Keyboard: focus the pole at −1 and move it left; the typed H(s) clears and the box shows the moved system.
  const pole = page.getByRole("button", { name: /^pole at -1\b/ });
  await pole.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(box).not.toHaveValue("5/((s+1)(s+3))");
  await expect(box).toHaveValue(/s\^2/);
  await expect(page.getByRole("button", { name: /^pole at -1\.5\b/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^pole at -1\./ })).toBeFocused();

  // A formula that isn't a ratio of polynomials is refused with a reason.
  await box.fill("sin(s)/(s+1)");
  await box.press("Enter");
  await expect(page.getByRole("alert")).toContainText("ratio of polynomials");
  expect(errors).toEqual([]);
});

test("a typed input gets X(s) and an exact, verified response", async ({ page }) => {
  const errors = await open(page, "laplace");
  await page.getByRole("radio", { name: "Typed x(t)" }).click();
  await expect(readout(page, "X(s)").locator("dd").first()).toHaveText("1/(s + 1)");
  await expect(readout(page, /^y\(/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await expect(readout(page, /^X\(1\)/).locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  const x = page.getByLabel("Input x(t)", { exact: true });
  await x.fill("rect(t-1)");
  await x.press("Enter");
  await expect(readout(page, "X(s)").locator("dd").first()).toHaveText("not in the library");
  await expect(readout(page, /^y\(/).locator(".ss-chip")).toHaveText("Verified", { timeout: 20_000 });
  expect(errors).toEqual([]);
});

test("sampling a typed signal warns when it isn't band-limited; tones fold one by one", async ({ page }) => {
  const errors = await open(page, "sampling");
  await page.getByRole("radio", { name: "Typed x(t)" }).click();
  await expect(page.locator(".ss-warn")).toContainText("Not band-limited");
  await expect(readout(page, "Band-limited").locator("dd").first()).toHaveText("no");
  await page.getByRole("button", { name: "sinc(4t)" }).click();
  await expect(page.locator(".ss-warn")).toHaveCount(0);
  await expect(readout(page, "Band edge B").locator("dd").first()).toContainText("2");
  await expect(readout(page, "Nyquist rate").locator("dd").first()).toContainText("4");
  await expect(readout(page, "Meets Nyquist").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });

  await page.getByRole("radio", { name: "Tones" }).click();
  await expect(readout(page, "Each tone appears at").locator("dd").first()).toContainText("3 → 1");
  await expect(readout(page, "Each tone appears at").locator(".ss-chip")).toHaveText("Verified", { timeout: 15_000 });
  await page.getByRole("button", { name: "+ Tone" }).click();
  await expect(page.getByLabel("f3 value")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a slow view opens from its address while the mascot is moving", async ({ page }) => {
  for (const id of ["filters", "convolution"]) {
    await page.goto(`${BASE}/?view=studio&tab=signals&sv=${id}`);
    await expect(page.locator(".ss-readout").first()).toBeVisible({ timeout: 20_000 });
  }
});
