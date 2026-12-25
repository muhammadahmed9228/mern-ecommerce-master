import assert from "node:assert/strict";
import test from "node:test";
import { getShowcaseLayout } from "./showcaseLayout.js";

test("fills every row and never asks for more products than there are", () => {
  const cells = { lead: (count) => count + 3, fours: (count) => count, threes: (count) => count };
  const columns = { lead: 4, fours: 4, threes: 3 };
  for (let available = 3; available <= 12; available += 1) {
    for (const prefersLead of [false, true]) {
      const { layout, count } = getShowcaseLayout(available, prefersLead);
      assert.ok(count <= available);
      assert.equal(cells[layout](count) % columns[layout], 0, `${available} products as ${layout}`);
    }
  }
});

test("shows eight products when there are enough", () => {
  assert.deepEqual(getShowcaseLayout(12, false), { layout: "fours", count: 8 });
  assert.deepEqual(getShowcaseLayout(12, true), { layout: "lead", count: 9 });
});
