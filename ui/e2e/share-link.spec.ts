import { expect, test } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const STUDIO = `${BASE}/?view=studio&tab=circuits`;

test("a shared link opens the sender's circuit and leaves the reader's own alone", async ({ browser }) => {
  const sender = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const from = await sender.newPage();
  await from.goto(STUDIO);
  await expect(from.locator(".react-flow__node").first()).toBeVisible();
  await from.getByRole("button", { name: "Share" }).click();
  await expect(from.getByRole("status").filter({ hasText: "Link copied" })).toBeVisible();
  const link = await from.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("#c=");

  const reader = await (await browser.newContext()).newPage();
  await reader.goto(STUDIO);
  const parts = reader.locator(".react-flow__node");
  await expect(parts.first()).toBeVisible();
  const own = JSON.stringify({
    schema: "arc.circuit.v1",
    nodes: [{ id: "r9", type: "resistor", refdes: "R9", value: 5, unit: "ohm", x: 100, y: 100, rot: 0 }],
    edges: [],
  });
  await reader.evaluate((g) => localStorage.setItem("arc-circuit-sandbox-v1", g), own);

  await reader.goto("about:blank");
  await reader.goto(link);
  await expect(reader.getByText("This circuit was shared with you.")).toBeVisible();
  await expect(parts).toHaveCount(6);
  await reader.waitForTimeout(900); // longer than the autosave delay
  expect(await reader.evaluate(() => localStorage.getItem("arc-circuit-sandbox-v1"))).toBe(own);

  await reader.getByRole("button", { name: /^Undo/ }).first().click();
  await expect(parts).toHaveCount(1);
  expect(reader.url()).not.toContain("#c=");
});

const OWN = JSON.stringify({
  schema: "arc.circuit.v1",
  nodes: [{ id: "r9", type: "resistor", refdes: "R9", value: 5, unit: "ohm", x: 100, y: 100, rot: 0 }],
  edges: [],
});

function linkTo(title: string, ohms: number) {
  const parts = [["r1", "resistor", "R1", ohms, "ohm", 0, 0, 0], ["r2", "resistor", "R2", ohms, "ohm", 160, 0, 0]];
  return `${STUDIO}#c=${Buffer.from(JSON.stringify([1, title, parts, []])).toString("base64url")}`;
}

test("the reader's own circuit survives changing a shared one and reloading", async ({ page }) => {
  const parts = page.locator(".react-flow__node");
  const saved = () => page.evaluate(() => localStorage.getItem("arc-circuit-sandbox-v1"));
  const rename = async (to: string) => {
    await page.getByTitle("Rename circuit").click();
    await page.getByLabel("Document title").fill(to);
    await page.keyboard.press("Enter");
  };
  await page.goto(STUDIO);
  await expect(parts.first()).toBeVisible();
  await page.evaluate((g) => {
    localStorage.setItem("arc-circuit-sandbox-v1", g);
    localStorage.setItem("arc-circuit-sandbox-v1:meta", JSON.stringify({ docTitle: "Mine" }));
  }, OWN);

  await page.goto("about:blank");
  await page.goto(linkTo("Friend one", 10));
  await rename("Edited");
  await page.goto("about:blank");
  await page.goto(linkTo("Friend two", 20)); // a second link must not replace the copy
  await rename("Edited again");
  await page.reload();
  await expect(parts).toHaveCount(2);

  await page.getByRole("button", { name: "Back to my own circuit" }).click();
  await expect(parts).toHaveCount(1);
  await expect(page.getByTitle("Rename circuit")).toHaveText("Mine");
  await page.waitForTimeout(900);
  expect(JSON.parse((await saved())!).nodes.map((n) => n.id)).toEqual(["r9"]);
  await page.reload();
  await expect(parts).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Back to my own circuit" })).toHaveCount(0);
});

test("the buttons act on the circuit on screen, even one only looked at", async ({ page }) => {
  const parts = page.locator(".react-flow__node");
  const openSecond = async () => {
    await page.goto("about:blank");
    await page.goto(linkTo("Friend one", 10));
    await page.getByTitle("Rename circuit").click();
    await page.getByLabel("Document title").fill("Edited");
    await page.keyboard.press("Enter");
    await page.goto("about:blank");
    await page.goto(linkTo("Friend two", 20));
    await expect(page.getByTitle("Rename circuit")).toHaveText("Friend two");
  };
  await openSecond();
  await page.getByRole("button", { name: "Keep this one" }).click();
  expect(page.url()).not.toContain("#c=");
  await page.reload();
  await expect(page.getByTitle("Rename circuit")).toHaveText("Friend two");
  await expect(parts).toHaveCount(2);

  await openSecond();
  await page.getByRole("button", { name: "Back to my own circuit" }).click();
  expect(page.url()).not.toContain("#c=");
  await page.reload();
  await expect(page.getByTitle("Rename circuit")).toHaveText("Friend two");
});

test("a broken link says so and shows the reader's circuit", async ({ page }) => {
  await page.goto(`${STUDIO}#c=bm90LWEtY2lyY3VpdA`);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await expect(page.getByText("That link does not hold a circuit")).toHaveCount(1);
});
