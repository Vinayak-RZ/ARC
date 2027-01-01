import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { createElement, Suspense } from "react";
import { renderToPipeableStream, renderToString } from "react-dom/server";
import { lazyPage, slowLine } from "./warm.js";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Every file and package that arrives with `file`, because a plain import leads to it. */
function arrivesWith(file, seen = new Set()) {
  const path = ["", ".jsx", ".js", ".ts"].map((end) => file + end).find((p) => existsSync(p) && /\.(jsx?|ts)$/.test(p));
  if (!path || seen.has(path)) return seen;
  seen.add(path);
  for (const [, from] of readFileSync(path, "utf8").matchAll(/^(?:import|export)\s(?:[^"';]*?from\s+)?"([^"]+)"/gm)) {
    if (from.startsWith(".")) arrivesWith(resolve(dirname(path), from), seen);
    else seen.add(from);
  }
  return seen;
}

test("the first load carries no page, no search box and no studio drawing code", () => {
  const first = [...arrivesWith(resolve(src, "main.jsx"))].map((p) => p.replaceAll("\\", "/"));
  assert.ok(first.some((p) => p.endsWith("/shell/AppShell.jsx")), "the walk reaches the app");
  assert.deepEqual(first.filter((p) => /\/pages\/\w+\.jsx$|^(cmdk|katex|@xyflow\/react|pdfjs-dist)/.test(p)), []);
});

test("the list of studios opens without the circuit drawing code", () => {
  const list = arrivesWith(resolve(src, "pages/StudioPage.jsx"));
  assert.ok(list.has("lucide-react"));
  assert.ok(!list.has("@xyflow/react"));
});

test("a page that was fetched ahead opens at once, with no loading state", async () => {
  const Page = lazyPage(async () => ({ Hello: () => "hello" }), "Hello");
  await Page.warm();
  assert.match(renderToString(createElement(Suspense, { fallback: "loading" }, createElement(Page))), /hello/);
});

test("a page that cannot be fetched says so and leaves the rest of the app standing", async () => {
  const Page = lazyPage(async () => { throw new Error("offline"); }, "Hello");
  await Page.warm();
  const out = new PassThrough();
  const { pipe } = renderToPipeableStream(createElement("main", null, "rest", createElement(Page)), { onAllReady: () => pipe(out) });
  assert.match(await text(out), /rest.*This page did not load/);
});

test("nothing is fetched ahead on a slow line or when the person saves data", () => {
  assert.equal(slowLine({ effectiveType: "4g", saveData: false }, 90), false);
  assert.equal(slowLine(undefined, 90), false);
  assert.equal(slowLine({ effectiveType: "4g", saveData: false }, 700), true);
  assert.equal(slowLine({ effectiveType: "3g", saveData: false }, 90), true);
  assert.equal(slowLine({ effectiveType: "4g", saveData: true }, 90), true);
});
