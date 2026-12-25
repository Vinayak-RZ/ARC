import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("search finds a lesson and a formula, and Esc gives the focus back", async ({ page }) => {
  await page.goto(`${BASE}/?view=settings&tab=appearance`);
  const before = page.getByRole("button", { name: "Settings" }).first();
  await before.focus();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search Arc" });
  const box = dialog.getByRole("combobox");
  await expect(box).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(box).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(before).toBeFocused();

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await box.fill("induction");
  await expect(dialog.getByRole("option", { name: "The motor that must slip" })).toBeVisible();
  await dialog.getByRole("option", { name: "The motor that must slip" }).click();
  await expect(page).toHaveURL(/focus=induction-motor/);

  await page.keyboard.press("Control+k");
  await expect(box).toHaveValue("");
  await box.fill("cayley");
  await expect(dialog.getByRole("option", { name: "Matrices and eigenvalues" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/focus=matrices/);
});

test("search finds a kind of problem to solve", async ({ page }) => {
  await page.goto(`${BASE}/?view=home`);
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("op-amp circuit");
  await page.getByRole("option", { name: "Op-amp circuit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Op-amp circuit" })).toBeVisible();
});
