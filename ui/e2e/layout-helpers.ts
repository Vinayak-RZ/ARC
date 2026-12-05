import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import type { Page } from "@playwright/test";

/** Circuit Studio v2 layout: toolbar above canvas, inspector right, dock below, no overlaps. */
export async function circuitLayoutProblem(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const app = document.querySelector(".cs-studio-v2.studio-circuit-app");
    const toolbar = document.querySelector(".cs-studio-v2 .cs-toolbar");
    const canvasEl = document.querySelector(".cs-studio-v2 .studio-circuit-canvas");
    const inspector = document.querySelector(".cs-studio-v2 .studio-circuit-inspector");
    const resultsEl = document.querySelector(".cs-studio-v2 .studio-circuit-results");
    if (!app || !toolbar || !canvasEl || !inspector || !resultsEl) return "missing regions";

    const t = toolbar.getBoundingClientRect();
    const c = canvasEl.getBoundingClientRect();
    const i = inspector.getBoundingClientRect();
    const r = resultsEl.getBoundingClientRect();

    if (c.height < 160) return `canvas height ${c.height} < 160`;
    if (r.height < 380) return `dock height ${r.height} < 380`;
    if (t.bottom > c.top + 4) return "toolbar not above canvas";
    if (Math.abs(i.width - 296) > 24) return `inspector width ${i.width} != 296`;
    if (i.left < c.right - 8) return "inspector not right of canvas";
    if (i.top > t.top + 8) return "inspector top not aligned with toolbar";
    if (r.top < Math.max(c.bottom, i.bottom) - 12) return "dock overlaps upper band";
    if (r.left > c.left + 40) return "dock not full width under canvas";

    const wrap = canvasEl.getBoundingClientRect();
    const nodes = [...document.querySelectorAll(".cs-studio-v2 .react-flow__node")];
    for (const node of nodes) {
      const b = node.getBoundingClientRect();
      if (b.top < wrap.top - 2 || b.bottom > wrap.bottom + 2 || b.left < wrap.left - 2 || b.right > wrap.right + 2) {
        return "node outside canvas";
      }
    }
    return null;
  });
}

export async function svgAxisOverlapProblem(page: Page, root: string): Promise<string | null> {
  return page.evaluate((sel) => {
    const rootEl = document.querySelector(sel);
    if (!rootEl) return "missing plot root";
    const texts = [...rootEl.querySelectorAll("svg text")];
    const rects = texts.map((el) => {
      const b = (el as SVGTextElement).getBBox();
      return { t: (el.textContent || "").trim(), ...b };
    });
    const isAxisTitle = (r: { t: string }) => r.t.includes("(") && r.t.length > 3;
    const isTickLabel = (r: { t: string }) => /^-?[\d.]/.test(r.t) && r.t.length <= 8;
    for (const a of rects) {
      if (!isAxisTitle(a)) continue;
      for (const b of rects) {
        if (a === b || !isTickLabel(b)) continue;
        const overlap =
          a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
        if (overlap) return `${a.t} overlaps tick ${b.t}`;
      }
    }
    return null;
  }, root);
}

export async function prepareTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("arc-theme", t);
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
}

export async function reinforceTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((t) => {
    try {
      localStorage.setItem("arc-theme", t);
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
}

/** Luminance of circuit canvas CSS background (0–1). Dark should be well below 0.2. */
export async function circuitCanvasLuminance(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.querySelector(".studio-circuit-app .studio-circuit-canvas");
    if (!el) return 1;
    const bg = getComputedStyle(el).backgroundColor;
    const m = bg.match(/[\d.]+/g);
    if (!m || m.length < 3) return 1;
    const [r, g, b] = m.map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  });
}

/** Sample PNG pixels in the circuit canvas band; fail if average RGB looks like light theme (#fafaf9). */
export function assertDarkPngCanvasNotLight(pngPath: string) {
  const png = PNG.sync.read(readFileSync(pngPath));
  const { width: w, height: h, data } = png;
  const pts: [number, number][] = [
    [Math.floor(w * 0.26), Math.floor(h * 0.22)],
    [Math.floor(w * 0.42), Math.floor(h * 0.32)],
    [Math.floor(w * 0.3), Math.floor(h * 0.38)],
  ];
  let sum = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * 4;
    sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
  }
  const avg = sum / pts.length;
  if (avg >= 95) {
    throw new Error(`dark capture looks light (avg rgb ${avg.toFixed(1)})`);
  }
}
