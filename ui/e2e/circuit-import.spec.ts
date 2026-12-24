import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const SAMPLES = "../../tests/fixtures/spice_import/";
const sample = (name: string) => ({
  name,
  mimeType: "",
  buffer: readFileSync(new URL(SAMPLES + name, import.meta.url)),
});

test.describe("Import a circuit file", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await page.locator(".part-ref", { hasText: "V1" }).waitFor();
  });

  test("an LTspice schematic opens from the menu, and Undo brings the old circuit back", async ({ page }) => {
    await page.getByRole("button", { name: "More actions" }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("menuitem", { name: /^Import/ }).click();
    await (await chooser).setFiles(sample("rc.asc"));
    await expect(page.getByText("Opened rc.asc.")).toBeVisible();
    await expect(page.locator(".part-ref")).toHaveText(["V1", "R1", "C1", "Gnd", "Gnd"]);
    await expect(page.locator(".part-value").nth(1)).toHaveText("4.7 kΩ");
    await expect(page.locator(".react-flow__edge")).toHaveCount(4);
    await expect(page.locator(".cs-doc-title-btn")).toHaveText("rc");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".part-ref", { hasText: "L1" })).toBeVisible();
  });

  test("a circuit Arc cannot fully draw says what is missing and stays marked", async ({ page }) => {
    await page.getByTestId("circuit-import-file").setInputFiles(sample("amplifier.cir"));
    const dialog = page.getByTestId("circuit-import");
    await expect(dialog).toContainText("Line 9 Q1 is a bipolar transistor");
    await expect(dialog.getByRole("button", { name: "Run the original file" })).toBeEnabled();
    await expect(page.locator(".part-ref", { hasText: "L1" })).toBeVisible();
    await dialog.getByRole("button", { name: "Open the drawing anyway" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".cs-doc-title-btn")).toHaveText("amplifier (incomplete drawing)");
    await expect(page.locator(".part-ref", { hasText: "VIN" })).toBeVisible();
  });

  test("an unusable file gets a plain message and leaves the circuit alone", async ({ page }) => {
    await page
      .getByTestId("circuit-import-file")
      .setInputFiles({ name: "notes.cir", mimeType: "", buffer: Buffer.from("just words\n") });
    await expect(page.getByRole("alert")).toHaveText("There are no parts in this file.");
    await page.keyboard.press("Escape");
    await expect(page.locator(".part-ref", { hasText: "L1" })).toBeVisible();
  });
});
