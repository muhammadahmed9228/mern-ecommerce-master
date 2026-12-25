import assert from "node:assert/strict";
import test from "node:test";
import { getCollectedAmount, getCourierState, matchCity } from "./courierBooking.js";

const order = { status: "Confirmed", paymentMethod: "COD", pricing: { total: 2250 }, fulfillment: {} };

test("the actions follow the order's state", () => {
  const now = Date.now();
  assert.equal(getCourierState(order), "bookable");
  assert.equal(getCourierState({ ...order, trackingNumber: "CX-1", status: "Shipped" }), "booked");
  assert.equal(getCourierState({ ...order, status: "Cancelled" }), "unavailable");
  assert.equal(getCourierState({ ...order, paymentMethod: "ONLINE", paymentStatus: "pending" }), "unpaid");
  assert.equal(getCourierState({ ...order, paymentMethod: "ONLINE", paymentStatus: "paid" }), "bookable");
  assert.equal(getCourierState({ ...order, fulfillment: { trackingNumber: "BY-HAND" } }), "manual");
  assert.equal(getCourierState({ ...order, courierBookingStartedAt: new Date(now - 1000).toISOString() }, now), "running");
  assert.equal(getCourierState({ ...order, courierBookingStartedAt: new Date(now - 180000).toISOString() }, now), "uncertain");
});

test("the city is matched to the courier's own list", () => {
  assert.equal(matchCity(["Karachi", "Lahore"], " lahore "), "Lahore");
  assert.equal(matchCity(["Karachi"], "LHR"), "");
  assert.equal(matchCity(["Karachi"], undefined), "");
});

test("money is only collected for cash on delivery", () => {
  assert.equal(getCollectedAmount(order), 2250);
  assert.equal(getCollectedAmount({ ...order, paymentMethod: "BANK_TRANSFER" }), 0);
  assert.equal(getCollectedAmount({ ...order, paymentMethod: "ONLINE" }), 0);
});
