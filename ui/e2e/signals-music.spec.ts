import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=signals`;

test.use({ launchOptions: { args: ["--mute-audio"] } });

/** Keeps every AudioContext the page makes, so that a test can ask what state each is in. */
const watchAudio = (page: Page) => page.addInitScript(() => {
  const made: AudioContext[] = [];
  (window as any).arcAudio = made;
  window.AudioContext = class extends window.AudioContext {
    constructor() { super(); made.push(this); }
  };
});
const audio = (page: Page) => page.evaluate(() => (window as any).arcAudio.map((c: AudioContext) => c.state));

test("Music plays on a press, a wall can be dragged and a game won, and leaving closes the audio", async ({ page }) => {
  await watchAudio(page);
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Music", exact: true }).click();
  await expect(page).toHaveURL(/sv=music/);
  await page.reload();
  const music = page.getByTestId("signals-music");
  await expect(music).toBeVisible();
  expect(await audio(page)).toEqual([]);

  await music.getByRole("button", { name: "▶ Play" }).click();
  await expect(music.getByRole("button", { name: "❚❚ Stop" })).toBeVisible({ timeout: 90_000 });
  expect(await audio(page)).toEqual(["running"]);

  await music.getByRole("button", { name: "Stop the whistle" }).click();
  const goal = music.getByRole("region", { name: "Stop the whistle" });
  await expect(goal).toContainText("Cut it out");

  // Drag the right wall to 2.4 kHz: its place on the picture is the logarithm of the frequency.
  const wall = music.getByRole("slider", { name: "Cut everything above" });
  await wall.scrollIntoViewIfNeeded();
  const band = (await music.locator(".mu-band").boundingBox())!;
  const grip = (await wall.locator("b").boundingBox())!;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(grip.x + grip.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(band.x + (band.width * Math.log(2400 / 30)) / Math.log(600), y, { steps: 8 });
  await page.mouse.up();
  await expect(wall).toHaveAttribute("aria-valuetext", /kHz, cuts above/);
  await expect(goal).toContainText("Done");
  await expect(music.getByRole("button", { name: "★ Stop the whistle" })).toBeVisible();

  await page.getByRole("button", { name: "Build", exact: true }).click();
  await expect(page.getByTestId("signals-bench")).toBeVisible();
  await expect.poll(() => audio(page)).toEqual(["closed"]);
});

test("leaving the studio closes the audio too", async ({ page }) => {
  await watchAudio(page);
  await page.goto(`${OPEN}&sv=music`);
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.getByRole("button", { name: "❚❚ Stop" })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Home", exact: true }).first().click();
  await expect(page.getByTestId("signals-music")).toHaveCount(0);
  await expect.poll(() => audio(page)).toEqual(["closed"]);
});

test("a browser that cannot start sound is told so", async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).AudioContext; });
  await page.goto(`${OPEN}&sv=music`);
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.getByRole("status").filter({ hasText: "could not start the sound" })).toBeVisible();
  await expect(page.getByRole("button", { name: "▶ Play" })).toBeVisible();
});

test("the walls work from the keyboard, and the view fits a phone and passes the accessibility scan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${OPEN}&sv=music`);
  const wall = page.getByRole("slider", { name: "Cut everything below" });
  await wall.focus();
  await page.keyboard.press("PageUp");
  await expect(wall).toHaveAttribute("aria-valuetext", /^4\d Hz, cuts below$/);
  await page.keyboard.press("Home");
  await expect(wall).toHaveAttribute("aria-valuetext", "30 Hz, cuts below");
  await page.getByRole("button", { name: "▶ Play" }).click();
  await page.getByRole("button", { name: "The party next door" }).click();
  for (const scheme of ["light", "dark"]) {
    await page.evaluate((s) => { document.documentElement.dataset.theme = s; }, scheme);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.getByTestId("signals-music").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const scan = await new AxeBuilder({ page }).include(".ss-studio").analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  }
});
