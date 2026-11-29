/** One-shot: photograph each studio workspace for the home cards. */
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OUT = path.resolve("public/studio-previews");

const TABS = [
  ["control", "control.png"],
  ["digital", "digital.png"],
  ["circuits", "circuits.png"],
  ["diagrams", "diagrams.png"],
  ["dcdc", "dcdc.png", true],
  ["rectifier", "rectifier.png", true],
  ["inverter", "inverter.png", true],
  ["machine", "machine.png", true],
  ["power", "power.png", true],
  ["signals", "signals.png", true],
  ["smith", "smith.png", true],
  ["bridge", "bridge.png", true],
  ["circuit", "circuit.png", true],
  ["timing", "timing.png", true],
  ["meter", "meter.png", true],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await page.addInitScript(() => {
  localStorage.setItem("arc-theme", "dark");
});
await mkdir(OUT, { recursive: true });

async function waitForFigure(page) {
  await page
    .waitForFunction(
      () => {
        const busy = [...document.querySelectorAll("button")].some((b) => /Simulating/i.test(b.textContent || ""));
        if (busy) return false;
        return Boolean(
          document.querySelector(".studio-mpl svg, .syllabus-figure svg, .syllabus-figure img, .se-diagram-view svg, .cs-plot svg, canvas"),
        );
      },
      { timeout: 12000 },
    )
    .catch(() => {});
  await page.waitForTimeout(400);
}

for (const [tab, file, simulate] of TABS) {
  await page.goto(`${BASE}/?view=studio&tab=${tab}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  if (simulate) {
    const btn = page.getByRole("button", { name: /^Simulate$/ }).first();
    if (await btn.count()) {
      await btn.click();
      await waitForFigure(page);
    }
  } else if (tab === "control" || tab === "digital") {
    await waitForFigure(page);
  }
  const pane = page.locator("#workspace");
  await pane.screenshot({ path: path.join(OUT, file) });
  console.log(file);
}

await browser.close();
