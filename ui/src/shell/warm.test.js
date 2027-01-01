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

/** Just enough of a page for React to draw text into, since these tests run without a browser. */
function emptyPage() {
  const node = (nodeName, more) => ({
    nodeName, tagName: nodeName, nodeType: 1, style: {}, kids: [], namespaceURI: "http://www.w3.org/1999/xhtml",
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    appendChild(kid) { this.kids.push(kid); kid.parentNode = this; },
    insertBefore(kid, next) { this.kids.splice(this.kids.indexOf(next), 0, kid); kid.parentNode = this; },
    removeChild(kid) { this.kids.splice(this.kids.indexOf(kid), 1); },
    get text() { return this.textContent || this.kids.map((kid) => kid.text).join(" "); },
    ownerDocument: globalThis.document, ...more,
  });
  globalThis.document = node("#document", {
    nodeType: 9,
    createElement: (name) => node(name),
    createTextNode: (text) => node("#text", { nodeType: 3, text }),
  });
  globalThis.window = { document, HTMLIFrameElement: class {} };
  return node("DIV");
}
test("after a failed load, opening the page again fetches it again", async (t) => {
  const box = emptyPage();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(box);
  t.after(() => root.unmount());
  t.mock.timers.enable({ apis: ["setTimeout"] }); // time moves only by tick()
  const open = (Page, visit) => root.render(createElement(Suspense, { key: visit, fallback: "loading" }, createElement(Page)));
  const shows = async (words) => {
    for (let turns = 0; !box.text.includes(words) && turns < 1000; turns++) await new Promise((done) => setImmediate(done));
    assert.ok(box.text.includes(words), `"${words}", not "${box.text}"`);
  };
  const failsOnce = () => {
    let calls = 0;
    return async () => {
      if (!calls++) throw new Error("offline");
      return { Hello: () => "hello" };
    };
  };

  const Page = lazyPage(failsOnce(), "Hello");
  open(Page, 1);
  await shows("This page did not load");
  open(Page, 2);
  await shows("hello");

  const Search = lazyPage(failsOnce(), "Hello", () => root.render("shut"));
  open(Search, 3);
  await shows("shut"); // no error, the search box only shuts
  open(Search, 4);
  await shows("hello");

  let fail;
  const answers = [new Promise((_, no) => (fail = no)), { Hello: () => "hello" }];
  const Left = lazyPage(async () => answers.shift(), "Hello");
  open(Left, 5);
  await shows("loading");
  root.render("gone"); // the person leaves before the failure is known
  await shows("gone");
  fail(new Error("offline"));
  await new Promise((done) => setImmediate(done));
  t.mock.timers.tick(1000);
  open(Left, 6);
  await shows("hello");
});

test("nothing is fetched ahead on a slow line or when the person saves data", () => {
  assert.equal(slowLine({ effectiveType: "4g", saveData: false }, 90), false);
  assert.equal(slowLine(undefined, 90), false);
  assert.equal(slowLine({ effectiveType: "4g", saveData: false }, 700), true);
  assert.equal(slowLine({ effectiveType: "3g", saveData: false }, 90), true);
  assert.equal(slowLine({ effectiveType: "4g", saveData: true }, 90), true);
});
