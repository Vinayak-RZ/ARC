import { test, expect, Page, APIRequestContext } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function open(page: Page, request: APIRequestContext, golden: string, size = { width: 1536, height: 864 }) {
  await page.setViewportSize(size);
  const r = await request.post(`${BASE}/api/digital-studio/sessions`, { data: { title: golden, golden } });
  const body = await r.json();
  expect(body.session_id).toBeTruthy();
  await page.goto(`${BASE}/?view=studio&tab=digital&session=${body.session_id}`);
  await expect(page.getByLabel("Preset")).toBeVisible({ timeout: 60_000 });
  return body.session_id as string;
}

async function setParam(page: Page, label: string, value: string) {
  const f = page.getByLabel(`${label} value`);
  await f.fill(value);
  await f.blur();
}

test("section switch to Sequential timing happens in place, with only seq examples", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await open(page, request, "sequence_detector_101");
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /Sequential/ }).click();
  await expect(page.getByTestId("seq-canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".studio-booting")).toHaveCount(0);
  await expect(page.getByTestId("logic-status")).toHaveText("Verified", { timeout: 30_000 });
  const ids = await page.getByLabel("Preset").locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(ids).toEqual(expect.arrayContaining(["setup_hold_window", "register_path_fmax", "setup_violation_fast_clock", "hold_violation_skew", "ripple_vs_sync_3bit", "ripple_vs_sync_4bit"]));
  expect(ids).not.toContain("sequence_detector_101");
  await expect(page.getByRole("button", { name: "Moore" })).toHaveCount(0);
  await page.getByRole("button", { name: "State machine" }).click();
  await expect(page.locator(".ds-state-node").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("path golden shows slacks and f_max", async ({ page, request }) => {
  await open(page, request, "register_path_fmax");
  await expect(page.getByTestId("setup-slack")).toContainText("+", { timeout: 30_000 });
  await expect(page.getByTestId("hold-slack")).toContainText("+");
  await expect(page.getByTestId("fmax")).toContainText("MHz");
  await expect(page.getByTestId("logic-status")).toHaveText("Verified");
  await expect(page.getByTestId("path-schematic")).toBeVisible();
  await expect(page.getByTestId("path-waveform")).toBeVisible();
});

test("dragging D into the window makes Q2 show X; Reset D clears it", async ({ page, request }) => {
  await open(page, request, "register_path_fmax");
  await expect(page.getByTestId("drag-d")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("x-Q2")).toHaveCount(0);
  await page.getByTestId("path-waveform").scrollIntoViewIfNeeded();
  const h = await page.getByTestId("drag-d").boundingBox();
  const edge = await page.getByTestId("capture-edge").boundingBox();
  const cx = h!.x + h!.width / 2;
  const cy = h!.y + h!.height / 2;
  const tx = edge!.x;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) {
    await page.mouse.move(cx + ((tx - cx) * i) / 10, cy);
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
  await expect(page.getByTestId("x-Q2").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("violation-label").first()).toBeVisible();
  await page.getByRole("button", { name: "Reset D" }).click();
  await expect(page.getByTestId("x-Q2")).toHaveCount(0, { timeout: 15_000 });
});

test("the CLK2 edge on the graph moves with the arrow keys", async ({ page, request }) => {
  await open(page, request, "register_path_fmax");
  await expect(page.getByTestId("setup-slack")).toContainText("+4.2 ns", { timeout: 30_000 });
  await page.getByTestId("drag-clk2").press("ArrowRight");
  await expect(page.getByTestId("setup-slack")).toContainText("+4.3 ns", { timeout: 15_000 });
});

test("hold golden: hold fails and stays failing with a slower clock", async ({ page, request }) => {
  await open(page, request, "hold_violation_skew");
  await expect(page.getByTestId("hold-slack")).toContainText("\u2212", { timeout: 30_000 });
  await expect(page.getByTestId("hold-slack")).toContainText("slower clock");
  await setParam(page, "Period", "40");
  await expect(page.getByTestId("fmax")).toBeVisible();
  await expect(page.getByTestId("setup-slack")).toContainText("+", { timeout: 15_000 });
  await expect(page.getByTestId("hold-slack")).toContainText("\u2212");
});

test("counter golden: ripple glitches on DEC, synchronous does not", async ({ page, request }) => {
  await open(page, request, "ripple_vs_sync_3bit");
  await expect(page.getByTestId("counter-ripple")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("dec-glitch-ripple").first()).toBeVisible();
  await expect(page.getByTestId("dec-glitch-sync")).toHaveCount(0);
  await expect(page.getByTestId("bus-COUNT-warn").first()).toBeAttached();
  await expect(page.getByTestId("logic-status")).toHaveText("Verified");
  // slow motion lights the FFs of the ripple cascade one after another
  // Each flip-flop is lit for about half a second, so look at every frame from before the press.
  const lit = page.waitForFunction(() => document.querySelector('[data-testid^="ff-ripple-"][data-active="1"]'), null, { timeout: 10_000 });
  await page.getByRole("button", { name: "Step one clock edge" }).click();
  await expect(page.getByTestId("wave-cursor").first()).toBeVisible();
  await lit;
});

test("State machine timing: raising f_clk turns a slack negative and the equation red", async ({ page, request }) => {
  await open(page, request, "sequence_detector_101");
  await expect(page.locator(".ds-state-node").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("fsm-slack")).toBeVisible();
  await expect(page.getByTestId("slack-D1")).toHaveAttribute("data-bad", "0", { timeout: 30_000 });
  await expect(page.getByTestId("fsm-worst")).toContainText("Verified");
  await page.getByLabel("Clock frequency value").fill("250");
  await expect(page.getByTestId("slack-D1")).toHaveAttribute("data-bad", "1", { timeout: 15_000 });
  await expect(page.getByTestId("eq-D1")).toHaveAttribute("data-failing", "1");
});

test("undo after a slider change restores the value", async ({ page, request }) => {
  await open(page, request, "register_path_fmax");
  const period = page.getByLabel("Period value");
  await expect(period).toBeVisible({ timeout: 30_000 });
  const before = await period.inputValue();
  const slider = page.getByRole("slider", { name: "Period" }).first();
  await slider.focus();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowRight");
  await expect(period).not.toHaveValue(before);
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(period).toHaveValue(before, { timeout: 15_000 });
  await page.keyboard.press("Control+Shift+Z");
  await expect(period).not.toHaveValue(before, { timeout: 15_000 });
});

test("parameter-group help opens a dialog; Esc closes it and focus returns", async ({ page, request }) => {
  await open(page, request, "register_path_fmax");
  const help = page.getByRole("button", { name: "What do these mean?" }).first();
  await expect(help).toBeVisible({ timeout: 30_000 });
  await help.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Flip-flop timing" })).toBeVisible();
  await expect(dialog).toContainText("Setup time");
  await expect(dialog).toContainText("Raise it");
  await expect(dialog).toContainText("Lower it");
  await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
  // Tab stays inside the dialog
  await page.keyboard.press("Tab");
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(help).toBeFocused();
  // the Clock group explains skew and the hold rule
  await page.getByRole("button", { name: "What do these mean?" }).nth(2).click();
  await expect(page.getByRole("dialog")).toContainText("hold fails when skew");
  const fits = await page.locator(".hd-body").evaluate((el) => el.scrollHeight <= el.clientHeight + 1);
  expect(fits).toBe(true);
  await page.mouse.click(5, 5);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("timing formulas are typeset on one line each", async ({ page, request }) => {
  await open(page, request, "register_path_fmax");
  const lines = page.getByTestId("setup-working").locator(".ds-formula-line");
  await expect(lines).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByTestId("setup-working").locator(".katex-html").first()).toBeVisible();
  const boxes = await lines.evaluateAll((els) => els.map((e) => (e as HTMLElement).getBoundingClientRect().height));
  expect(Math.max(...boxes)).toBeLessThan(40);
});
