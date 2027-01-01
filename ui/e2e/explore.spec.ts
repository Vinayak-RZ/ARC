import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("lessons open from Learn and from a course page, and Back returns to the list", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn`);
  await page.getByRole("tab", { name: "Lessons" }).click();
  // The lessons are a shelf of books: pick one, then open it.
  await page.getByRole("button", { name: "The feedback loop (Control)" }).click();
  await page.getByRole("button", { name: /^Open (this lesson|it again)$/ }).click();
  await expect(page).toHaveURL(/tab=explore&focus=feedback-loop/);
  await expect(page.getByRole("heading", { name: "What does a pole do?" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("slider", { name: "Lesson" })).toBeVisible();
  await page.goto(`${BASE}/?view=learn&subject=eec-204`);
  await page.getByRole("button", { name: /The feedback loop/ }).click();
  await expect(page.getByRole("heading", { name: "What does a pole do?" })).toBeVisible();
});

test("a course page lists its topics, a topic opens in the map, and links to its lesson", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&subject=eec-202`);
  const topics = page.getByLabel("Topics and lessons").getByRole("button").filter({ hasNotText: "min lesson" });
  await expect(topics).toHaveCount(3);
  await topics.filter({ hasText: /bridge/i }).click();
  await expect(page).toHaveURL(/tab=revision&focus=bridges/);
  await page.getByRole("button", { name: /^Open lesson, / }).click();
  await expect(page.getByRole("heading", { name: "How can zero tell you a value?" })).toBeVisible();
});

test("Control Studio switches between Explore and Build", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=control&mode=explore`);
  await expect(page.getByRole("heading", { name: "What does a pole do?" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Build", exact: true }).click();
  await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 30_000 });
});

test("The feedback loop: dragging the pole changes the answer, and every step reaches its goal", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=explore&focus=feedback-loop`);
  const say = page.getByTestId("cx-say");
  const goal = page.getByTestId("cx-goal");
  await expect(say).toContainText("overshoots by 35%");
  const pole = page.getByRole("button", { name: /Pole at/ });
  const b = (await pole.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 170, b.y + b.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  await expect(goal).toContainText("Done");
  for (let i = 0; i < 60; i += 1) await pole.press("ArrowRight");
  await expect(say).toContainText("Unstable");
  await page.getByRole("button", { name: /^Next/ }).click();
  await page.getByLabel(/Gain K/).fill("6");
  await expect(say).toContainText("rings forever");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: /^Next/ }).click();
  await page.getByLabel(/Delay/).fill("1.2");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: /^Next/ }).click();
  await page.getByLabel(/Phase added/).fill("50");
  await expect(goal).toContainText("Done");
});

test("a solved step keeps its tick, and a finished lesson says Done in the list", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=explore&focus=transformer`);
  await page.getByRole("slider", { name: "Turns ratio" }).fill("10");
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(page.getByLabel("Steps").getByLabel("Solved, step")).toHaveCount(1);
  await page.reload();
  await page.getByLabel("Steps").getByRole("button").nth(1).click();
  await expect(page.getByLabel("Steps").getByLabel("Solved, step")).toHaveCount(1);
  await page.getByRole("button", { name: "50 Hz, India" }).click();
  await page.getByRole("slider", { name: "Voltage" }).fill("190");
  await page.getByRole("button", { name: /^Next/ }).click();
  await page.getByRole("slider", { name: "Load" }).fill("50");
  await page.getByRole("button", { name: "More lessons" }).click();
  await page.getByRole("button", { name: /^All \d+ lessons$/ }).click();
  await expect(page.getByRole("dialog", { name: "All lessons" }).getByRole("button", { name: /\(done\)$/ })).toHaveCount(1);
});

test("the lesson list is searched by textbook name, and says so when there is nothing", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=explore`);
  await page.getByRole("button", { name: /^All \d+ lessons$/ }).click();
  const all = page.getByRole("dialog", { name: "All lessons" });
  const box = all.getByRole("searchbox", { name: "Find a lesson" });
  await box.fill("symmetrical");
  await expect(all.locator(".bc-ls-group button")).toHaveCount(1);
  await expect(all.getByRole("button", { name: /Three tidy sets/ })).toBeVisible();
  await box.fill("zzz");
  await expect(all.getByText("No lesson has those words.")).toBeVisible();
});

test("Home brings back a lesson that was started", async ({ page }) => {
  await page.goto(`${BASE}/`);
  await page.evaluate(() => localStorage.setItem("arc-lessons-done", JSON.stringify({ transformer: { steps: [0], total: 4, at: 5 } })));
  await page.reload();
  await page.getByRole("button", { name: /^Continue: Two coils and some iron/ }).click();
  await expect(page).toHaveURL(/focus=transformer/);
});
