import assert from "node:assert/strict";
import test from "node:test";
import { getThemeLayout, isThemePreset, pickThemePreset, resolveThemePreset, THEME_PRESETS } from "./theme.js";

test("a configured preset wins over the store plan", () => {
  assert.equal(resolveThemePreset("standard", "enterprise"), "standard");
  assert.equal(resolveThemePreset("enterprise", "standard"), "enterprise");
});

test("the environment comes before storeConfig", () => {
  assert.equal(pickThemePreset("pro", "enterprise"), "pro");
  assert.equal(pickThemePreset("", "enterprise"), "enterprise");
  assert.equal(pickThemePreset(undefined, ""), "");
});

test("without a preset the store plan decides", () => {
  for (const plan of THEME_PRESETS) assert.equal(resolveThemePreset("", plan), plan);
});

test("falls back to standard", () => {
  assert.equal(resolveThemePreset("", null), "standard");
  assert.equal(resolveThemePreset(undefined, undefined), "standard");
  assert.equal(resolveThemePreset("", "platinum"), "standard");
});

test("invalid values are skipped, not applied", () => {
  assert.equal(pickThemePreset("entreprise", "pro"), "pro");
  assert.equal(resolveThemePreset("luxury", "enterprise"), "enterprise");
  for (const value of ["constructor", "__proto__", 3, {}, null]) assert.equal(isThemePreset(value), false);
});

test("ignores case and surrounding spaces", () => {
  assert.equal(pickThemePreset(" Enterprise "), "enterprise");
});

test("every preset has a layout with the same options", () => {
  const options = Object.keys(getThemeLayout("standard"));
  for (const preset of THEME_PRESETS) assert.deepEqual(Object.keys(getThemeLayout(preset)), options);
  assert.equal(getThemeLayout("nope"), getThemeLayout("standard"));
});
