/**
 * Capture Studio workspace / lab screenshots into ui/public/studio-previews/.
 * Requires UI on STUDIO_BASE (default http://127.0.0.1:8765).
 *
 *   node scripts/capture_studio_previews.mjs
 */
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "ui", "package.json"));
const { chromium } = require("playwright");

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";
const OUT = path.join(ROOT, "ui", "public", "studio-previews");

const SHOTS = [
  { name: "control.png", url: "/?view=studio&tab=control", wait: ".control-studio, .cs-app", settleMs: 2500 },
  { name: "digital.png", url: "/?view=studio&tab=digital", wait: ".digital-studio, [aria-label='Digital Studio toolbar']", settleMs: 2500 },
  { name: "circuits.png", url: "/?view=studio&tab=circuits", wait: ".studio-circuit-sandbox, .react-flow", settleMs: 1500 },
  { name: "diagrams.png", url: "/?view=studio&tab=diagrams", wait: ".studio-diagrams, .studio-workspace-pane", settleMs: 1000 },
  { name: "lab-rectifiers.png", url: "/?view=studio&tab=labs&lab=rectifier", wait: ".lab-shell", settleMs: 1200 },
  { name: "lab-converters.png", url: "/?view=studio&tab=labs&lab=converter", wait: ".lab-shell", settleMs: 1200 },
  { name: "lab-protection.png", url: "/?view=studio&tab=labs&lab=idmt", wait: ".lab-shell", settleMs: 1200 },
  { name: "lab-compensators.png", url: "/?view=studio&tab=labs&lab=lead", wait: ".lab-shell", settleMs: 1200 },
];

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  for (const shot of SHOTS) {
    await page.goto(`${BASE}${shot.url}`, { waitUntil: "networkidle", timeout: 60000 });
    try {
      await page.waitForSelector(shot.wait, { timeout: 20000 });
    } catch {
      /* still shoot whatever rendered */
    }
    await page.waitForTimeout(shot.settleMs);
    const pane = page.locator(".studio-workspace-pane").first();
    const target = (await pane.count()) ? pane : page.locator(".product-workspace").first();
    const buf = await target.screenshot({ type: "png" });
    const dest = path.join(OUT, shot.name);
    await writeFile(dest, buf);
    console.log("wrote", dest, buf.length);
  }

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
