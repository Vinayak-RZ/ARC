import { test, expect } from "@playwright/test";
import { circuitLayoutProblem, prepareTheme, reinforceTheme, svgAxisOverlapProblem } from "./layout-helpers.js";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Circuit sandbox", () => {
  test("results help dialog explains the measured values; Esc closes it and focus returns", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1536, height: 864 });
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "V1" }).waitFor();
    const help = page.getByTestId("help-circuit-results");
    await expect(help).toBeVisible();
    const box = await help.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(31);
    await help.click();
    const dialog = page.getByRole("dialog", { name: "Reading the circuit results" });
    await expect(dialog.getByRole("heading", { name: "Reading the circuit results" })).toBeVisible();
    await expect(dialog).toContainText("Settling time (2%)");
    expect(await dialog.locator(".hd-body").evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("help-dialog")).toHaveCount(0);
    await expect(help).toBeFocused();
  });

  test("Series RLC simulate reports Vc,peak near 11.630 V with unit", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareTheme(page, "light");
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await reinforceTheme(page, "light");
    await page.evaluate(() => {
      localStorage.removeItem("arc-circuit-sandbox-v1");
      localStorage.removeItem("arc-circuit-sandbox-v1:meta");
    });
    await page.reload();
    await reinforceTheme(page, "light");
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "V1" }).waitFor();
    const simBtn = page.getByTestId("run-simulation");
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/circuit-sandbox/simulate") && r.status() === 200),
      simBtn.click(),
    ]);
    await expect(page.locator(".studio-circuit-results .se-waveform")).toBeVisible({ timeout: 30000 });
    const peak = page.getByTestId("measured-vc-peak");
    await expect(peak).toBeVisible();
    const peakText = await peak.innerText();
    const m = peakText.match(/([\d.]+)\s*V/);
    expect(m).toBeTruthy();
    const v = parseFloat(m![1]);
    expect(Number.isFinite(v)).toBeTruthy();
    expect(Math.abs(v - 11.63) / 11.63).toBeLessThan(0.005);
    await expect(page.getByTestId("measured-t-peak")).toContainText("3.628");
    await expect(page.locator(".cs-unverified-pill")).toContainText("Unchecked");
    expect(await circuitLayoutProblem(page)).toBeNull();
    expect(await svgAxisOverlapProblem(page, ".studio-circuit-results .se-waveform")).toBeNull();
  });

  test("Add component then undo/redo restores graph", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareTheme(page, "light");
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await reinforceTheme(page, "light");
    await page.evaluate(() => {
      localStorage.removeItem("arc-circuit-sandbox-v1");
      localStorage.removeItem("arc-circuit-sandbox-v1:meta");
    });
    await page.reload();
    await reinforceTheme(page, "light");
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "R1" }).waitFor();
    const before = await page.locator(".react-flow__node").count();

    await page.getByRole("button", { name: "Add component" }).click();
    await page.getByRole("menuitem", { name: "Resistor" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(before + 1);
    await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(before);
    await expect(page.getByRole("button", { name: "Redo" })).toBeEnabled();

    await page.getByRole("button", { name: "Redo" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(before + 1);

    // The results dock stays one bar until the first run; opening a tab gives it room.
    const dock = page.locator(".cs-studio-v2 .studio-circuit-results");
    expect(await dock.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(60);
    await page.getByRole("tab", { name: "Waveforms" }).click();
    await expect.poll(() => dock.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(240);
  });
});

test.describe("Circuit results dock, simulator reply mocked", () => {
  const RESULT = {
    ok: true,
    engine: "ltspice",
    problem: { v_step: 10 },
    result: {},
    cir: "* arc.circuit.v1\nR1 1 2 10\n.end\n",
    t_end_ms: 20,
    traces: [
      { id: "vc", label: "V(c)", kind: "voltage", unit: "V", defaultVisible: true, points: [[0, 0], [3.6, 11.63], [20, 10]] },
    ],
    measurements: { vc_peak_v: 11.63, t_peak_ms: 3.628, final_v: 10, overshoot_pct: 16.3, settling_2pct_ms: 7.6 },
  };

  async function openStudio(page, status: number, body: object) {
    await page.route("**/api/circuit-sandbox/simulate", (route) => route.fulfill({ status, json: body }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "V1" }).waitFor();
  }

  test("a missing simulator is explained in the dock with install steps", async ({ page }) => {
    await openStudio(page, 503, { ok: false, skipped: true, error: "ngspice not on PATH" });
    await page.getByTestId("run-simulation").click();
    const dock = page.locator(".studio-circuit-results");
    await expect(dock.getByTestId("circuit-sim-error")).toContainText("did not find ngspice");
    await expect(dock.getByTestId("circuit-sim-status")).toHaveText("ngspice not found");
    await dock.getByRole("button", { name: "Mac" }).click();
    await expect(dock.getByText("brew install ngspice")).toBeVisible();
    await expect(page.locator(".studio-circuit-canvas")).not.toContainText("ngspice");
  });

  test("a long solver error is shown whole inside the dock", async ({ page }) => {
    const error = "R1 has an end that is not connected to anything. ".repeat(8).trim();
    await openStudio(page, 400, { ok: false, error });
    await page.getByTestId("run-simulation").click();
    const alert = page.getByTestId("circuit-sim-error");
    await expect(alert).toHaveText(error);
    const inside = await alert.evaluate((el) => {
      const a = el.getBoundingClientRect();
      const d = el.closest(".cs-dock-body")!.getBoundingClientRect();
      return a.left >= d.left && a.right <= d.right && a.top >= d.top && a.bottom <= d.bottom && el.scrollWidth <= el.clientWidth;
    });
    expect(inside).toBe(true);
  });

  test("the dock names the engine, and an edit marks the result out of date until it is undone", async ({ page }) => {
    await openStudio(page, 200, RESULT);
    await page.getByTestId("run-simulation").click();
    const status = page.getByTestId("circuit-sim-status");
    await expect(status).toHaveText("Simulated with ltspice");
    await page.getByRole("tab", { name: "Measurements" }).click();
    await expect(page.locator(".cs-meas-table")).toContainText("ltspice transient");
    await expect(page.locator(".cs-meas-table")).not.toContainText("ngspice");

    await page.locator(".react-flow__node", { has: page.locator(".part-ref", { hasText: "R1" }) }).click();
    await page.locator("#cs-param").fill("47");
    await page.locator("#cs-param").press("Enter");
    await expect(status).toContainText("Out of date");
    await expect(page.locator(".cs-unverified-pill")).toContainText("Unchecked");

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(status).toHaveText("Simulated with ltspice");

    await page.locator(".react-flow__node", { has: page.locator(".part-ref", { hasText: "R1" }) }).click();
    await page.locator("#cs-param").fill("47");
    await page.locator("#cs-param").press("Enter");
    await page.getByTestId("run-simulation").click();
    await expect(status).toHaveText("Simulated with ltspice");
  });

  test("a shared lab opens with its saved result marked out of date when the server says so", async ({ page }) => {
    const graph = {
      schema: "arc.circuit.v1",
      nodes: [
        { id: "r1", type: "resistor", refdes: "R1", value: 47, unit: "ohm", x: 0, y: 0, rot: 0 },
        { id: "gnd", type: "ground", refdes: "Gnd", value: 0, unit: "", x: 200, y: 0, rot: 0 },
      ],
      edges: [{ id: "e1", from: "r1.n2", to: "gnd.n1" }],
    };
    const saved = { ok: true, engine: "circuit_graph_sim", tool: "ltspice", simulated: 11.63, trace: { vc_trace_ms: [[0, 0], [20, 10]] } };
    let stale = true;
    await page.route("**/api/runs/lab1", (route) => route.fulfill({ json: { id: "lab1", title: "Lab 1" } }));
    await page.route("**/api/runs/lab1/events", (route) => route.abort());
    await page.route("**/api/runs/lab1/lab", (route) =>
      route.fulfill({ json: { graph, lab_meta: { revision: 2 }, lab_simulate: { ...saved, stale } } }),
    );
    await page.goto(`${BASE}/?view=studio&tab=circuits&run=lab1`);
    await page.locator(".part-ref", { hasText: "R1" }).waitFor();
    const status = page.getByTestId("circuit-sim-status");
    await expect(status).toContainText("Out of date");
    stale = false;
    await page.reload();
    await page.locator(".part-ref", { hasText: "R1" }).waitFor();
    await expect(status).toHaveText("Simulated with ltspice");
  });
});
