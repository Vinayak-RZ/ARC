// The Machines studio: hang a load, stall, get going again, swap the rotor, undo, and share it all with an agent.
// The agent is a second process that writes to the same project, so the server must run from the repo root,
// or ARC_ROOT must name the folder it runs in.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { python } from "./python";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const speed = (page: Page) => page.getByTestId("mx-speed");
const side = (page: Page) => page.locator(".mx-part.is-first");
const load = (page: Page) => page.getByLabel("Load on the rope, N·m", { exact: true });
const meter = (page: Page, name: string) => page.locator(".mx-meters > div", { hasText: name });

/** Every test has a motor of its own. */
async function open(page: Page, query = "") {
  const session = `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
  await page.goto(`${BASE}/?view=studio&tab=machine&session=${session}${query}`);
  await expect(speed(page)).toHaveText("1467");
  await expect(side(page)).toContainText("Verified");
  return session;
}
const saved = async (page: Page, session: string) => (await page.request.get(`${BASE}/api/machines-studio/state?session=${session}`)).json();

test("hang more until it stalls, then get it going again", async ({ page }) => {
  const session = await open(page);
  await page.getByRole("button", { name: "Hang the anvil, 110 newton metres" }).click();
  await expect(speed(page)).toHaveText("1414");
  await expect(side(page)).toContainText("Verified");
  await expect(load(page)).toHaveValue("110");

  await page.getByRole("button", { name: "Hang the piano, 200 newton metres" }).click();
  await expect(side(page)).toContainText("Too heavy. Its best pull is 166.2 N·m");
  await expect(speed(page)).toHaveText("0", { timeout: 15_000 });
  await expect(side(page)).toContainText("Stalled. From standstill it pulls 60.2 N·m. Hang something lighter than that.");
  await expect(meter(page, "Current")).toContainText("91.4 A");
  await expect(meter(page, "Current")).toContainText("Verified");
  expect((await saved(page, session)).load_nm).toBe(200);

  // 110 N·m was fine while it ran, but it cannot start that from rest. The numbers of this standstill are checked too.
  await page.getByRole("button", { name: "Hang the anvil, 110 newton metres" }).click();
  await expect(load(page)).toHaveValue("110");
  await expect(side(page)).toContainText("or fit a rotor with more resistance");
  await expect(speed(page)).toHaveText("0");
  await expect(meter(page, "Slip")).toContainText("100.0 %");
  await expect(meter(page, "Slip")).toContainText("Verified");

  // More rotor resistance gives it the pull to start.
  await page.getByRole("button", { name: "Brass" }).click();
  await expect(side(page)).toContainText("Running up from standstill", { timeout: 15_000 });
  await expect(speed(page)).toHaveText("1301", { timeout: 20_000 });
  await expect(page.locator(".mx-curve")).toContainText("Before");

  await side(page).getByRole("button", { name: "Stop" }).click();
  await expect(speed(page)).toHaveText("0");
  await side(page).getByRole("button", { name: "Start" }).click();
  await expect(side(page)).toContainText("Running up from standstill");
});

test("undo, redo and a reload keep the motor", async ({ page }) => {
  const session = await open(page);
  await load(page).fill("80");
  await load(page).press("Enter");
  await expect(speed(page)).toHaveText("1443");
  await page.getByLabel("Rotor resistance, Ω", { exact: true }).fill("1");
  await page.getByLabel("Rotor resistance, Ω", { exact: true }).press("Enter");
  await expect(speed(page)).toHaveText("1357");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Aluminium" })).toHaveAttribute("aria-pressed", "true");
  await expect(speed(page)).toHaveText("1443");
  await page.locator("#mx-h-swap").click();
  await page.keyboard.press("Control+z");
  await expect(load(page)).toHaveValue("50");
  await page.keyboard.press("Control+Shift+z");
  await expect(load(page)).toHaveValue("80");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(speed(page)).toHaveText("1357");

  await page.reload();
  await expect(speed(page)).toHaveText("1357");
  await expect(load(page)).toHaveValue("80");
  await expect(page.getByLabel("Rotor resistance, Ω", { exact: true })).toHaveValue("1");
  expect((await saved(page, session)).motor.r2_ohm).toBe(1);

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(speed(page)).toHaveText("1467");
});

test("an agent's edit appears on the open page, and undo takes it back", async ({ page }) => {
  const session = await open(page);
  python(
    "import json, os, sys; os.chdir(sys.argv[1])\nfrom electrical_engineer.studio_kernel import registry\nout = registry.call_tool('machines_studio_set', json.loads(sys.argv[2]))\nassert out['ok'], out",
    process.env.ARC_ROOT || ".", JSON.stringify({ session_id: session, load_nm: 90, f_hz: 40, v_follows_f: true }),
  );
  await expect(load(page)).toHaveValue("90");
  await expect(page.locator(".st-note")).toHaveText("Your agent changed the supply frequency and the load and the voltage rule.");
  await expect(page.locator(".mx")).toContainText("The supply gives 320 V, and the field turns at 1200.");
  await expect(side(page)).toContainText("Verified");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(speed(page)).toHaveText("1467");
});

test("the load can be pulled, the point dragged and everything moved with the keyboard", async ({ page }) => {
  await open(page);
  const broken: string[] = [];
  page.on("pageerror", (e) => broken.push(e.message));
  const rope = page.getByRole("slider", { name: "Load on the rope. Arrow keys pull it, Enter cuts it loose" });
  const box = (await rope.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  expect(Number(await rope.getAttribute("aria-valuenow"))).toBeGreaterThan(90);
  await expect(page.getByRole("button", { name: "Hang the crate" })).toHaveCount(0); // still the crate, pulled harder
  expect(broken).toEqual([]);
  await rope.press("Home");
  await expect(load(page)).toHaveValue("0");
  await expect(speed(page)).toHaveText("1500");
  await expect(side(page)).toContainText("Unchecked"); // with no slip the second method cannot answer, and the page says so
  await expect(meter(page, "Torque")).toContainText("The second method cannot answer here.");
  await rope.press("PageDown");
  await expect(load(page)).toHaveValue("20");

  const point = page.getByRole("slider", { name: "Speed on the torque curve" });
  for (let i = 0; i < 4; i += 1) await point.press("PageDown");
  await expect.poll(async () => Number(await load(page).inputValue())).toBeGreaterThan(100);
  await point.scrollIntoViewIfNeeded();
  const at = (await point.boundingBox())!;
  const curve = (await page.locator(".mx-curve svg").boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(curve.x + curve.width * 0.4, curve.y + 60, { steps: 8 });
  await expect(side(page)).toContainText("You are holding it at this speed.");
  await expect(speed(page)).toHaveText("600");
  await expect(side(page)).toContainText("Verified");
  await page.mouse.up();
  await expect(page.locator(".mx-say.is-curve")).toContainText("It could not stay at 600.");
  await expect(speed(page)).toHaveText("0", { timeout: 15_000 });

  const hold = page.getByLabel("Hold it at, turns a minute");
  await hold.fill("900");
  await hold.press("Enter");
  await expect(speed(page)).toHaveText("900");
  await expect(meter(page, "Torque")).toContainText("123.3 N·m");
  await page.getByRole("button", { name: "Let go" }).click();
  await expect(speed(page)).toHaveText("0", { timeout: 15_000 });
});

test("a lab number is compared with the maths, and the other machines are one press away", async ({ page }) => {
  await open(page);
  await expect(page.getByText("I measured speed")).toBeHidden();
  await page.getByText("Check a lab number").click();
  const mine = page.getByLabel("With 50 N·m on the rope, my motor turned at");
  await mine.fill("1460");
  await expect(page.locator(".mx-verdict")).toContainText("It fits.");
  await mine.fill("1420");
  await expect(page.locator(".mx-verdict")).toContainText("Yours is 47 turns a minute below the maths, which is 3.2%.");
  await expect(page.locator(".mx-verdict")).toContainText("What would fit: a load of 104.1 N·m, or a rotor resistance of 0.96");

  await page.getByText("Load a course motor").click();
  await page.getByRole("button", { name: "Reference motor" }).click();
  await expect(speed(page)).toHaveText("1762");
  await page.getByLabel("Poles", { exact: true }).fill("3");
  await expect(page.getByRole("alert")).toHaveText("Poles come in pairs: 2, 4, 6 and so on.");

  await page.getByRole("button", { name: "DC motor" }).click();
  await expect(page.locator(".bn-tell")).toContainText("1684 rpm");
  await page.getByRole("button", { name: "Induction motor" }).click();
  await expect(speed(page)).toHaveText("1762");
});

test("the other three machines show results, fit a phone and pass the accessibility scan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  for (const name of ["Transformer", "Synchronous generator", "DC motor"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 0.9 }); // the switch scrolls to it
    await expect(page.locator(".bn-picture svg")).toBeVisible();
    await expect(page.locator(".bn-tell")).not.toContainText(/NaN|undefined|_/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const scan = await new AxeBuilder({ page }).include(".studio-page").analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 300)}`)).toEqual([]);
  }
});

