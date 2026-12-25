// Every view's defaults and every worked example in it: the readouts the browser computes (JavaScript,
// posted to /api/signals/results) must match the ones agents get from the server
// (src/electrical_engineer/signals_studio/compute.py). Python is the source of truth for agents; the
// browser's copy is for live dragging, and this test keeps the two in step.
import { test, expect, Page, Request } from "@playwright/test";
import { execFileSync } from "node:child_process";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

type Readout = { id: string; value: unknown; status: string };
type Case = { view: string; example: string; params: Record<string, unknown>; readouts: Readout[] };

/** The server's readouts for each view's defaults and every example on top of them (what a reset + load gives). */
function serverCases(): Case[] {
  const code = [
    "import json",
    "from electrical_engineer.signals_studio import compute",
    "from electrical_engineer.signals_studio.check import jsonable",
    "from electrical_engineer.signals_studio.schema import DEFAULTS, EXAMPLES, validate_patch",
    "out = []",
    "for view, examples in EXAMPLES.items():",
    "    for key, ex in [('defaults', {'params': {}}), *examples.items()]:",
    "        params = validate_patch(view, dict(DEFAULTS[view]), ex['params'])[0] if ex['params'] else dict(DEFAULTS[view])",
    "        rs = [{'id': r['id'], 'value': jsonable(r['value']), 'status': r['status']} for r in compute.readouts(view, params)]",
    "        out.append({'view': view, 'example': key, 'params': ex['params'], 'readouts': rs})",
    "print(json.dumps(out))",
  ].join("\n");
  return JSON.parse(execFileSync("uv", ["run", "python", "-c", code], { cwd: "..", encoding: "utf8", maxBuffer: 1 << 26 }));
}

function close(a: unknown, b: unknown, path: string): string | null {
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || a.length !== b.length) return `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
    for (let i = 0; i < b.length; i++) {
      const bad = close(a[i], b[i], `${path}[${i}]`);
      if (bad) return bad;
    }
    return null;
  }
  if (typeof b === "number" && typeof a === "number") {
    return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)) ? null : `${path}: browser ${a}, server ${b}`;
  }
  // NaN / Infinity reach the server as null; the browser's JSON.stringify sends null too.
  return a === b ? null : `${path}: browser ${JSON.stringify(a)}, server ${JSON.stringify(b)}`;
}

async function browserReadouts(page: Page, view: string, revision: number): Promise<Readout[]> {
  const req: Request = await page.waitForRequest(
    (r) => {
      if (!r.url().endsWith("/api/signals/results") || r.method() !== "POST") return false;
      const body = r.postDataJSON();
      return body?.view === view && body?.revision >= revision;
    },
    { timeout: 30_000 },
  );
  return req.postDataJSON().readouts;
}

const CASES = serverCases();
// Readouts only the server gives: the browser shows Laplace stability as a badge, not a readout.
const SERVER_ONLY = new Set(["laplace/stability"]);
const TAB: Record<string, string> = {
  convolution: "Convolution",
  series: "Fourier series",
  transform: "Fourier transform",
  laplace: "Laplace / s-plane",
  sampling: "Sampling",
  filters: "Filters",
  discrete: "Discrete-time",
  lti: "LTI system",
};

test("browser and server readouts agree on every example", async ({ page, request }) => {
  test.setTimeout(CASES.length * 20_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await request.post(`${BASE}/api/signals/reset`, { data: {} });
  await page.goto(`${BASE}/?view=studio&tab=signals`);
  await expect(page.getByTestId("signals-studio")).toBeVisible({ timeout: 60_000 });

  const problems: string[] = [];
  for (const c of CASES) {
    await page.getByRole("tab", { name: TAB[c.view], exact: true }).click();
    const reset = await request.post(`${BASE}/api/signals/reset`, { data: { view: c.view } });
    let { revision } = await reset.json();
    if (Object.keys(c.params).length) {
      const put = await request.put(`${BASE}/api/signals/state`, { data: { view: c.view, params: c.params, show: true } });
      expect(put.ok(), `${c.view}/${c.example}: ${await put.text()}`).toBeTruthy();
      ({ revision } = await put.json());
    }
    const got = await browserReadouts(page, c.view, revision);
    const byId = new Map(got.map((r) => [r.id, r]));
    const expected = c.readouts.filter((r) => !SERVER_ONLY.has(`${c.view}/${r.id}`));
    for (const want of expected) {
      const mine = byId.get(want.id);
      const where = `${c.view}/${c.example}/${want.id}`;
      if (!mine) {
        problems.push(`${where}: missing in the browser`);
        continue;
      }
      const bad = close(mine.value, want.value, where);
      if (bad) problems.push(bad);
      if (mine.status !== want.status) problems.push(`${where}: browser ${mine.status}, server ${want.status}`);
    }
    if (got.length !== expected.length) problems.push(`${c.view}/${c.example}: ${got.length} browser readouts, ${expected.length} on the server`);
  }
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});
