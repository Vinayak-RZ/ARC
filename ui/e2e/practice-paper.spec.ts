import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("a course opens a practice paper: six questions, answers only when asked, and the same number brings it back", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&subject=eec-204`);
  await page.getByRole("button", { name: "Practice paper" }).click();
  await expect(page).toHaveURL(/tab=paper&focus=eec-204(:|%3A)\d{4}/);
  const asked = page.locator(".pp > .pp-list > li");
  await expect(asked).toHaveCount(6);
  await expect(page.getByLabel("Answers")).toBeHidden();
  const words = await asked.allInnerTexts();
  await page.reload();
  await expect(asked).toHaveCount(6);
  expect(await asked.allInnerTexts()).toEqual(words);
  await page.getByRole("button", { name: "Show the answers" }).click();
  await expect(page.locator(".pp-answers li .pp-find strong")).toHaveCount(6);
  await expect(page.locator(".katex-error")).toHaveCount(0);
  await page.getByRole("button", { name: "New paper" }).click();
  await expect.poll(async () => (await asked.allInnerTexts()).join()).not.toBe(words.join());
});

test("on paper there are only the questions, then the answers", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=paper&focus=eec-206:1234`);
  await expect(page.locator(".pp > .pp-list > li")).toHaveCount(6);
  await page.emulateMedia({ media: "print" });
  for (const part of [".product-sidebar", ".app-topbar", ".fs-bar", ".learn-sticky"]) await expect(page.locator(part)).toBeHidden();
  await expect(page.getByLabel("Answers")).toBeVisible();
});

test("a course with too few questions says so", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=paper&focus=mai-101`);
  await expect(page.getByText("Not enough questions for a paper in this course yet")).toBeVisible();
});