test("stopped or stalled, it is still so after a reload and after a look at another machine", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Hang the piano, 200 newton metres" }).click();
  await expect(speed(page)).toHaveText("0", { timeout: 15_000 });
  await page.getByRole("button", { name: "Hang the anvil, 110 newton metres" }).click();
  await expect(load(page)).toHaveValue("110"); // it could carry this, but not start it
  await expect(side(page)).toContainText("Stalled.");
  await page.reload();
  await expect(load(page)).toHaveValue("110");
  await expect(side(page)).toContainText("Stalled.");
  await expect(side(page)).toContainText("Verified");
  await expect(speed(page)).toHaveText("0");
  await page.getByRole("button", { name: "DC motor" }).click();
  await page.getByLabel("Load torque", { exact: true }).fill("30");
  await page.getByRole("button", { name: "Induction motor" }).click();
  await expect(load(page)).toHaveValue("110");
  await expect(side(page)).toContainText("Stalled.");
  await page.getByRole("button", { name: "DC motor" }).click();
  await expect(page.getByLabel("Load torque", { exact: true })).toHaveValue("30");
  await page.getByRole("button", { name: "Induction motor" }).click();

  await load(page).fill("50");
  await load(page).press("Enter");
  await expect(speed(page)).toHaveText("1467", { timeout: 15_000 });
  await side(page).getByRole("button", { name: "Stop" }).click();
  await expect(speed(page)).toHaveText("0");
  await page.reload();
  await expect(load(page)).toHaveValue("50");
  await expect(side(page).getByRole("button", { name: "Start" })).toBeVisible();
  await expect(speed(page)).toHaveText("0");
});

