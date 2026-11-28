/**
 * Capture a short ambient Arc mascot loop as a GIF for the README.
 * Requires UI on STUDIO_BASE and Pillow via `python -m pip` for assembly.
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "ui", "package.json"));
const { chromium } = require("playwright");

const OUT_DIR = path.join(ROOT, "assets", "brand");
const FRAMES = path.join(OUT_DIR, "_gif_frames");
const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";
const N = 24;
const INTERVAL_MS = 120;

fs.mkdirSync(FRAMES, { recursive: true });
for (const f of fs.readdirSync(FRAMES)) fs.unlinkSync(path.join(FRAMES, f));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 360, height: 360 }, deviceScaleFactor: 2 });
await page.goto(`${BASE}/?v=mascot-gif`, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector(".sidebar-head .arc-mascot", { timeout: 20000 });

// Enlarge the live sidebar mark for cleaner frames
await page.evaluate(() => {
  const el = document.querySelector(".sidebar-head .arc-mascot");
  if (!el) return;
  el.style.width = "220px";
  el.style.height = "220px";
  // Force cobalt (README mark must not inherit a pink/theme override)
  el.style.setProperty("--arc-mascot-body", "#2f6feb");
  el.style.setProperty("--ee-color-primary", "#2f6feb");
  document.body.style.background = "#fafaf9";
  // isolate: hide chrome
  document.querySelectorAll(".product-sidebar > *:not(.sidebar-head), .product-main, .skip").forEach((n) => {
    n.style.display = "none";
  });
  const head = document.querySelector(".sidebar-head");
  if (head) {
    head.style.cssText = "display:grid;place-items:center;width:360px;height:360px;margin:0;padding:0;border:0";
    [...head.children].forEach((c) => {
      if (!c.classList.contains("arc-mascot") && !c.classList.contains("brand-mascot")) c.style.display = "none";
    });
  }
  const side = document.querySelector(".product-sidebar");
  if (side) side.style.cssText = "width:360px;height:360px;padding:0;border:0;overflow:visible;background:#fafaf9";
});

await page.waitForTimeout(400);
for (let i = 0; i < N; i++) {
  await page.locator(".sidebar-head .arc-mascot").screenshot({
    path: path.join(FRAMES, `frame-${String(i).padStart(3, "0")}.png`),
    omitBackground: false,
  });
  await page.waitForTimeout(INTERVAL_MS);
}
await browser.close();

const py = `
from pathlib import Path
from PIL import Image
frames_dir = Path(r"${FRAMES.replace(/\\/g, "\\\\")}")
out = Path(r"${path.join(OUT_DIR, "arc-mascot.gif").replace(/\\/g, "\\\\")}")
files = sorted(frames_dir.glob("frame-*.png"))
imgs = []
for f in files:
    im = Image.open(f).convert("RGBA")
    # composite onto light canvas so GIF has no checkerboard
    bg = Image.new("RGBA", im.size, (250, 250, 248, 255))
    bg.alpha_composite(im)
    imgs.append(bg.convert("P", palette=Image.ADAPTIVE, colors=64))
imgs[0].save(out, save_all=True, append_images=imgs[1:], duration=120, loop=0, optimize=True)
print("wrote", out, out.stat().st_size)
`;
const r = spawnSync("python", ["-c", py], { encoding: "utf8" });
process.stdout.write(r.stdout || "");
process.stderr.write(r.stderr || "");
if (r.status !== 0) process.exit(r.status || 1);
