import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDeliveryTime } from "./deliveryTime.js";

test("a delivery time is a range, or one number when both ends are the same", () => {
  assert.equal(formatDeliveryTime({ minDays: 2, maxDays: 5 }), "2–5 business days");
  assert.equal(formatDeliveryTime({ minDays: 3, maxDays: 3 }), "3 business days");
  assert.equal(formatDeliveryTime({ minDays: 1, maxDays: 1 }), "1 business day");
});
