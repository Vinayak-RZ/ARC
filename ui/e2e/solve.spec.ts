import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("solve with your own numbers: the answer follows what you type, and saving opens the working", async ({ page }) => {
  await page.goto(`${BASE}/?view=problems`);
  await page.getByRole("button", { name: "Your own numbers" }).click();
  await page.getByRole("searchbox", { name: "Search problems to solve" }).fill("resonant");
  await page.getByRole("button", { name: "Resonant circuit" }).click();
  await expect(page.getByRole("heading", { name: "Resonant circuit" })).toBeFocused();
  await expect(page.getByText("Fill in 3 values")).toBeVisible();
  await page.getByLabel("Resistance").fill("10");
  await page.getByLabel("Inductance").fill("10m");
  await page.getByLabel("Capacitance").fill("oops");
  await expect(page.getByText("Type a number, such as")).toBeVisible();
  await page.getByLabel("Capacitance").fill("1u");
  const answer = page.getByRole("region", { name: "Answer" });
  await expect(answer).toContainText("1591.55 Hz");
  await page.getByLabel("Capacitance").fill("4u");
  await expect(answer).toContainText("795.77 Hz");
  await page.getByRole("button", { name: "Save and see the working" }).click();
  await expect(page).toHaveURL(/view=problems.*run|problem=/);
  await expect(page.locator(".answer-line")).toContainText("Resonant frequency = 795.77 Hz");
  const work = page.getByRole("region", { name: "Work steps" });
  await expect(work).toContainText("What was given");
  await expect(work).toContainText("0.01 H");
  await expect(work.locator(".step-formulas .katex").first()).toBeVisible();
  await expect(work.locator(".katex-error")).toHaveCount(0);
});

test("only the fields a choice uses are shown, and a refused value says why", async ({ page }) => {
  await page.goto(`${BASE}/?view=solve&focus=capacitance_geometry`);
  await expect(page.getByLabel("Plate area")).toBeVisible();
  await page.getByLabel("Shape").selectOption("isolated_sphere");
  await expect(page.getByLabel("Plate area")).toHaveCount(0);
  await page.getByLabel("Radius, the inner").fill("-1");
  await expect(page.locator(".sv-error")).toBeVisible();
  await page.goBack().catch(() => {});
});

for (const [name, url] of [["list", "?view=solve"], ["form", "?view=solve&focus=idmt_coordination"]]) {
  test(`the ${name} fits a phone and passes the accessibility scan`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${BASE}/${url}`);
    await page.locator(".sv h1").waitFor();
    if (name === "form") await page.getByRole("button", { name: "Use an example" }).click();
    if (name === "form") await expect(page.locator(".sv-answer")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).include(".sv").analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
}

test("a lesson and a revision topic both lead to solving one", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=explore&focus=op-amp`);
  await page.locator(".cx-solve").getByRole("button", { name: "Op-amp circuit" }).click();
  await expect(page.getByRole("heading", { name: "Op-amp circuit" })).toBeVisible();
  await page.goto(`${BASE}/?view=learn&tab=revision&focus=routh`);
  await page.getByRole("button", { name: "Practise: Routh stability test" }).click();
  await expect(page.getByRole("heading", { name: "Routh stability test" })).toBeVisible();
});
