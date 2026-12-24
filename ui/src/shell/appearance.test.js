import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, parseAppearance } from "./appearance.js";
import { normalizeThemeMode } from "./theme.js";

test("a broken or unknown saved value falls back without losing the good ones", () => {
  assert.deepEqual(parseAppearance(null), DEFAULTS);
  assert.deepEqual(parseAppearance("{not json"), DEFAULTS);
  assert.deepEqual(parseAppearance("null"), DEFAULTS);
  assert.deepEqual(parseAppearance('{"font":"comic","text":"large"}'), { ...DEFAULTS, text: "large" });
});

test("theme mode accepts the system setting and defaults to light", () => {
  assert.equal(normalizeThemeMode("system"), "system");
  assert.equal(normalizeThemeMode("dark"), "dark");
  assert.equal(normalizeThemeMode("nonsense"), "light");
  assert.equal(normalizeThemeMode(null), "light");
});
