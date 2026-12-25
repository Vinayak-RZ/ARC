// Capture the README screenshots and GIFs against a running Arc UI.
//
//   cd ui && npm run build
//   EE_UI_PORT=8798 EE_NO_BROWSER=1 electrical-engineer ui      # repo root, in the background
//   cd ui && BASE=http://127.0.0.1:8798 node ../scripts/capture_readme_media.mjs [name ...]
//
// Run from ui/ so that `playwright` resolves. With no names it captures everything.
// Screenshots: 1536x864 @1.25 (1920x1080 PNG). Clips: recorded at 1536x864, then
// palette-optimised by ffmpeg into docs/assets/readme/*.gif. Needs ffmpeg on PATH.
import { createRequire } from "module";
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

const require = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://127.0.0.1:8798";
const ROOT = path.resolve(process.cwd(), "..");
const OUT = path.join(ROOT, "docs/assets/readme");
const RAW = path.join(ROOT, "build/readme-clips/raw-media");
const W = 1536;
const H = 864;
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(RAW, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newSession(api, data) {
  const r = await fetch(`${BASE}/api/${api}/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  return (await r.json()).session_id;
}
const digitalUrl = async (golden) =>
  `${BASE}/?view=studio&tab=digital&session=${await newSession("digital-studio", { title: golden, golden })}`;
const controlUrl = async (golden) =>
  `${BASE}/?view=studio&session=${await newSession("control-studio", { title: golden, golden })}`;

// A visible pointer and click ripple, since recordings do not show the OS cursor.
const CURSOR = () => {
  const mk = () => {
    let d = document.getElementById("__cur");
    if (d) return d;
    d = document.createElement("div");
    d.id = "__cur";
    d.style.cssText = "position:fixed;left:-60px;top:-60px;z-index:2147483647;pointer-events:none;width:24px;height:24px;margin:-2px 0 0 -3px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))";
    d.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 2l7 18 2.6-7.4L20 10z" fill="#111827" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(d);
    return d;
  };
  window.addEventListener("mousemove", (e) => {
    const d = mk();
    d.style.left = e.clientX + "px";
    d.style.top = e.clientY + "px";
  }, true);
  window.addEventListener("mousedown", (e) => {
    const r = document.createElement("div");
    r.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;border:3px solid #1a56db;z-index:2147483646;pointer-events:none;transition:all .45s ease-out;opacity:.9`;
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => { r.style.width = "44px"; r.style.height = "44px"; r.style.margin = "-22px 0 0 -22px"; r.style.opacity = "0"; });
    setTimeout(() => r.remove(), 600);
  }, true);
};

async function launch({ theme = "light", video = false, dsf = 1.25 } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: video ? 1 : dsf,
    ...(video ? { recordVideo: { dir: RAW, size: { width: W, height: H } } } : {}),
  });
  await ctx.addInitScript((t) => {
    try {
      localStorage.setItem("arc-theme", t);
      localStorage.setItem("arc.revision.view", "map"); // the README clips show the map view
      document.documentElement.setAttribute("data-theme", t);
    } catch { /* ignore */ }
  }, theme);
  if (video) await ctx.addInitScript(CURSOR);
  const t0 = Date.now();
  const page = await ctx.newPage();
  return { browser, ctx, page, now: () => (Date.now() - t0) / 1000 };
}

// Move the pointer in small timed steps so the recording shows it travelling.
let cur = { x: 760, y: 420 };
async function glide(page, x, y, ms = 500) {
  const n = Math.max(6, Math.round(ms / 20));
  const { x: x0, y: y0 } = cur;
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const e = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2; // ease in-out
    await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e);
    await sleep(ms / n);
  }
  cur = { x, y };
}
async function centre(loc) {
  const b = await loc.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
}
async function clickOn(page, loc, ms = 500) {
  await loc.scrollIntoViewIfNeeded();
  const { x, y } = await centre(loc);
  await glide(page, x, y, ms);
  await sleep(120);
  await page.mouse.down();
  await sleep(90);
  await page.mouse.up();
}
// Drag a native range input's thumb to a fraction of its track.
async function dragSlider(page, loc, toFrac, ms = 700) {
  const b = await loc.boundingBox();
  const v = await loc.evaluate((el) => (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)));
  const pad = 8;
  const x0 = b.x + pad + (b.width - 2 * pad) * v;
  const y = b.y + b.height / 2;
  await glide(page, x0, y, 400);
  await page.mouse.down();
  await glide(page, b.x + pad + (b.width - 2 * pad) * toFrac, y, ms);
  await page.mouse.up();
}

