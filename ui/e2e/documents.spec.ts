import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Library > Your documents against a real server. Needs `electrical-engineer` on PATH, or ARC_SERVER. */
const PORT = Number(process.env.ARC_DOCS_PORT || 8796);
const BASE = `http://127.0.0.1:${PORT}`;
const NOTES = "Active filters\n\nThe cutoff is ω = 1/RC with C = 4.7 μF. The gain is −R2/R1.\n";

let base: string;
let server: ChildProcess;

test.beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), "arc-docs-"));
  mkdirSync(join(base, "app"));
  server = spawn(process.env.ARC_SERVER || "electrical-engineer", ["ui"], {
    cwd: join(base, "app"),
    env: { ...process.env, HOME: base, USERPROFILE: base, EE_UI_PORT: String(PORT), EE_NO_BROWSER: "1", EE_NO_SEED: "1" },
    stdio: "ignore",
  });
  await expect(async () => expect((await fetch(`${BASE}/api/health`)).ok).toBe(true)).toPass({ timeout: 60_000 });
});

test.afterAll(async () => {
  const gone = new Promise((done) => server.once("exit", done));
  server.kill();
  await gone;
  try {
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    // Windows can hold a stopped server's folder for a while. It is in the temp folder.
  }
});

test("add notes with symbols, search inside them, and refuse what cannot be added", async ({ page }) => {
  await page.goto(`${BASE}/?view=library`);
  await page.getByRole("tab", { name: "Your documents" }).click();
  await expect(page.getByText("Drop your notes, tutorials or textbooks here")).toBeVisible();

  await page.getByLabel("Choose documents").setInputFiles([
    { name: "Active_filters.md", mimeType: "text/markdown", buffer: Buffer.from(NOTES) },
    { name: "slides.pptx", mimeType: "application/octet-stream", buffer: Buffer.from("x") },
  ]);
  const dialog = page.getByRole("dialog", { name: "Add documents" });
  await expect(dialog.getByText("Use a PDF, Markdown or text file.")).toBeVisible();
  const add = dialog.getByRole("button", { name: "Add 1 document" });
  await expect(add).toBeDisabled();
  await dialog.getByLabel("Subject").selectOption("electronics");
  await expect(add).toBeDisabled();
  await dialog.getByLabel(/I have the right/).check();
  expect((await new AxeBuilder({ page }).include(".doc-dialog").analyze()).violations).toEqual([]);
  await add.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Added Active filters.");
  await expect(page.getByRole("listitem").filter({ hasText: "Active filters" })).toContainText("Electronics · MD");

  const search = page.getByRole("searchbox", { name: "Search inside your documents" });
  await search.fill("cutoff");
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "1 passage for “cutoff”" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "4.7 μF" }).locator("mark")).toHaveText("cutoff");
  expect((await new AxeBuilder({ page }).include(".library").analyze()).violations).toEqual([]);

  await search.fill("transformer");
  await search.press("Enter");
  await expect(page.getByText("Nothing found for “transformer”")).toBeVisible();
  await page.getByRole("button", { name: "Back to documents" }).click();

  await page.getByLabel("Choose documents").setInputFiles([
    { name: "Active_filters.md", mimeType: "text/markdown", buffer: Buffer.from(NOTES) },
  ]);
  await expect(dialog.getByText("Already in your documents.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("files dropped on the page open the same form", async ({ page }) => {
  await page.goto(`${BASE}/?view=library`);
  await page.getByRole("tab", { name: "Your documents" }).click();
  const data = await page.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(new File(["Ohm's law"], "ohm.txt", { type: "text/plain" }));
    return d;
  });
  await page.locator(".library-documents").dispatchEvent("drop", { dataTransfer: data });
  await expect(page.getByRole("dialog", { name: "Add documents" }).getByText("ohm.txt")).toBeVisible();
});
