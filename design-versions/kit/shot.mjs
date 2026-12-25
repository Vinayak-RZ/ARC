// node shot.mjs <page.html relative to the folder above> <name> [width=1366] [height=850] [scrollY=0]
// Saves ../_shots/<name>.png, prints page errors and sideways overflow. One browser at a time (lock), always closed.
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = createRequire(new URL("../../ui/package.json", import.meta.url))("@playwright/test");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."); const [page, name, w = 1366, h = 850, y = 0] = process.argv.slice(2); const lock = path.join(root, "_shots", ".lock");
for (let i = 0; i < 80; i++) { try { fs.mkdirSync(lock); break; } catch { try { if (Date.now() - fs.statSync(lock).mtimeMs > 40000) fs.rmdirSync(lock); } catch {} await new Promise((r) => setTimeout(r, 700)); } }
let b; try { b = await chromium.launch({ channel: "msedge" }); const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on("pageerror", (e) => console.log("PAGE ERROR", e.message)); p.on("requestfailed", (r) => console.log("MISSING", r.url()));
  await p.goto(pathToFileURL(path.join(root, page)).href); await p.waitForTimeout(1800); if (+y) { await p.evaluate((v) => window.scrollTo(0, v), +y); await p.waitForTimeout(600); }
  await p.screenshot({ path: path.join(root, "_shots", name + ".png") }); console.log("overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), "height", await p.evaluate(() => document.documentElement.scrollHeight)); }
finally { try { await Promise.race([b?.close(), new Promise((r) => setTimeout(r, 4000))]); } catch {} try { fs.rmdirSync(lock); } catch {} process.exit(0); }
