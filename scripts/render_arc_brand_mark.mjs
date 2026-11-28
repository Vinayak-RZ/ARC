/**
 * Render Arc brand mark from the live sidebar SVG (hex + antenna + eyes)
 * into favicon + README assets.
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "ui", "package.json"));
const { chromium } = require("playwright");

const OUT = path.join(ROOT, "assets", "brand");
const PUBLIC = path.join(ROOT, "ui", "public");
const DIST = path.join(ROOT, "ui", "dist");
const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PUBLIC, { recursive: true });

async function padToSquare(browser, pngPath, size, outPath) {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  });
  const b64 = fs.readFileSync(pngPath).toString("base64");
  // Extra top padding so the antenna ball never kisses the frame edge.
  const html = [
    "<!doctype html><html><body style='margin:0;background:transparent;",
    `width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;`,
    "padding:14% 12% 10%;box-sizing:border-box'>",
    `<img src="data:image/png;base64,${b64}" style="width:100%;height:100%;object-fit:contain" alt="" />`,
    "</body></html>",
  ].join("");
  await page.setContent(html, { waitUntil: "load" });
  await page.screenshot({ path: outPath, omitBackground: true });
  await page.close();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const sourcePng = path.join(OUT, "_arc-mark-source.png");

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${BASE}/?v=brand-extract`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForSelector(".sidebar-head .arc-mascot", { timeout: 20000 });
  await page.waitForTimeout(500);

  const svgHtml = await page.locator(".sidebar-head .arc-mascot").first().evaluate((el) => {
    const clone = el.cloneNode(true);
    clone.removeAttribute("class");
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", "512");
    clone.setAttribute("height", "512");
    const bake = (value) =>
      value
        .replace(/var\(--arc-mascot-body,\s*var\(--ee-color-primary,\s*#2f6feb\)\)/g, "#2f6feb")
        .replace(/var\(--ee-color-primary,\s*#2f6feb\)/g, "#2f6feb")
        .replace(/var\(--[^)]+\)/g, "#2f6feb");
    const walk = (node) => {
      if (node.nodeType === 1) {
        for (const attr of [...node.attributes]) {
          if (attr.value.includes("var(")) node.setAttribute(attr.name, bake(attr.value));
        }
        for (const child of node.childNodes) walk(child);
      }
    };
    walk(clone);
    return bake(clone.outerHTML);
  });
  await page.close();

  fs.writeFileSync(path.join(OUT, "arc-mark.svg"), svgHtml);
  console.log("extracted live SVG", svgHtml.length);

  const plate = await browser.newPage({ viewport: { width: 720, height: 720 }, deviceScaleFactor: 3 });
  const plateHtml = [
    "<!doctype html><html><body style='margin:0;background:transparent;",
    "width:720px;height:720px;display:grid;place-items:center'>",
    svgHtml,
    "</body></html>",
  ].join("");
  await plate.setContent(plateHtml, { waitUntil: "load" });
  await plate.locator("svg").screenshot({ path: sourcePng, omitBackground: true });
  await plate.close();

  const iconPath = path.join(OUT, "arc-icon.png");
  const readmePath = path.join(OUT, "arc-readme-mark.png");
  await padToSquare(browser, sourcePng, 512, iconPath);
  await padToSquare(browser, sourcePng, 640, readmePath);

  for (const dir of [PUBLIC, DIST]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(iconPath, path.join(dir, "arc-icon.png"));
  }

  // README lockup: keep a simple centered mark as the hero identity
  fs.copyFileSync(readmePath, path.join(OUT, "arc-lockup.png"));

  console.log("wrote", iconPath, fs.statSync(iconPath).size);
  console.log("wrote", readmePath, fs.statSync(readmePath).size);
  console.log("updated arc-lockup.png + favicon copies");
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
