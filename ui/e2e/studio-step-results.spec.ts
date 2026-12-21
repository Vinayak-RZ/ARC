import { test, expect } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function studioUrl(request: import("@playwright/test").APIRequestContext) {
  if (process.env.STUDIO_URL) return process.env.STUDIO_URL;
  const res = await request.post(`${BASE}/api/control-studio/sessions`, {
    data: { title: "E2E step chart", golden: "pid_dc_motor" },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return `${BASE}/?view=studio&session=${body.session_id}`;
}

test("Control Studio step chart visible and block labels not clipped", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${await studioUrl(request)}&tab=control`);
  await page.locator(".studio-results").waitFor();
  await page.locator(".cs-simulate-btn").click();
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120000 });
  const stage = page.locator(".studio-results-stage.is-step");
  const plot = page.locator(".studio-results-stage.is-step .studio-step-svg");
  const plotBox = await plot.boundingBox();
  expect(plotBox?.height ?? 0).toBeGreaterThan(80);
  const stageBox = await stage.boundingBox();
  expect((stageBox?.height ?? 0) > 60).toBeTruthy();

  const clipped = await page.evaluate(() => {
    const sel = ".studio-block-body span, .plant-label, .studio-source span, .studio-block-kind";
    const nodes = document.querySelectorAll(sel);
    for (const node of nodes) {
      const el = node as HTMLElement;
      // KaTeX lays out with oversized inline struts; its formula is checked against the block box below.
      if (el.closest(".katex, .cs-tex")) continue;
      if (el.scrollHeight > el.clientHeight + 1) return el.textContent || "?";
    }
    for (const tex of document.querySelectorAll(".studio-block .cs-tex")) {
      const r = tex.getBoundingClientRect();
      const b = tex.closest(".studio-block")!.getBoundingClientRect();
      if (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) {
        return `formula outside block: ${tex.getAttribute("aria-label")}`;
      }
    }
    return null;
  });
  expect(clipped, `label clipped: ${clipped}`).toBeNull();
});
test("Control Studio help dialogs: block, results and step response", async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.goto(`${await studioUrl(request)}&tab=control`);
  await page.locator(".studio-results").waitFor();
  await page.locator(".cs-simulate-btn").click();
  await page.locator(".studio-results-stage.is-step .studio-step-svg").waitFor({ timeout: 120000 });

  const check = async (testId: string, heading: string, sentence: string) => {
    const help = page.getByTestId(testId);
    await expect(help).toBeVisible();
    const box = await help.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(31);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(31);
    await help.click();
    const dialog = page.getByRole("dialog", { name: heading });
    await expect(dialog.getByRole("heading", { name: heading })).toBeVisible();
    await expect(dialog).toContainText(sentence);
    expect(await dialog.locator(".hd-body").evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("help-dialog")).toHaveCount(0);
    await expect(help).toBeFocused();
  };

  await check("help-results", "Reading the results", "Any pole in the right half-plane means unstable");
  await check("help-step", "Step response", "Settling time (2%)");
  await page.locator(".react-flow__node").filter({ hasText: "PID" }).first().click();
  await check("help-block", "PID gains", "Removes steady error faster");
});
