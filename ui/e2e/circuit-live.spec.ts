import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=circuits`;
const SLOW = { timeout: 45_000 }; // the simulator may share the computer
const says = (page: Page) => page.getByTestId("live-says");
const dots = (page: Page) => page.locator(".react-flow__edge .lw-dots");
const offset = (page: Page) => dots(page).first().getAttribute("stroke-dashoffset");

async function open(page: Page, preset = "") {
  await page.goto(OPEN);
  await page.locator(".react-flow__node").first().waitFor();
  if (preset) await page.locator("#cs-preset").selectOption(preset);
  await expect(page.getByTestId("live-volts")).toBeVisible(SLOW);
}

/** Turn the slider of the chosen part with the keyboard until it reads `value`. */
async function turn(page: Page, slider: string, value: string, key: "ArrowLeft" | "ArrowRight") {
  const knob = page.getByRole("slider", { name: slider });
  await knob.focus();
  for (let k = 0; k < 200 && (await knob.getAttribute("aria-valuetext")) !== value; k += 1) await knob.press(key);
  await expect(knob).toHaveAttribute("aria-valuetext", value);
}
const choose = (page: Page, part: string) => page.locator(".react-flow__node", { has: page.locator(".part-ref", { hasText: new RegExp(`^${part}$`) }) }).click();

test("the circuit runs by itself: dots move, and a touched wire tells its voltage", async ({ page }) => {
  await open(page, "lamps");
  await expect(says(page)).toContainText("The current is steady", SLOW);
  const first = await offset(page);
  await expect.poll(() => offset(page)).not.toBe(first);
  await page.getByRole("button", { name: "Pause" }).click();
  const held = await offset(page);
  await page.waitForTimeout(400);
  expect(await offset(page)).toBe(held);

  await page.getByRole("group", { name: "Wire from S1 to Lamp2" }).or(page.locator('.react-flow__edge[aria-label="Wire from S1 to Lamp2"]')).first().focus();
  await expect(page.getByTestId("wire-volts")).toHaveText("10 V");
  await expect(page.getByTestId("live-volts")).toHaveText("10 V");

  // Opening the switch stops the second lamp, and its wire drops to zero.
  await choose(page, "S1");
  await page.getByRole("button", { name: "Open the switch" }).click();
  await expect(says(page)).toContainText("The current is steady", SLOW);
  await page.locator('.react-flow__edge[aria-label="Wire from S1 to Lamp2"]').focus();
  await expect(page.getByTestId("wire-volts")).toHaveText(/^0 V$|nV$|µV$/, SLOW);
  await expect(page.locator('.react-flow__edge[aria-label="Wire from S1 to Lamp2"] .lw-dots')).toHaveCount(0);
});

test("the peak is checked by the formula, and dragging through time reads the wave", async ({ page }) => {
  await open(page, "rlc");
  await expect(page.getByTestId("live-check")).toContainText("the formula gives 11.63 V too");
  const time = page.getByRole("slider", { name: "Time in the run" });
  await time.focus();
  await page.keyboard.press("Home");
  await expect(page.getByTestId("live-volts")).toHaveText("0 V");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByTestId("live-volts")).toHaveText(/^(9\.9\d|10(\.\d)?) V$/);
});

test("nothing moves when there is no answer, and the page says why", async ({ page }) => {
  await open(page, "divider");
  await expect(dots(page).first()).toBeVisible();
  await page.locator('.react-flow__edge[aria-label="Wire from V1 to R1"]').focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Delete");
  await expect(says(page)).toContainText(/V1 has a loose end|R1 has a loose end/, SLOW);
  await expect(dots(page)).toHaveCount(0);
  await expect(page.getByTestId("live-volts")).toHaveCount(0);

  // The wire goes back without a mouse, from the inspector.
  await choose(page, "R1");
  await page.getByLabel("From", { exact: true }).selectOption({ label: "R1, end 1" });
  await page.getByLabel("To", { exact: true }).selectOption({ label: "V1, + end" });
  await page.getByRole("button", { name: "Add the wire" }).click();
  await expect(says(page)).toContainText("The current is steady", SLOW);

  await page.route("**/api/circuit-sandbox/simulate", (route) => route.fulfill({ status: 503, json: { ok: false, skipped: true, error: "ngspice not on PATH" } }));
  await turn(page, "R1, resistance", "1.1 kΩ", "ArrowRight");
  await expect(says(page)).toContainText("did not find ngspice", SLOW);
  await expect(dots(page)).toHaveCount(0);
});

test("pressing Run just before the automatic run still shows its error", async ({ page }) => {
  await page.route("**/api/circuit-sandbox/simulate", async (route) => {
    await new Promise((r) => setTimeout(r, 900)); // longer than the automatic run waits
    await route.fulfill({ status: 400, json: { ok: false, error: "This one was asked for." } });
  });
  await page.goto(OPEN);
  await page.locator(".react-flow__node").first().waitFor();
  await page.getByTestId("run-simulation").click();
  await expect(page.getByTestId("circuit-sim-error")).toHaveText("This one was asked for.");
  await page.waitForTimeout(1200);
  await expect(page.getByTestId("circuit-sim-error")).toBeVisible();
});

test("a wire can be drawn with the mouse", async ({ page }) => {
  await open(page, "divider");
  const wires = page.locator(".react-flow__edge");
  const before = await wires.count();
  await page.getByRole("button", { name: "Wire", exact: true }).click();
  const end = async (part: string, side: string) => {
    const box = (await page.locator(".react-flow__node", { has: page.locator(".part-ref", { hasText: part }) }).locator(`.cs-port-mark.${side}`).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const [from, to] = [await end("R1", "is-left"), await end("R2", "is-bottom")];
  await page.mouse.move(from[0] - 8, from[1] + 6); // near the end is enough
  await page.mouse.down();
  await page.mouse.move(to[0], to[1], { steps: 8 });
  await page.mouse.up();
  await expect(wires).toHaveCount(before + 1);
});

test("games are won by changing parts, and the reader's own circuit comes back", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, "lamps");
  const goal = page.getByTestId("game-goal");

  await page.getByTestId("run-simulation").click(); // a run still on its way must not leave the toolbar locked
  await page.getByRole("button", { name: "Light the lamp" }).click();
  await expect(goal).toContainText("Too little", SLOW);
  await expect(page.getByRole("button", { name: "Add component" })).toBeEnabled(SLOW);
  await expect(goal).not.toContainText("Done");
  await turn(page, "R1, resistance", "10 Ω", "ArrowLeft");
  await expect(goal).toContainText("The lamp broke", SLOW);
  await expect(dots(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Fit a new lamp" }).click();
  await expect(goal).toContainText("Too little", SLOW);
  await turn(page, "R1, resistance", "36 Ω", "ArrowLeft");
  await expect(goal).toContainText("Done", SLOW);

  await page.getByRole("button", { name: "Next: Exactly half" }).click();
  await expect(goal).toContainText("Too low", SLOW);
  await turn(page, "R2, resistance", "2 kΩ", "ArrowRight");
  await expect(goal).toContainText("Done", SLOW);

  await page.getByRole("button", { name: "Next: Ring an A" }).click();
  await expect(goal).toContainText("hardly rings", SLOW);
  await turn(page, "R1, resistance", "100 Ω", "ArrowLeft");
  await choose(page, "C1");
  await turn(page, "C1, capacitance", "1.3 µF", "ArrowLeft");
  await expect(goal).toContainText("Done", SLOW);
  await expect(page.getByRole("button", { name: /^Listen/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "★ Ring an A" })).toBeVisible();

  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("arc-circuit-sandbox-v1")!).nodes.map((n: { id: string }) => n.id));
  expect(await saved()).toContain("lamp2"); // the game was never saved over it
  await page.getByRole("button", { name: "Leave the game" }).click();
  await expect(page.locator(".part-ref", { hasText: "Lamp2" })).toBeVisible();
  await expect(goal).toHaveCount(0);
});

test("the drawing stays still while its readings change", async ({ page }) => {
  for (const width of [1440, 1130]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, "rlc");
    for (const results of ["closed", "open"]) {
      if (results === "open") await page.getByRole("button", { name: "Toggle results dock" }).click();
      await page.getByRole("button", { name: "Switch on again" }).click();
      await page.waitForTimeout(300);
      const heights = await page.evaluate(async () => {
        const seen = new Set<number>();
        for (const until = performance.now() + 2500; performance.now() < until; ) {
          seen.add(document.querySelector(".cs-canvas")!.clientHeight);
          await new Promise(requestAnimationFrame);
        }
        return [...seen];
      });
      expect(heights, `${width}, results ${results}`).toHaveLength(1);
    }
  }
});

test("on a phone, Run brings the results into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "rlc");
  await page.getByTestId("run-simulation").click();
  await expect(page.getByRole("tab", { name: "Waveforms" })).toBeInViewport();
});

test("one drag of a slider is one step back", async ({ page }) => {
  await open(page, "rlc");
  await turn(page, "R1, resistance", "20 Ω", "ArrowRight");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("slider", { name: "R1, resistance" })).toHaveAttribute("aria-valuetext", "10 Ω");
});

test("with reduced motion it opens still, on a moment that shows the circuit at work", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "rlc");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  const still = await offset(page);
  expect(still).not.toBeNull();
  await page.waitForTimeout(500);
  expect(await offset(page)).toBe(still);
});

for (const [name, width, height] of [["laptop", 1366, 768], ["phone", 390, 844]] as const) {
  test(`fits a ${name} and passes the accessibility scan, light and dark`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const scan = await new AxeBuilder({ page }).include(".lab-surface").withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(scan.violations.map((v) => `${theme} ${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    }
  });
}