async function ffGif(rawName, outName, start, end, { width = 1000, fps = 12, crop } = {}) {
  const raw = path.join(RAW, rawName);
  const out = path.join(OUT, outName);
  const spans = Array.isArray(start) ? (Array.isArray(start[0]) ? start : [start]) : [[start, end]];
  const sel = spans.map(([a, b]) => `between(t,${a},${b})`).join("+");
  const vf = `select='${sel}',setpts=N/FRAME_RATE/TB,${crop ? `crop=${crop},` : ""}fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", raw, "-vf", vf, "-loop", "0", out]);
  console.log(`wrote ${outName} ${(fs.statSync(out).size / 1048576).toFixed(2)} MB`);
}

// Record a clip: fn(page, { now }) returns [startSec, endSec] on the recording clock.
async function record(name, theme, fn, gifOpts) {
  const { browser, ctx, page, now } = await launch({ theme, video: true });
  cur = { x: 760, y: 420 };
  let span;
  try {
    span = await fn(page, now);
  } finally {
    const vid = page.video();
    await ctx.close();
    const rawPath = await vid.path();
    const rawName = `${name}.webm`;
    fs.copyFileSync(rawPath, path.join(RAW, rawName));
    await browser.close();
  }
  await ffGif(`${name}.webm`, `${name}.gif`, span, null, gifOpts);
}

async function shoot(name, theme, fn) {
  const { browser, page } = await launch({ theme });
  try {
    await fn(page);
    await sleep(500);
    const out = path.join(OUT, `${name}.png`);
    await page.screenshot({ path: out });
    console.log(`wrote ${name}.png`);
  } finally {
    await browser.close();
  }
}

const logicReady = async (page) => page.getByTestId("logic-canvas").waitFor({ timeout: 60000 });
const verified = (page) => page.getByTestId("logic-status").waitFor({ timeout: 30000 });

// ---------------------------------------------------------------- screenshots
const SHOTS = {
  "digital-state-machine-mealy-light": async (page) => {
    await page.goto(await digitalUrl("sequence_detector_101"));
    await page.waitForSelector(".ds-state-node", { timeout: 60000 });
    await page.getByRole("button", { name: "Mealy" }).click();
    await page.waitForTimeout(2500);
  },
  "digital-logic-hazard-light": async (page) => {
    await page.goto(await digitalUrl("hazard_static1"));
    await logicReady(page);
    await page.getByTestId("glitch-F").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  },
  "digital-setup-hold-light": async (page) => {
    await page.goto(await digitalUrl("setup_hold_window"));
    await page.getByTestId("x-Q2").first().waitFor({ timeout: 40000 });
    await page.waitForTimeout(1500);
  },
  "digital-ripple-vs-sync-light": async (page) => {
    await page.goto(await digitalUrl("ripple_vs_sync_3bit"));
    await page.getByTestId("counter-ripple").waitFor({ timeout: 60000 });
    await page.waitForTimeout(2000);
  },
  "digital-fsm-timing-250mhz-light": async (page) => {
    await page.goto(await digitalUrl("sequence_detector_101"));
    await page.waitForSelector(".ds-state-node", { timeout: 60000 });
    await page.getByRole("tab", { name: "Timing" }).first().click();
    await page.getByTestId("fsm-slack").waitFor();
    await page.getByLabel("Clock frequency value").fill("250");
    await page.getByLabel("Clock frequency value").blur();
    await page.waitForSelector('[data-testid="slack-D1"][data-bad="1"]', { timeout: 20000 });
    await page.waitForTimeout(1500);
  },
  "digital-setup-hold-dark": async (page) => {
    await page.goto(await digitalUrl("setup_hold_window"));
    await page.getByTestId("x-Q2").first().waitFor({ timeout: 40000 });
    await page.waitForTimeout(1500);
  },
  "studios-home-light": async (page) => {
    await page.goto(`${BASE}/?view=studio`);
    await page.locator("main h1").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  },
  "control-pid-dc-motor-light": async (page) => {
    await page.goto(await controlUrl("pid_dc_motor"));
    await page.waitForSelector(".react-flow__node");
    await page.waitForSelector(".studio-step-svg", { timeout: 60000 });
    await page.locator(".react-flow__node", { hasText: "Kp" }).first().click();
    await page.waitForTimeout(1500);
  },
  "control-pid-dc-motor-dark": async (page) => {
    await page.goto(await controlUrl("pid_dc_motor"));
    await page.waitForSelector(".react-flow__node");
    await page.waitForSelector(".studio-step-svg", { timeout: 60000 });
    await page.locator(".react-flow__node", { hasText: "Kp" }).first().click();
    await page.waitForTimeout(1500);
  },
  "control-bode-expanded-light": async (page) => {
    await page.goto(await controlUrl("lead_compensator"));
    await page.waitForSelector(".studio-step-svg", { timeout: 60000 });
    await page.getByRole("button", { name: "Expand" }).nth(1).click();
    await page.getByTestId("cs-expand-overlay").waitFor();
    await page.waitForTimeout(2500);
  },
  "control-root-locus-expanded-light": async (page) => {
    await page.goto(await controlUrl("lead_compensator"));
    await page.waitForSelector(".studio-step-svg", { timeout: 60000 });
    await page.getByRole("tab", { name: "Root locus" }).click();
    await page.getByRole("button", { name: "Expand" }).nth(1).click();
    await page.getByTestId("cs-expand-overlay").waitFor();
    await page.waitForTimeout(2500);
  },
  "signals-convolution-light": async (page) => {
    await page.goto(`${BASE}/?view=studio&tab=signals&sv=convolution`);
    await page.getByTestId("signals-studio").waitFor();
    const t = page.getByLabel("Time t value");
    await t.fill("1.2");
    await t.press("Enter");
    await t.blur();
    await page.locator(".ss-formula").first().click();
    await page.waitForTimeout(2500);
  },
  "signals-sampling-aliasing-light": async (page) => {
    await page.goto(`${BASE}/?view=studio&tab=signals&sv=sampling`);
    await page.getByTestId("signals-studio").waitFor();
    await page.waitForTimeout(3000);
  },
  "signals-fourier-series-light": async (page) => {
    await page.goto(`${BASE}/?view=studio&tab=signals&sv=series`);
    await page.getByTestId("signals-studio").waitFor();
    await page.waitForTimeout(3000);
  },
  "circuit-studio-rlc-light": async (page) => {
    await page.addInitScript(() => {
      localStorage.removeItem("arc-circuit-sandbox-v1");
      localStorage.removeItem("arc-circuit-sandbox-v1:meta");
    });
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "V1" }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Fit", exact: true }).click();
    await page.waitForTimeout(400);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/circuit-sandbox/simulate") && r.status() === 200, { timeout: 90000 }),
      page.getByTestId("run-simulation").click(),
    ]);
    await page.waitForTimeout(2500);
  },
  "revision-map-overview-light": async (page) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`);
    await page.getByTestId("rm-root").waitFor({ timeout: 20000 });
    const gotIt = page.getByRole("button", { name: "Got it" });
    if (await gotIt.count()) await gotIt.click();
    await page.waitForTimeout(1500);
  },
  "revision-map-path-light": async (page) => {
    await page.goto(`${BASE}/?view=learn&tab=revision`);
    await page.getByTestId("rm-root").waitFor({ timeout: 20000 });
    const gotIt = page.getByRole("button", { name: "Got it" });
    if (await gotIt.count()) await gotIt.click();
    await page.getByRole("button", { name: /^Control/ }).click();
    await page.waitForTimeout(1500);
    await page.locator('[data-concept="compensation"]').click();
    await page.getByRole("button", { name: "Revise what this needs" }).click();
    await page.getByTestId("rm-tray").waitFor();
    const pop = page.getByRole("dialog", { name: /details/ });
    if (await pop.count()) await pop.getByRole("button", { name: /close/i }).first().click();
    await page.waitForTimeout(1500);
  },
  "dcdc-buck-light": async (page) => {
    await page.goto(`${BASE}/?view=studio&tab=dcdc`);
    await page.getByText("Inductor current").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  },
  "machines-induction-light": async (page) => {
    await page.goto(`${BASE}/?view=studio&tab=machine`);
    await page.waitForTimeout(3500);
  },
  "smith-chart-light": async (page) => {
    await page.goto(`${BASE}/?view=studio&tab=smith`);
    await page.waitForTimeout(3500);
  },
  "home-light": async (page) => {
    await page.goto(`${BASE}/?view=home`);
    await page.locator("main h1").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  },
  "digital-help-dialog-light": async (page) => {
    await page.goto(await digitalUrl("register_path_fmax"));
    const help = page.getByRole("button", { name: "What do these mean?" }).first();
    await help.waitFor({ timeout: 40000 });
    await help.click();
    await page.getByRole("dialog").waitFor();
    await page.waitForTimeout(600);
  },
};