test("an edit is saved when the page closes while another request is open", async ({ page }) => {
  // Every reply reaches the page late, so that something is always under way.
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = async (...args) => { const r = await real(...args); if (String(args[0]).includes("machines-studio")) await new Promise((k) => setTimeout(k, 900)); return r; };
  });
  const session = await open(page);
  for (const value of [81, 82, 83]) {
    const asked = page.waitForRequest(/machines-studio\/state\?since/);
    await asked;
    await load(page).fill(String(value));
    await load(page).press("Enter");
    await page.reload();
    await expect.poll(async () => (await saved(page, session)).load_nm).toBe(value);
    await expect(load(page)).toHaveValue(String(value));
  }
  // Leaving while the new rotor is on its way in: it is fitted all the same.
  await page.getByRole("button", { name: "Brass" }).click();
  await page.getByRole("button", { name: "DC motor" }).click();
  await expect.poll(async () => (await saved(page, session)).motor.r2_ohm).toBe(0.92);
});

test("a check that fails is tried again, and a server that says nothing is named", async ({ page }) => {
  await open(page);
  let calls = 0;
  await page.route("**/machines-studio/compute*", (route) => { calls += 1; return calls < 3 ? route.abort() : route.continue(); });
  await page.getByRole("button", { name: "Hang the piano, 200 newton metres" }).click();
  await expect(speed(page)).toHaveText("0", { timeout: 15_000 });
  await page.getByRole("button", { name: "Hang the anvil, 110 newton metres" }).click();
  await expect.poll(() => calls, { timeout: 10_000 }).toBe(3);
  await expect(side(page)).toContainText("Verified");

  await page.route("**/machines-studio/state*", () => {}); // taken, never answered
  await load(page).fill("40");
  await load(page).press("Enter");
  await expect(page.locator(".st-note")).toContainText("Arc is not answering.", { timeout: 20_000 });
  await expect(side(page)).toContainText("Unchecked", { timeout: 15_000 });
  await page.unroute("**/machines-studio/state*");
  await expect(page.locator(".st-note")).toHaveText("", { timeout: 20_000 });
  await expect(side(page)).toContainText("Verified");
  await expect(load(page)).toHaveValue("40");
});

