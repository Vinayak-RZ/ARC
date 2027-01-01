import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Workspaces against a real server in desktop mode, a real folder and a real PDF. Only the native
 * folder picker is replaced. Needs `electrical-engineer` on PATH, or ARC_SERVER set to it.
 */
const PORT = Number(process.env.ARC_WS_PORT || 8791);
const BASE = `http://127.0.0.1:${PORT}`;
const TOKEN = "e2e-token";
const PASSAGE = "A 24 V source drives a 6 ohm resistor. Find the current.";

/** Page 1 has text. Page 2 is only drawn shapes, like a scan. */
function makePdf(): Buffer {
  const page = (contents: number) =>
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 400] /Contents ${contents} 0 R /Resources << /Font << /F1 7 0 R >> >> >>`;
  const stream = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    page(5),
    page(6),
    stream(`BT /F1 14 Tf 40 340 Td (${PASSAGE}) Tj 0 -60 Td (Unrelated line about history.) Tj ET`),
    stream("4 w 60 300 m 200 300 l 200 200 l 60 200 l h S"),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const at = objects.map((body, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return start;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

let base: string;
let folder: string;
let pdf: string;
let server: ChildProcess;

async function startServer() {
  server = spawn(process.env.ARC_SERVER || "electrical-engineer", ["ui"], {
    cwd: join(base, "app"),
    env: {
      ...process.env,
      HOME: join(base, "home"),
      USERPROFILE: join(base, "home"),
      EE_UI_PORT: String(PORT),
      EE_NO_BROWSER: "1",
      EE_NO_SEED: "1",
      ARC_DESKTOP_TOKEN: TOKEN,
    },
    stdio: ["pipe", "ignore", "inherit"],
  });
  await expect
    .poll(() => fetch(`${BASE}/api/health`).then((r) => r.ok, () => false), { timeout: 60_000 })
    .toBe(true);
}

/** Closing stdin is how the desktop shell stops the server. */
async function stopServer() {
  const gone = new Promise((resolve) => server.once("exit", resolve));
  server.stdin!.end();
  await gone;
}

async function openDesktop(page: Page) {
  await page.addInitScript(
    ([token, picked]) => {
      (window as any).__ARC_DESKTOP__ = { token };
      (window as any).__TAURI__ = { core: { invoke: async (cmd: string) => (cmd === "pick_folder" ? picked : null) } };
    },
    [TOKEN, folder],
  );
  await page.goto(BASE);
  await page.getByRole("button", { name: "Workspaces", exact: true }).first().click();
}

async function openPdf(page: Page) {
  await openDesktop(page);
  await page.getByRole("button", { name: "Open a folder" }).click();
  await page.getByRole("navigation", { name: "Files" }).getByText("lecture3.pdf", { exact: true }).click();
  // The first page waits for the PDF worker to start.
  await expect(page.locator('.ws-sheet[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
}

async function dragRegion(page: Page, from: [number, number], to: [number, number]) {
  await page.getByRole("button", { name: "Select a region" }).click();
  const layer = (await page.getByTestId("region-layer").boundingBox())!;
  await page.mouse.move(layer.x + layer.width * from[0], layer.y + layer.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(layer.x + layer.width * to[0], layer.y + layer.height * to[1], { steps: 5 });
  await page.mouse.up();
}

test.describe("Workspaces (desktop)", () => {
  test.beforeEach(async () => {
    base = mkdtempSync(join(tmpdir(), "arc-ws-"));
    folder = join(base, "EEN-201");
    pdf = join(folder, "week 1", "lecture3.pdf");
    for (const d of ["home", "app", "EEN-201/week 1"]) mkdirSync(join(base, d), { recursive: true });
    writeFileSync(pdf, makePdf());
    writeFileSync(join(folder, "notes.md"), "# Ohm's law notes\n");
    await startServer();
  });
  test.afterEach(async () => {
    if (server.exitCode === null) await stopServer();
    rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  });

  test("solves a selected passage, saves a sidecar and leaves the PDF alone", async ({ page }) => {
    const before = sha(pdf);
    await openPdf(page);
    await page.locator(".ws-text span", { hasText: "24 V source" }).click({ clickCount: 3 });
    await expect(page.getByTestId("passage")).toContainText(PASSAGE);

    const send = page.getByRole("complementary", { name: "Send to Arc" });
    await expect(send.getByLabel("Solve with")).toHaveValue("ohms-law");
    await expect(send.getByLabel("Voltage V (V)")).toHaveValue("24");
    await expect(send.getByLabel("Resistance R (Ω)")).toHaveValue("6");
    await expect(send.getByRole("button", { name: "Solve this" })).toBeDisabled();
    await send.getByLabel("I have the right to use this file.").check();
    await send.getByRole("button", { name: "Solve this" }).click();

    const results = page.getByRole("region", { name: "Results for this PDF" });
    await expect(results.getByText("Current: 4 A")).toBeVisible();
    await expect(results.getByText("Verified", { exact: true })).toBeVisible();

    // "Check this step": a wrong hand answer is called out.
    await send.getByLabel(/Check your answer/).fill("5");
    await send.getByRole("button", { name: "Check this step" }).click();
    await expect(results.getByText("Your answer 5: It does not agree.")).toBeVisible({ timeout: 20_000 }); // solved on the server, cold

    const sidecar = JSON.parse(readFileSync(`${pdf}.arc.json`, "utf-8"));
    expect(sidecar.entries).toHaveLength(2);
    expect(sidecar.entries[0].selection.text).toContain(PASSAGE);
    expect(existsSync(join(folder, sidecar.entries[0].run, "result.md"))).toBe(true);
    expect(sha(pdf)).toBe(before);
    expect(readdirSync(join(folder, "week 1")).sort()).toEqual(["lecture3.pdf", "lecture3.pdf.arc.json"]);
    // The saved results show up in the file list by themselves.
    await expect(page.getByRole("button", { name: /^Arc results 3$/ })).toBeVisible({ timeout: 6000 });
  });

  test("a region works for text and for a page with none", async ({ page }) => {
    await openPdf(page);
    await dragRegion(page, [0.05, 0.1], [0.95, 0.2]);
    await expect(page.getByTestId("passage")).toHaveText(PASSAGE);

    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.locator('.ws-sheet[data-ready="2"]')).toBeVisible();
    await page.getByRole("button", { name: "Select a region" }).click(); // off; dragRegion turns it on again
    await dragRegion(page, [0.05, 0.15], [0.5, 0.6]);
    const send = page.getByRole("complementary", { name: "Send to Arc" });
    await expect(send.getByText(/No text in this region/)).toBeVisible();
    await expect(send.getByAltText("Selected region")).toBeVisible();
    await send.getByLabel("Solve with").selectOption("studio-thevenin");
    await send.getByLabel("Source Vin (V)").fill("24");
    await send.getByLabel("R1 (Ω)", { exact: true }).fill("1k");
    await send.getByLabel("R2 (Ω)", { exact: true }).fill("3k");
    await send.getByLabel("I have the right to use this file.").check();
    await send.getByRole("button", { name: "Solve this" }).click();
    const results = page.getByRole("region", { name: "Results for this PDF" });
    await expect(results.getByText("Vth: 18 V")).toBeVisible();
    await expect(results.getByText("Unchecked", { exact: true })).toBeVisible();
    const [entry] = JSON.parse(readFileSync(`${pdf}.arc.json`, "utf-8")).entries;
    expect(entry.selection.page).toBe(2);
    expect(readFileSync(join(folder, entry.selection.image)).subarray(1, 4).toString()).toBe("PNG");

    await results.getByRole("button", { name: "Open in studio" }).click();
    await expect(page).toHaveURL(/tab=circuit/);
    await expect(page.getByLabel("Supply", { exact: true })).toHaveValue("24");
    await expect(page.getByLabel("Top resistor", { exact: true })).toHaveValue("1000");
    await expect(page.getByLabel("Bottom resistor", { exact: true })).toHaveValue("3000");
    await expect(page.getByRole("region", { name: "Result" }).getByText("18 V", { exact: true })).toBeVisible();
    // Going back finds the same PDF still open.
    await page.getByRole("button", { name: "Workspaces", exact: true }).first().click();
    await expect(page.locator('.ws-sheet[data-ready="2"]')).toBeVisible();
  });

  test("reopens after a restart and follows changes made outside Arc", async ({ page }) => {
    await openPdf(page);
    const files = page.getByRole("navigation", { name: "Files" });
    writeFileSync(join(folder, "new-notes.txt"), "written by another app");
    await expect(files.getByText("new-notes.txt")).toBeVisible({ timeout: 6000 });
    await files.getByText("new-notes.txt").click();
    await expect(page.getByLabel("new-notes.txt")).toHaveText("written by another app");
    appendFileSync(join(folder, "new-notes.txt"), ", twice");
    await expect(page.getByLabel("new-notes.txt")).toHaveText("written by another app, twice", { timeout: 6000 });
    rmSync(join(folder, "new-notes.txt"));
    await expect(files.getByText("new-notes.txt")).toBeHidden({ timeout: 6000 });

    await stopServer();
    await startServer();
    await page.reload();
    await page.getByRole("button", { name: "Workspaces", exact: true }).first().click();
    await page.getByRole("region", { name: "Recent workspaces" }).getByText("EEN-201", { exact: true }).click();
    await expect(files.getByText("lecture3.pdf", { exact: true })).toBeVisible();
    await expect(files.getByText("notes.md")).toBeVisible();
  });

  test("pages, zooms and has no accessibility violations", async ({ page }) => {
    await openPdf(page);
    const sheet = page.locator(".ws-sheet");
    const width = (await sheet.boundingBox())!.width;
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(async () => (await sheet.boundingBox())!.width).toBeGreaterThan(width);
    await page.getByRole("textbox", { name: "Page" }).fill("2");
    await page.getByRole("textbox", { name: "Page" }).press("Enter");
    await expect(page.locator('.ws-sheet[data-ready="2"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
    await page.getByRole("button", { name: "Previous page" }).click();
    await page.locator(".ws-text span", { hasText: "24 V source" }).click({ clickCount: 3 });
    await expect(page.getByLabel("Voltage V (V)")).toHaveValue("24");
    const { violations } = await new AxeBuilder({ page }).include(".workspaces-page").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  });

  test("a plain browser has no Workspaces, even on the same server", async ({ page }) => {
    await page.goto(`${BASE}/?view=workspaces`);
    await expect(page.getByRole("heading", { name: "Electrical engineering you can touch." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Workspaces", exact: true })).toHaveCount(0);
    expect((await page.request.get(`${BASE}/api/workspaces`)).status()).toBe(403);
  });
});