// ---------------------------------------------------------------- clips
const CLIPS = {
  "digital-setup-hold-drag": {
    run: async (page, now) => {
      await page.goto(await digitalUrl("setup_hold_window"));
      await page.getByTestId("drag-d").waitFor({ timeout: 60000 });
      await page.getByTestId("x-Q2").first().waitFor({ timeout: 30000 });
      await sleep(1200);
      const t1 = now();
      await glide(page, 700, 500, 300);
      // 1. Reset D: Q2 is clean.
      await clickOn(page, page.getByRole("button", { name: "Reset D" }), 700);
      await page.getByTestId("x-Q2").waitFor({ state: "detached", timeout: 15000 });
      await page.getByTestId("logic-status").filter({ hasText: "Verified" }).waitFor({ timeout: 15000 });
      await sleep(1100);
      // 2. Drag D's edge into the red window: Q2 goes X.
      const h = await centre(page.getByTestId("drag-d"));
      const edge = await page.getByTestId("capture-edge").boundingBox();
      await glide(page, h.x, h.y, 500);
      await page.mouse.down();
      await sleep(100);
      await glide(page, edge.x - 50, h.y, 450);
      await glide(page, edge.x, h.y, 450);
      await page.mouse.up();
      await page.getByTestId("x-Q2").first().waitFor({ timeout: 15000 });
      await page.getByTestId("logic-status").filter({ hasText: "Verified" }).waitFor({ timeout: 15000 });
      await sleep(2200);
      return [t1, now()];
    },
  },
  "digital-studio-tour": {
    run: async (page, now) => {
      await page.goto(await digitalUrl("sequence_detector_101"));
      await page.waitForSelector(".ds-state-node", { timeout: 60000 });
      await sleep(1200);
      const t1 = now();
      await glide(page, 900, 300, 400);
      await clickOn(page, page.getByRole("button", { name: "Mealy" }), 600);
      await sleep(1500);
      await clickOn(page, page.getByRole("button", { name: /Logic & timing/ }), 600);
      await page.getByTestId("logic-canvas").waitFor({ timeout: 30000 });
      await page.getByLabel("Preset").selectOption("hazard_static1");
      await page.getByTestId("glitch-F").first().waitFor({ timeout: 30000 });
      await sleep(1900);
      await clickOn(page, page.getByRole("button", { name: /Sequential/ }), 600);
      await page.getByTestId("seq-canvas").waitFor({ timeout: 30000 });
      await page.getByLabel("Preset").selectOption("ripple_vs_sync_3bit");
      await page.getByTestId("counter-ripple").waitFor({ timeout: 30000 });
      await sleep(1900);
      await page.getByLabel("Preset").selectOption("setup_hold_window");
      await page.getByTestId("x-Q2").first().waitFor({ timeout: 30000 });
      await sleep(2000);
      return [t1, now()];
    },
    gif: { width: 900, fps: 10 },
  },
  "digital-ripple-slow-motion": {
    run: async (page, now) => {
      await page.goto(await digitalUrl("ripple_vs_sync_3bit"));
      await page.getByTestId("counter-ripple").waitFor({ timeout: 60000 });
      await page.getByTestId("logic-status").filter({ hasText: "Verified" }).waitFor({ timeout: 30000 });
      await sleep(1000);
      const t1 = now();
      await clickOn(page, page.getByRole("button", { name: "Play" }), 900);
      await sleep(9500);
      return [t1, now()];
    },
  },
  "digital-fsm-timing-slack": {
    run: async (page, now) => {
      await page.goto(await digitalUrl("sequence_detector_101"));
      await page.waitForSelector(".ds-state-node", { timeout: 60000 });
      await sleep(1000);
      const t1 = now();
      await clickOn(page, page.getByRole("tab", { name: "Timing" }).first(), 800);
      await page.getByTestId("fsm-slack").waitFor();
      await page.getByTestId("fsm-timing-status").filter({ hasText: "Verified" }).waitFor({ timeout: 30000 });
      await sleep(1400);
      // Drag f_clk up until D1's slack bar goes red.
      const sl = page.getByRole("slider", { name: "Clock frequency" });
      const b = await sl.boundingBox();
      const v = await sl.evaluate((el) => Number(el.value));
      const y = b.y + b.height / 2;
      let x = b.x + 8 + (b.width - 16) * v;
      await glide(page, x, y, 500);
      await page.mouse.down();
      for (let i = 0; i < 80; i += 1) {
        x += 2;
        await page.mouse.move(x, y);
        await sleep(45);
        if ((await page.getByTestId("slack-D1").getAttribute("data-bad")) === "1") break;
      }
      await sleep(250);
      await page.mouse.up();
      await page.getByTestId("fsm-timing-status").filter({ hasText: "Verified" }).waitFor({ timeout: 30000 });
      await sleep(2600);
      return [t1, now()];
    },
  },
  "control-studio-tuning": {
    run: async (page, now) => {
      await page.goto(await controlUrl("pid_dc_motor"));
      await page.waitForSelector(".studio-step-svg", { timeout: 60000 });
      await sleep(1000);
      const t1 = now();
      await clickOn(page, page.locator(".react-flow__node", { hasText: "Kp" }).first(), 700);
      await sleep(700);
      const kp = page.getByLabel("Kp", { exact: true });
      await clickOn(page, kp, 600);
      await kp.press("Control+a");
      await page.keyboard.type("10", { delay: 220 });
      await kp.press("Enter");
      await sleep(500);
      await clickOn(page, page.getByRole("button", { name: /^Simulate/ }), 700);
      const tClick = now();
      await sleep(800);
      await page.waitForFunction(() => /^Simulate$/.test([...document.querySelectorAll("button")].find((b) => /^Simulat/.test(b.textContent.trim()))?.textContent.trim() || ""), null, { timeout: 90000 });
      const tDone = now();
      await sleep(2200);
      await clickOn(page, page.getByRole("tab", { name: "Root locus" }), 700);
      await sleep(1700);
      await clickOn(page, page.getByRole("tab", { name: "Nyquist" }), 500);
      await sleep(1700);
      await clickOn(page, page.getByRole("tab", { name: "Bode" }), 500);
      await sleep(900);
      await clickOn(page, page.getByRole("button", { name: "Expand" }).nth(1), 600);
      await page.getByTestId("cs-expand-overlay").waitFor();
      await sleep(2600);
      return [[t1, tClick + 1.6], [tDone, now()]];
    },
    gif: { width: 900, fps: 10 },
  },
  "signals-studio-tour": {
    run: async (page, now) => {
      await page.goto(`${BASE}/?view=studio&tab=signals&sv=convolution`);
      await page.getByTestId("signals-studio").waitFor({ timeout: 60000 });
      await sleep(1500);
      const t1 = now();
      await clickOn(page, page.getByRole("button", { name: /Start/ }), 700);
      await sleep(2600);
      await clickOn(page, page.getByRole("button", { name: /Stop/ }), 500);
      await sleep(300);
      await clickOn(page, page.getByRole("tab", { name: "Sampling" }), 700);
      await sleep(1500);
      await clickOn(page, page.getByRole("button", { name: /Oversample/ }), 600);
      await sleep(1600);
      await clickOn(page, page.getByRole("tab", { name: "Fourier series" }), 700);
      await sleep(900);
      await dragSlider(page, page.getByRole("slider", { name: "Harmonics N" }), 0.45, 1000);
      await sleep(1500);
      return [t1, now()];
    },
    gif: { width: 880, fps: 10 },
  },
  "revision-map-path": {
    run: async (page, now) => {
      await page.goto(`${BASE}/?view=learn&tab=revision`);
      await page.getByTestId("rm-root").waitFor({ timeout: 30000 });
      const gotIt = page.getByRole("button", { name: "Got it" });
      if (await gotIt.count()) await gotIt.click();
      await sleep(1500);
      const t1 = now();
      await clickOn(page, page.getByRole("button", { name: /^Control/ }), 800);
      await sleep(2200);
      await clickOn(page, page.locator('[data-concept="compensation"]'), 800);
      await sleep(2600);
      await clickOn(page, page.getByRole("button", { name: "Revise what this needs" }), 700);
      await page.getByTestId("rm-tray").waitFor();
      await sleep(3200);
      return [t1, now()];
    },
  },
};

{
  const want = process.argv.slice(2);
  const pick = (name) => want.length === 0 || want.some((w) => name.includes(w));
  for (const [name, fn] of Object.entries(SHOTS)) {
    if (!pick(name)) continue;
    try { await shoot(name, name.endsWith("-dark") ? "dark" : "light", fn); } catch (e) { console.log("FAILED", name, String(e).split("\n")[0]); }
  }
  for (const [name, def] of Object.entries(CLIPS)) {
    if (!pick(name)) continue;
    await record(name, def.theme || "light", def.run, def.gif);
  }
}