test("without stator resistance and load there is no efficiency, and nothing breaks", async ({ page }) => {
  const session = await open(page);
  const broken: string[] = [];
  page.on("pageerror", (e) => broken.push(e.message));
  await page.getByLabel("R1 stator resistance, Ω", { exact: true }).fill("0");
  await page.getByLabel("R1 stator resistance, Ω", { exact: true }).press("Enter");
  await page.getByRole("slider", { name: /^Load on the rope\. / }).press("Enter");
  await expect(speed(page)).toHaveText("1500");
  await expect(meter(page, "Efficiency")).toContainText("– %");
  await expect(meter(page, "Efficiency")).toContainText("No power goes in and none comes out");
  expect((await saved(page, session)).motor.r1_ohm).toBe(0);
  await page.reload();
  await expect(page.getByLabel("R1 stator resistance, Ω", { exact: true })).toHaveValue("0");
  expect(broken).toEqual([]);
});

test("with reduced motion it is simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.getByRole("button", { name: "Hang the piano, 200 newton metres" }).click();
  await expect(speed(page)).toHaveText("0", { timeout: 1000 });
  await page.getByRole("button", { name: "Hang the crate, 50 newton metres" }).click();
  await expect(speed(page)).toHaveText("1467", { timeout: 1000 });
  await expect(side(page)).toContainText("Motion is off.");
});

for (const theme of ["light", "dark"]) {
  test(`fits a phone and passes the accessibility scan, ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("arc-theme", t), theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    for (const d of await page.locator(".mx details summary").all()) await d.click();
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 850 });
      const over = await page.evaluate(() => { const m = document.querySelector(".mx")!; return [document.documentElement.scrollWidth - window.innerWidth, m.scrollWidth - m.clientWidth]; });
      expect(Math.max(...over)).toBeLessThanOrEqual(0);
      const scan = await new AxeBuilder({ page }).include(".mx").analyze();
      expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 300)}`)).toEqual([]);
    }
  });
}

test("a finger that swipes over the motor scrolls the page", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await open(page);
  const cdp = await context.newCDPSession(page);
  const swipe = async (x: number, y: number, dy: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i += 1) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + (dy * i) / 8 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const top = () => page.evaluate(() => document.querySelector(".mx")!.scrollTop);
  const safe = (await page.getByRole("button", { name: "Hang the safe, 150 newton metres" }).boundingBox())!;
  await swipe(safe.x + safe.width / 2, safe.y + safe.height / 2, -160); // also when it starts on a thing
  await expect.poll(top).toBeGreaterThan(80);
  await expect(load(page)).toHaveValue("50");
  // What hangs on the rope is pulled instead.
  const before = await top();
  const rope = (await page.getByRole("slider", { name: /^Load on the rope\. / }).boundingBox())!;
  await swipe(rope.x + rope.width / 2, rope.y + rope.height / 2, 60);
  await expect.poll(async () => Number(await load(page).inputValue())).toBeGreaterThan(80);
  expect(await top()).toBe(before);
  await context.close();
});

test("an edit made just before leaving for another page goes to the same motor", async ({ page }) => {
  const session = await open(page);
  const shared = (await (await page.request.get(`${BASE}/api/machines-studio/state`)).json()).load_nm;
  await load(page).fill("77");
  await load(page).press("Enter");
  await page.getByRole("button", { name: "Home", exact: true }).first().click(); // takes `session` out of the address
  await expect.poll(async () => (await saved(page, session)).load_nm).toBe(77);
  expect((await (await page.request.get(`${BASE}/api/machines-studio/state`)).json()).load_nm).toBe(shared);
});
