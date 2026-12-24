import test from 'node:test';
import assert from 'node:assert/strict';
import { getFreeShipping } from './freeShipping.js';

test('free shipping reports what is left to spend', () => {
  assert.deepEqual(getFreeShipping(3800.5, 5000), { enabled: true, unlocked: false, remaining: 1200, percent: 76 });
});

test('free shipping unlocks exactly at the threshold and never shows 100% early', () => {
  assert.equal(getFreeShipping(5000, 5000).unlocked, true);
  assert.equal(getFreeShipping(9000, 5000).percent, 100);
  assert.equal(getFreeShipping(4999.5, 5000).unlocked, false);
  assert.equal(getFreeShipping(4999.5, 5000).percent, 99);
});

test('a threshold of zero turns free shipping off', () => {
  assert.equal(getFreeShipping(100, 0).enabled, false);
  assert.equal(getFreeShipping(100, undefined).enabled, false);
});
