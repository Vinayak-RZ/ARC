import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("first-run setup guide walks through, can be skipped and reopened", async ({ page }) => {
  await page.goto(`${BASE}/?view=home`);
  await page.getByRole("button", { name: "Get started" }).click();
  const guide = page.getByRole("dialog", { name: "Set up Arc" });
  await expect(guide.getByRole("heading", { name: "Check this machine" })).toBeVisible();
  await guide.getByRole("button", { name: "Continue" }).click();
  await expect(guide.getByText("Connect Arc to yourself on this computer.")).toBeVisible();
  await guide.getByRole("button", { name: "Continue" }).click();
  await expect(guide.getByRole("button", { name: /Understand a topic/ })).toBeVisible();
  await guide.getByRole("button", { name: "Skip setup" }).click();
  await expect(guide).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: "Get started" })).toHaveCount(0);
  await page.getByRole("button", { name: /engines ready on this machine/ }).click();
  await expect(guide).toBeVisible();
});

test("theme switch and repository link are in the top bar", async ({ page }) => {
  await page.goto(`${BASE}/?view=home`);
  await expect(page.getByRole("link", { name: /Arc on GitHub/ })).toHaveAttribute("href", "https://github.com/Vinayak-RZ/ARC");
  await page.getByRole("button", { name: "Switch to dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
