// Signals workspaces on the shared kernel store: undo/redo (incl. an agent's change), recent changes,
// notes, export and a second workspace. Run with the UI server started from the repo root:
// STUDIO_BASE=http://127.0.0.1:8798 npx playwright test -c e2e/playwright.config.ts signals-workspace
import { expect, test, type Page } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

function mcp(tool: string, args: object) {
  return import("node:child_process").then(({ execFileSync }) => {
    const code = [
      "import json, sys",
      "from electrical_engineer.studio_kernel import registry",
      "out = registry.call_tool(sys.argv[1], json.loads(sys.argv[2]))",
      "assert out['ok'], out",
      "print(json.dumps(out, default=str))",
    ].join("\n");
    return JSON.parse(execFileSync("uv", ["run", "python", "-c", code, tool, JSON.stringify(args)], { cwd: "..", stdio: "pipe" }).toString());
  });
}

async function open(page: Page, query = "") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/?view=studio&tab=signals&sv=sampling${query}`);
  await expect(page.getByLabel("Tone frequency f value")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export" })).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await request.post(`${BASE}/api/signals/reset`, { data: {} });
});

test("undo and redo step through the student's and the agent's changes", async ({ page }) => {
  await open(page);
  const f = page.getByLabel("Tone frequency f value");
  const fs = page.getByLabel("Sampling rate fₛ value");
  await f.fill("7");
  await f.press("Enter");
  await expect.poll(async () => (await (await page.request.get(`${BASE}/api/signals/state`)).json()).views.sampling.f).toBe(7);

  await mcp("signals_studio_set", { view: "sampling", params: { fs: 25 } });
  await expect(fs).toHaveValue("25", { timeout: 10_000 });
  await expect(page.locator(".ss-agent-note")).toContainText("Agent set sampling rate in Sampling");
  await page.locator(".ss-recent summary").click();
  await expect(page.getByTestId("signals-recent").locator("li").first()).toContainText("Agent set sampling rate");

  await page.getByRole("button", { name: "Undo" }).click(); // the agent's change
  await expect(fs).toHaveValue("4");
  await expect(f).toHaveValue("7");
  await page.locator("body").click({ position: { x: 600, y: 400 } });
  await page.keyboard.press("Control+z"); // the student's change
  await expect(f).toHaveValue("3");
  await page.keyboard.press("Control+Shift+z");
  await expect(f).toHaveValue("7");
  await expect(page.getByRole("button", { name: "Redo" })).toBeEnabled();
});

test("export gives the readouts and files; notes stay with the view", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Export" }).click();
  const files = page.getByTestId("signals-export-files");
  await expect(files.getByRole("link", { name: "sampling.readouts.json" })).toBeVisible();
  const href = await files.getByRole("link", { name: "sampling.readouts.json" }).getAttribute("href");
  const body = await (await page.request.get(`${BASE}${href}`)).json();
  expect(body.readouts.map((r: { id: string }) => r.id)).toContain("alias");

  await page.getByLabel("Add a note").fill("Compare with problem 3");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("signals-notes")).toContainText("Compare with problem 3");
  await mcp("signals_studio_add_note", { text: "Agent: try fs = 8", view: "sampling" });
  await page.reload();
  await expect(page.getByTestId("signals-notes")).toContainText("Agent: try fs = 8");
});

test("a second workspace keeps its own values", async ({ page }) => {
  await mcp("signals_studio_open_workspace", { workspace: "e2e-lab", title: "E2E lab" });
  await mcp("signals_studio_set", { workspace: "e2e-lab", view: "sampling", params: { f: 9 } });
  await open(page, "&sw=e2e-lab");
  await expect(page.getByLabel("Tone frequency f value")).toHaveValue("9");
  await expect(page.getByRole("combobox", { name: "Workspace" })).toHaveValue("e2e-lab");
  await page.getByRole("combobox", { name: "Workspace" }).selectOption("default");
  await expect(page).not.toHaveURL(/sw=/);
  await expect(page.getByLabel("Tone frequency f value")).toHaveValue("3");
});
