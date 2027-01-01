import { test, expect, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const PROFILE = "**/api/learn/profile";

// The other specs are a student who skipped the steps (playwright.config.ts). Here nothing is saved.
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1366, height: 768 } });

/** The other specs leave runs on this server, so say that it is new. Answers that are sent still reach it. */
const newServer = (page: Page, answer = { profile: null as object | null, used: false }) =>
  page.route(PROFILE, (r: Route) => (r.request().method() === "GET" ? r.fulfill({ json: answer }) : r.continue()));
const steps = (page: Page) => page.getByText(/^Step \d of 3$/);
const home = (page: Page) => page.getByRole("heading", { name: "Pick a subject." });
const nav = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true }).first();
const next = (page: Page) => page.getByRole("button", { name: "Next", exact: true }).click();

async function answer(page: Page) {
  await page.getByLabel("First name").fill("Asha");
  await page.getByLabel("Semester 4").check();
  await next(page);
  await page.getByLabel("Machines").check();
  await next(page);
}

test("a first visit asks three things, and Home, Learn and Studios then fit the student", async ({ page }) => {
  await newServer(page);
  await page.goto(`${BASE}/`);
  await expect(page.getByText("Step 1 of 3")).toBeVisible();
  await answer(page);
  await expect(page.getByRole("heading", { name: "Ready, Asha." })).toBeFocused();
  await expect(page.getByText("Two coils and some iron")).toBeVisible();
  await page.getByRole("button", { name: "Go to Home" }).click();

  await expect(page.getByRole("heading", { name: "Hi, Asha." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start: Two coils and some iron" })).toBeVisible();
  const subjects = page.getByRole("navigation", { name: "Subjects" }).getByRole("button");
  await expect(subjects.nth(0)).toContainText("Machines"); // the favourite, then the rest of semester 4
  await expect(subjects.nth(1)).toContainText("Control");
  await expect(subjects).toHaveCount(12);

  await nav(page, "Learn").click();
  await expect(page.getByRole("tab", { name: "Semesters" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Sem 4 Now" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Electrical Machines/ })).toBeVisible();
  await page.getByRole("tab", { name: "Lessons" }).click();
  await expect(page.getByRole("slider", { name: "Lesson" })).toHaveAttribute("aria-valuetext", "Two coils and some iron, Machines");

  await nav(page, "Studios").click();
  const shelf = page.locator(".bc-st-blk");
  await expect(shelf).toHaveCount(12);
  await expect(shelf.nth(0)).toHaveAttribute("aria-label", "Machines");
  await expect(shelf.nth(0)).toHaveClass(/\bon\b/);

  await page.goto(`${BASE}/`);
  await expect(page.getByRole("heading", { name: "Hi, Asha." })).toBeVisible();
  await expect(steps(page)).toHaveCount(0);
});

test("Start opens the suggested lesson", async ({ page }) => {
  await newServer(page);
  await page.goto(`${BASE}/`);
  await answer(page);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/view=learn&tab=explore&focus=transformer$/);
  await expect(page.getByRole("button", { name: "All lessons" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Two coils and some iron").first()).toBeVisible();
});

test("everything can be skipped, and the steps do not come back", async ({ page }) => {
  await newServer(page);
  await page.goto(`${BASE}/`);
  await page.getByRole("button", { name: "Skip this" }).click();
  await page.getByRole("button", { name: "Skip this" }).click();
  await expect(page.getByRole("heading", { name: "Ready." })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "What do you like?" })).toBeFocused();
  await page.getByRole("button", { name: "Skip all" }).click();
  await expect(page.getByRole("heading", { name: "Electrical engineering you can touch." })).toBeVisible();
  await nav(page, "Learn").click();
  await expect(page.getByRole("slider", { name: "Lesson" })).toBeVisible();
  await page.goto(`${BASE}/`);
  await expect(home(page)).toBeVisible();
  await expect(steps(page)).toHaveCount(0);
});

test("the answers outlive an empty browser, as in the desktop app", async ({ page, browser }) => {
  await newServer(page);
  await page.goto(`${BASE}/`);
  await page.getByLabel("First name").fill("Ravi");
  await page.keyboard.press("Enter");
  const sent = page.waitForResponse((r) => r.url().endsWith("/api/learn/profile") && r.request().method() === "PUT");
  await page.getByRole("button", { name: "Skip all" }).click();
  expect((await sent).status()).toBe(200);
  const other = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await other.goto(`${BASE}/`);
  await expect(other.getByRole("heading", { name: "Hi, Ravi." })).toBeVisible();
  await expect(steps(other)).toHaveCount(0);
  await other.context().close();
});

test("an address that asks for something opens it, without the steps", async ({ page }) => {
  await newServer(page);
  for (const path of ["?view=home", "?view=studio&tab=circuits", "?view=studio&tab=circuits#circuit=x", "?tab=semesters", "?problem=none", "?view=learn&tab=explore&focus=op-amp", "motor"]) {
    await page.goto("about:blank");
    await page.goto(`${BASE}/${path}`);
    await expect(page.locator(path === "motor" ? "h1" : ".product-shell").first(), path).toBeVisible();
    await expect(steps(page), path).toHaveCount(0);
    await page.evaluate(() => localStorage.clear());
  }
});

test("a student who already uses Arc is not asked", async ({ page, browser }) => {
  await newServer(page, { profile: null, used: true });
  await page.goto(`${BASE}/`);
  await expect(home(page)).toBeVisible();
  await expect(steps(page)).toHaveCount(0);

  const mine = await (await browser.newContext({ storageState: { cookies: [], origins: [{ origin: new URL(BASE).origin, localStorage: [{ name: "arc-lessons-done", value: "{}" }] }] } })).newPage();
  await newServer(mine);
  await mine.goto(`${BASE}/`);
  await expect(home(mine)).toBeVisible();
  await expect(steps(mine)).toHaveCount(0);
  await mine.context().close();
});

test("a slow server does not hold up the steps, and a late answer closes them only before the student begins", async ({ page }) => {
  let release = () => {};
  await page.route(PROFILE, async (r) => {
    if (r.request().method() === "GET") await new Promise<void>((go) => { release = go; });
    await r.fulfill({ json: { profile: null, used: true } });
  });
  await page.goto(`${BASE}/`);
  await expect(steps(page)).toBeVisible();
  release();
  await expect(home(page)).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/`);
  await page.getByLabel("First name").fill("Asha");
  await page.keyboard.press("Tab");
  const answered = page.waitForResponse(PROFILE);
  release();
  await answered;
  await next(page);
  await expect(page.getByText("Step 2 of 3")).toBeVisible();
});

test("the steps work when the server has stopped", async ({ page }) => {
  await page.route("**/api/**", (r) => r.abort());
  await page.goto(`${BASE}/`);
  await answer(page);
  await expect(page.getByText("Arc could not check this computer. You can still start.")).toBeVisible();
  await page.getByRole("button", { name: "Go to Home" }).click();
  await expect(page.getByRole("heading", { name: "Hi, Asha." })).toBeVisible();
});

test("a computer without the simulator gets one command and can check again", async ({ page }) => {
  let here = false;
  await newServer(page);
  await page.route("**/api/engines", (r) => r.fulfill({ json: { version: "1", engines: [{ name: "SPICE (ngspice)", available: here, detail: "" }] } }));
  await page.goto(`${BASE}/`);
  await page.getByRole("button", { name: "Skip this" }).click();
  await page.getByRole("button", { name: "Skip this" }).click();
  await expect(page.locator(".fs code")).toHaveCount(1);
  await expect(page.locator(".fs code")).toContainText("ngspice");
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText(/still not here/)).toBeVisible();
  here = true;
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText("This computer is ready.")).toBeVisible();
});

test("the steps work with the keyboard alone", async ({ page }) => {
  await newServer(page);
  await page.goto(`${BASE}/`);
  await page.getByLabel("First name").focus();
  await page.keyboard.type("Asha");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Semester 2")).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "What do you like?" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "Circuits" })).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Ready, Asha." })).toBeFocused();
});

test("Settings shows the answers, changes them and opens the steps again", async ({ page }) => {
  await newServer(page);
  await page.goto(`${BASE}/`);
  await answer(page);
  await page.getByRole("button", { name: "Go to Home" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).first().click();
  await page.getByRole("tab", { name: "You" }).click();
  await expect(page.getByLabel("First name")).toHaveValue("Asha");
  const semester = page.getByRole("group", { name: "Semester" });
  await expect(semester.getByRole("button", { name: "4" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("First name").fill("Meera");
  await semester.getByRole("button", { name: "5" }).click();
  await page.getByRole("group", { name: "Favourite subjects" }).getByRole("button", { name: "Machines" }).click();
  await nav(page, "Home").click();
  await expect(page.getByRole("heading", { name: "Hi, Meera." })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Subjects" }).getByRole("button").first()).toContainText("Power electronics");

  await page.getByRole("button", { name: "Settings", exact: true }).first().click();
  await page.getByRole("tab", { name: "You" }).click();
  await page.getByRole("button", { name: "Open the steps" }).click();
  await expect(page.getByLabel("First name")).toHaveValue("Meera");
  await expect(page.getByLabel("Semester 5")).toBeChecked();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Settings." })).toBeVisible();
});

for (const [width, height] of [[1366, 768], [390, 844]]) {
  test(`every step fits ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await newServer(page);
    await page.route("**/api/engines", (r) => r.fulfill({ json: { engines: [{ name: "SPICE (ngspice)", available: false }] } }));
    await page.goto(`${BASE}/`);
    const over = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    await expect(steps(page)).toBeVisible();
    expect(await over()).toEqual([0, 0]);
    await page.getByLabel("First name").fill("Asha");
    await next(page);
    expect(await over()).toEqual([0, 0]);
    await page.getByRole("button", { name: "Skip this" }).click();
    await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
    expect(await over()).toEqual([0, 0]);
    for (const button of await page.locator(".fs button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
}

for (const theme of ["light", "dark"]) {
  test(`no accessibility problems in ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("arc-theme", t), theme);
    await page.goto(`${BASE}/?view=settings&tab=you`);
    await expect(page.getByLabel("First name")).toBeVisible();
    const scan = async (where: string, part: string) => {
      const { violations } = await new AxeBuilder({ page }).include(part).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`), where).toEqual([]);
    };
    await scan("Settings", ".st-body");
    await page.getByRole("button", { name: "Open the steps" }).click();
    await expect(steps(page)).toBeVisible();
    await scan("empty", ".fs");
    await page.getByLabel("First name").fill("Asha");
    await page.getByLabel("Semester 4").check();
    await scan("You", ".fs");
    await next(page);
    for (const name of ["Signals", "Power systems"]) await page.getByLabel(name, { exact: true }).check();
    await scan("What you like", ".fs");
    await next(page);
    await expect(page.getByText(/This computer is ready|One thing to install/)).toBeVisible();
    await scan("Ready", ".fs");
  });
}
