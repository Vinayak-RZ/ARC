import { test, expect, type Page } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

async function solve(page: Page, solver: string, inputs: Record<string, unknown>) {
  const res = await page.request.post(`${BASE}/api/solve/save`, { data: { solver, inputs } });
  expect(res.ok()).toBe(true);
  await page.goto(`${BASE}/?problem=${(await res.json()).run_id}`);
}
const LOADED = { timeout: 30_000 }; // the tabs follow once the run has loaded
const tabs = (page: Page) => page.locator(".problem-tabs [role=tab]");

test("a bridge is drawn whole, with its values, the unknown and a curve", async ({ page }) => {
  await solve(page, "bridge_balance", { bridge: "wheatstone", r1: 100, r2: 1000, r3: 235 });
  await expect(tabs(page)).toHaveText(["Work", "Figures", "Diagram", "Activity"], LOADED);
  await page.getByRole("tab", { name: "Diagram" }).click();
  const drawing = page.locator("svg.se-schematic");
  for (const text of ["R1 = 100 Ω", "R2 = 1 kΩ", "R3 = 235 Ω", "Rx = ?", "Detector"]) await expect(drawing.getByText(text, { exact: true })).toBeVisible();
  // Every wire on the screen starts and ends on the outline of the part it names.
  const loose = await drawing.evaluate((svg: SVGSVGElement) => {
    const ends = (el: SVGPathElement) => [el.getPointAtLength(0), el.getPointAtLength(el.getTotalLength())];
    const reach = (id: string, p: DOMPoint) =>
      [...svg.querySelectorAll<SVGPathElement>(`[data-part="${id}"] path`)].some((line) => {
        const m = svg.getScreenCTM()!.inverse().multiply(line.getScreenCTM()!);
        for (let at = 0; at <= line.getTotalLength(); at += 1) {
          const q = line.getPointAtLength(at).matrixTransform(m);
          if (Math.hypot(q.x - p.x, q.y - p.y) < 1.5) return true;
        }
        return false;
      });
    return [...svg.querySelectorAll<SVGPathElement>(".se-wires path")].flatMap((wire) => {
      const [a, b] = ends(wire);
      const [from, to] = [wire.dataset.from!, wire.dataset.to!];
      return [!reach(from.split(".")[0], a) && from, !reach(to.split(".")[0], b) && to].filter(Boolean);
    });
  });
  expect(loose).toEqual([]);
  await expect(page.locator(".palette")).toHaveCount(0);
  await page.getByRole("tab", { name: "Figures" }).click();
  await expect(page.getByRole("img", { name: /Detector voltage as Rx changes/ })).toBeVisible();
});

test("a problem without a figure or a drawing does not offer the tab", async ({ page }) => {
  await solve(page, "opamp_config", { config: "inverting", vin: [0.5], rf: 10000, r1: 1000 });
  await expect(tabs(page)).toHaveText(["Work", "Diagram", "Activity"], LOADED);
  await solve(page, "resonance", { config: "series", r: 10, l: 0.01, c: 1e-6 });
  await expect(tabs(page)).toHaveText(["Work", "Figures", "Activity"], LOADED);
  await solve(page, "routh_hurwitz", { coeffs: [1, 2, 3, 10] });
  await expect(tabs(page)).toHaveText(["Work", "Activity"], LOADED);
});
