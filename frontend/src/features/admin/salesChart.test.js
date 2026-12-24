import assert from "node:assert/strict";
import test from "node:test";
import { getChange, getLabelIndexes, getTicks } from "./salesChart.js";

test("axis values are round and cover the highest day", () => {
  assert.deepEqual(getTicks(0), [0, 1]);
  assert.deepEqual(getTicks(100), [0, 25, 50, 75, 100]);
  assert.deepEqual(getTicks(18250), [0, 5000, 10000, 15000, 20000]);
  for (const max of [1, 7, 999, 12345, 987654]) {
    const ticks = getTicks(max);
    assert.ok(ticks.at(-1) >= max && ticks.length <= 5, String(max));
  }
});

test("day labels are evenly spaced and end on the last day", () => {
  assert.deepEqual(getLabelIndexes(7, 7), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(getLabelIndexes(30, 5), [5, 11, 17, 23, 29]);
  assert.deepEqual(getLabelIndexes(3, 0), [2]);
});

test("changes are percentages of the period before", () => {
  assert.equal(getChange(150, 100), 50);
  assert.equal(getChange(50, 100), -50);
  assert.equal(getChange(10, 0), null);
});
