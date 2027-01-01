// The Machines studio beyond the induction motor: one test for each machine, from the first look to the phone.
// Their state lives on the page only, so no test needs a session of its own.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const big = (page: Page) => page.getByTestId("mx-speed");
const side = (page: Page) => page.locator(".mx-part.is-first");
const meter = (page: Page, name: string) => page.locator(".mx-meters > div", { hasText: name });
const choose = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

async function open(page: Page, name: string) {
  await page.goto(`${BASE}/?view=studio&tab=machine`);
  await choose(page, name);
  await expect(page.getByRole("button", { name, exact: true })).toBeFocused(); // the keyboard stays where it was
  await expect(side(page)).toContainText("Verified", { timeout: 30_000 });
}
async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
}
const middle = async (page: Page, name: string | RegExp) => {
  const knob = page.getByRole("slider", { name });
  await knob.scrollIntoViewIfNeeded();
  const b = (await knob.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Nothing scrolls sideways and the accessibility scan is clean, at both sizes, with everything opened. */
async function fits(page: Page) {
  for (const d of await page.locator(".mx details summary").all()) await d.click();
  for (const [width, height] of [[390, 844], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    const over = await page.evaluate(() => { const m = document.querySelector(".mx")!; return [document.documentElement.scrollWidth - window.innerWidth, m.scrollWidth - m.clientWidth]; });
    expect(Math.max(...over)).toBeLessThanOrEqual(0);
    await expect(page.locator(".mx")).not.toContainText(/NaN|undefined|Infinity/);
    const scan = await new AxeBuilder({ page }).include(".mx").analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 300)}`)).toEqual([]);
  }
}
/** How many things on the page change in a second. */
const changes = (page: Page) => page.evaluate(() => new Promise<number>((done) => {
  let n = 0;
  const watch = new MutationObserver((all) => { n += all.length; });
  watch.observe(document.querySelector(".mx")!, { subtree: true, childList: true, attributes: true, characterData: true });
  setTimeout(() => { watch.disconnect(); done(n); }, 1000);
}));
/** A swipe over the drawing scrolls the page on a phone. */
async function swipes(page: Page, selector: string) {
  const cdp = await page.context().newCDPSession(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.evaluate(() => { document.querySelector(".mx")!.scrollTop = 0; });
  const b = (await page.locator(selector).first().boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i += 1) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 20 * i }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => page.evaluate(() => document.querySelector(".mx")!.scrollTop)).toBeGreaterThan(80);
}

test("DC motor: load it, move its line, tame the start and turn one wire by hand", async ({ page }) => {
  await open(page, "DC motor");
  await expect(big(page)).toHaveText("1585");
  await page.getByRole("button", { name: "Hang the piano, 200 newton metres" }).click();
  await expect(big(page)).toHaveText("1088", { timeout: 15_000 });
  await expect(meter(page, "Current")).toContainText("166.7 A");
  for (const name of ["Current", "Pull", "Push back", "Efficiency"]) await expect(meter(page, name)).toContainText("Verified");

  // At the first moment nothing but the winding holds the current back.
  await page.getByRole("button", { name: "Long resistor" }).click();
  await expect(side(page)).toContainText("Stuck. All 220 V drive 88 A through it, and it pulls only 105.6 N·m.");
  await expect(meter(page, "Current")).toContainText("88.0 A");
  await expect(meter(page, "Pull")).toContainText("the power says nothing about the pull");
  await expect(meter(page, "Pull")).toContainText("Unchecked");
  await page.getByRole("button", { name: "Hang the crate, 50 newton metres" }).click();
  await expect(side(page)).toContainText("Lifting. That takes 41.7 A", { timeout: 20_000 });
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(big(page)).toHaveText("1585", { timeout: 15_000 });

  // Both knobs of the line, with the mouse and the keyboard.
  await drag(page, await middle(page, "Left end of the line: supply voltage"), 0, 60);
  await expect(page.locator(".mx-say.is-curve").first()).toContainText("Less voltage moves the whole line down.");
  expect(Number(await page.getByLabel("Supply voltage, V", { exact: true }).first().inputValue())).toBeLessThan(180);
  const point = page.getByRole("slider", { name: "Point on the line: load" });
  await drag(page, await middle(page, "Point on the line: load"), 90, 0);
  expect(Number(await point.getAttribute("aria-valuenow"))).toBeGreaterThan(80);
  await point.press("Home");
  await expect(side(page)).toContainText("Nothing on the rope.", { timeout: 15_000 });
  await point.press("PageUp");
  await expect(page.getByLabel("Load on the rope, N·m", { exact: true })).toHaveValue("20");

  await page.getByRole("button", { name: "Stop the picture" }).click();
  const hand = page.getByRole("slider", { name: "Turn the armature by hand" });
  await hand.fill("150");
  await expect(page.getByText("Now it comes towards you, under N.")).toBeVisible();
  await hand.fill("330");
  await expect(page.getByText("Now it comes away from you, under S.")).toBeVisible();
  await hand.fill("90");
  await expect(page.getByText("Now it is between the magnets.")).toBeVisible();

  // Switched off and still, nothing on the page is redrawn, and the circuit loses no volts.
  await side(page).getByRole("button", { name: "Stop" }).click();
  await expect(big(page)).toHaveText("0");
  await expect(page.locator(".mx-circuit")).toContainText("0 V lost here");
  await expect(page.getByText("No current flows now. Press Start.")).toBeVisible();
  await page.waitForTimeout(6500); // the recorder shows the last 6 seconds
  expect(await changes(page)).toBe(0);
  // Reset starts it again, so the most it took is that of this start.
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Long resistor" }).click();
  await expect(page.getByText("The most since the last start was 88 A.")).toBeVisible();
  await side(page).getByRole("button", { name: "Stop" }).click();
  await expect(big(page)).toHaveText("0");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("The most since the last start was 4")).toBeVisible(); // 440 A, or just under it after the first picture

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "DC motor");
  await page.getByRole("button", { name: "Hang the anvil, 110 newton metres" }).click();
  await expect(big(page)).toHaveText("1386", { timeout: 1000 }); // at once
  await expect(side(page)).toContainText("Motion is off.");
  await fits(page);
  await swipes(page, '[data-id="safe"]');
});

test("synchronous generator: switch loads, hold the voltage, drag the current and let it all go", async ({ page }) => {
  await open(page, "Synchronous generator");
  await expect(big(page)).toHaveText("230");
  for (const name of ["Current", "Power", "Angle", "Regulation"]) await expect(meter(page, name)).toContainText("Verified");
  await expect(meter(page, "Regulation")).toContainText("25.4 %");

  // A fan pulls the voltage down, the capacitor pushes it up, and the magnet brings it back.
  await page.getByRole("button", { name: "Second fan, on" }).click();
  await expect(side(page)).toContainText("Switching the second fan off pushed the voltage up by 25 V.");
  await expect(big(page)).toHaveText("255");
  await page.getByRole("button", { name: "Second fan, off" }).press("Enter");
  await expect(big(page)).toHaveText("230");
  await page.getByRole("button", { name: "Capacitor, off" }).click();
  await expect(big(page)).toHaveText("274");
  await expect(side(page)).toContainText("At 274 V the lamps would soon burn out.");
  const magnet = page.getByLabel("Voltage the magnet makes, V", { exact: true });
  await magnet.fill("242.6");
  await magnet.press("Enter");
  await expect(big(page)).toHaveText("230");
  await expect(side(page)).toContainText("Verified");
  await page.getByRole("button", { name: "Reset" }).click();

  // The knob follows the pointer: up is ahead of the voltage, and then more comes out.
  const knob = page.getByRole("slider", { name: /^Tip of the current arrow/ });
  await drag(page, await middle(page, /^Tip of the current arrow/), 0, -90);
  await expect(knob).toHaveAttribute("aria-valuetext", /leading$/);
  await expect(page.locator(".mx-say.is-curve")).toContainText("The early current helps the magnet.");
  expect(Number(await big(page).textContent())).toBeGreaterThan(270);
  await knob.press("Home");
  await expect(knob).toHaveAttribute("aria-valuetext", "no current");
  await expect(page.getByRole("button", { name: "First lamp, off" })).toBeVisible(); // nothing flows, so nothing is on
  await expect(side(page)).toContainText("Nothing is switched on");
  await knob.press("ArrowRight");
  await expect(knob).toHaveAttribute("aria-valuetext", /power factor 1$/);

  // A small load set by hand leaves only what fits, and switching that off never makes the load give power back.
  await page.getByRole("button", { name: "Reset" }).click();
  const current = page.getByLabel("Current of the load at 230 volts, A", { exact: true });
  await current.fill("2");
  await current.press("Enter");
  await expect(page.getByRole("button", { name: "First fan, off" })).toBeVisible();
  await page.getByRole("button", { name: "First lamp, on" }).click();
  await expect(side(page)).toContainText("Verified");
  await expect(meter(page, "Power")).not.toContainText("−");

  // The far end of a slider stays where a typed value put it while the thumb is pulled.
  await current.fill("100");
  await current.press("Enter");
  const slider = page.getByRole("slider", { name: "Current of the load, slider" });
  await slider.scrollIntoViewIfNeeded();
  const s = (await slider.boundingBox())!;
  await drag(page, { x: s.x + s.width - 23, y: s.y + s.height / 2 }, -40, 0);
  expect(Number(await slider.inputValue())).toBeGreaterThan(85);

  // Resonance is told in words.
  const factor = page.getByLabel("Power factor", { exact: true });
  await page.getByRole("button", { name: "Early" }).click();
  await factor.fill("0");
  await factor.press("Enter");
  await current.fill("28.75");
  await current.press("Enter");
  await expect(side(page)).toContainText("Resonance.");
  await expect(big(page)).toHaveText("–");
  await expect(page.locator(".mx")).not.toContainText(/Verified(?! means)|NaN|Infinity/);

  await page.getByRole("button", { name: "Reset" }).click();
  await side(page).getByRole("button", { name: "All off" }).click();
  await expect(big(page)).toHaveText("289");
  await expect(page.locator(".mx")).toContainText("It jumps up by 59 V, which is 25.4% of 230 V.");
  await side(page).getByRole("button", { name: "Back on" }).click();
  await expect(big(page)).toHaveText("230");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "Synchronous generator");
  await expect(side(page)).toContainText("Motion is off.");
  await fits(page);
  await swipes(page, '[data-id="fan1"]');
});

test("transformer: feed the street, balance the scales, ride the curve and leave it on all year", async ({ page }) => {
  await open(page, "Transformer");
  await expect(big(page)).toHaveText("93.5");
  for (const name of ["Iron loss", "Copper loss", "Gives", "Best load"]) await expect(meter(page, name)).toContainText("Verified");
  await expect(meter(page, "Copper loss")).toContainText("354 W");

  await page.getByRole("button", { name: "Car charger, 5 kVA, off" }).click();
  await expect(side(page)).toContainText("That is 150% of what it is built for");
  await expect(big(page)).toHaveText("92.3");
  await page.getByRole("button", { name: "Car charger, 5 kVA, on" }).press("Enter");
  await page.getByRole("button", { name: "First house, 2 kVA, on" }).click();
  await expect(side(page)).toContainText("Nearly balanced. 227 W in the copper, 200 W in the iron.");
  await side(page).getByRole("button", { name: "All off" }).click();
  await expect(big(page)).toHaveText("0.0");
  await expect(side(page)).toContainText("still 200 W turn into heat in the iron");
  await expect(side(page)).toContainText("Verified");
  await side(page).getByRole("button", { name: "Back on" }).click();
  await expect(big(page)).toHaveText("93.7");

  // The copper on the scales and the point on the curve are the same load.
  const pan = page.getByRole("slider", { name: /^Copper loss on the scales/ }), point = page.getByRole("slider", { name: "Point on the efficiency curve: load" });
  await drag(page, await middle(page, /^Copper loss on the scales/), 0, 55);
  expect(Number(await pan.getAttribute("aria-valuenow"))).toBeGreaterThan(110);
  await drag(page, await middle(page, "Point on the efficiency curve: load"), -80, 0);
  expect(Number(await point.getAttribute("aria-valuenow"))).toBeLessThan(110);
  await point.press("End");
  await expect(pan).toHaveAttribute("aria-valuenow", "150");
  await point.press("Home");
  await expect(page.getByRole("button", { name: "Workshop, 4 kVA, off" })).toBeVisible(); // nothing is left connected

  // Better iron moves the top, and impossible readings are refused.
  await page.getByRole("button", { name: "Reset" }).click();
  const iron = page.getByLabel("Loss in the iron, W", { exact: true });
  await iron.fill("100");
  await iron.press("Enter");
  await expect(page.locator(".mx")).toContainText("The top moves from 75% to 53% load.");
  await expect(page.locator(".tf-year")).toHaveText("876 kWh");
  await expect(meter(page, "Best load")).toContainText("Verified");
  await iron.fill("500");
  await expect(page.getByRole("alert")).toHaveText("Use a number from 0.1 to 460.");
  await iron.press("Escape");

  // The address knows the machine, so Back opens it again. Another page does not carry it along.
  await expect(page).toHaveURL(/machine=transformer/);
  await page.locator(".product-sidebar").getByRole("button", { name: "Learn", exact: true }).click();
  await expect(page).not.toHaveURL(/machine=/);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Transformer", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "Transformer");
  await expect(side(page)).toContainText("Motion is off.");
  await fits(page);
  await swipes(page, '[data-id="house2"]');
});
