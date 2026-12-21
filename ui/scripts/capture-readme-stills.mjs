/** Light-theme README stills. One-shot. */
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OUT = path.resolve("..", "docs", "assets", "readme");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.addInitScript(() => {
  localStorage.setItem("arc-theme", "light");
  document.documentElement.dataset.theme = "light";
});
await page.emulateMedia({ colorScheme: "light" });
await mkdir(OUT, { recursive: true });

async function shot(name) {
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, name) });
  console.log(name);
}

await page.goto(`${BASE}/?view=home`, { waitUntil: "networkidle" });
await shot("showcase-home-light.png");

await page.goto(`${BASE}/?view=studio&tab=control`, { waitUntil: "networkidle" });
await page.waitForSelector(".studio-results-stage svg, .se-waveform svg", { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(600);
await shot("showcase-control-light.png");

await page.goto(`${BASE}/?view=studio&tab=digital`, { waitUntil: "networkidle" });
await page.waitForSelector(".react-flow__node", { timeout: 12000 }).catch(() => {});
await shot("showcase-digital-light.png");

await page.goto(`${BASE}/?view=studio&tab=circuits`, { waitUntil: "networkidle" });
await page.addStyleTag({ content: ".studio-circuit-msg{display:none !important}" });
const rlc = page.getByRole("button", { name: "Series RLC" });
if (await rlc.count()) await rlc.click();
await page.waitForTimeout(500);
await shot("showcase-circuit-light.png");

await page.goto(`${BASE}/?view=studio&tab=dcdc`, { waitUntil: "networkidle" });
await page.waitForSelector(".se-waveform svg", { timeout: 12000 }).catch(() => {});
await shot("showcase-dcdc-light.png");

await page.goto(`${BASE}/?view=studio&tab=smith`, { waitUntil: "networkidle" });
await page.waitForSelector(".pe-diagram svg", { timeout: 12000 }).catch(() => {});
await shot("showcase-smith-light.png");

await page.goto(`${BASE}/?view=studio&tab=machine`, { waitUntil: "networkidle" });
await page.waitForSelector(".se-waveform svg", { timeout: 12000 }).catch(() => {});
await shot("showcase-machines-light.png");

const runs = await page.evaluate(async (base) => {
  const r = await fetch(`${base}/api/runs`);
  const d = await r.json();
  return (d.runs || []).slice(0, 8).map((row) => ({ id: row.id, title: row.title || "" }));
}, BASE);
console.log("runs", JSON.stringify(runs));
const problem = runs.find((row) => /rlc|series/i.test(row.title)) || runs[0];
if (problem) {
  await page.goto(`${BASE}/?problem=${problem.id}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await shot("showcase-problem-light.png");
  console.log("problem", problem.id, problem.title);
}

await browser.close();
