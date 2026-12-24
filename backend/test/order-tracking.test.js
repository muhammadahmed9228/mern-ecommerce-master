import assert from "node:assert/strict";
import test from "node:test";
import { isSamePhone, matchesCustomer, toTrackingView } from "../src/modules/orders/order.tracking.js";

const order = (overrides = {}) => ({
    orderNumber: "ST-1",
    status: "Pending",
    createdAt: new Date("2026-01-01"),
    items: [{ name: "Chair", color: "Oak", size: "M", quantity: 2, image: "x", unitPrice: 5, customMeasurements: { waist: "30" } }],
    ...overrides
});
const reached = (view) => view.timeline.filter((step) => step.reached).map((step) => step.step);

test("phones match across formats but not on a partial number", () => {
    assert.ok(isSamePhone("0300 1234567", "+92 300-1234567"));
    assert.ok(isSamePhone("0092 300 1234567", "0300 1234567"));
    assert.ok(isSamePhone("050 123 4567", "+971 50 123 4567"));
    assert.equal(isSamePhone("1234567", "+92 300 1234567"), false);
    assert.equal(isSamePhone("0300 1234568", "0300 1234567"), false);
    assert.equal(isSamePhone("", ""), false);
    assert.equal(isSamePhone("abc", "0000"), false);
});

test("emails match without regard to case, and never through their digits", () => {
    const customer = { email: "sam@example.com", phone: "03001234567" };
    assert.ok(matchesCustomer(customer, " SAM@Example.com "));
    assert.equal(matchesCustomer(customer, "03001234567@example.com"), false);
    assert.equal(matchesCustomer(customer, "   "), false);
    assert.equal(matchesCustomer({}, "undefined"), false);
});

test("admin statuses map to the customer's five steps", () => {
    assert.deepEqual(reached(toTrackingView(order({ status: "Processing" }))), ["Pending", "Confirmed"]);
    assert.equal(toTrackingView(order({ status: "Shipped" })).status, "Dispatched");
    assert.equal(reached(toTrackingView(order({ status: "Delivered" }))).length, 5);
});

test("orders without a status history fall back to the dates they have", () => {
    const shippedAt = new Date("2026-01-03");
    const { timeline } = toTrackingView(order({ status: "Shipped", fulfillment: { shippedAt } }));
    assert.deepEqual(timeline.map((step) => step.at), [new Date("2026-01-01"), null, shippedAt, null, null]);
});

test("moving an order back hides the steps it no longer reached", () => {
    const at = new Date();
    const view = toTrackingView(order({
        status: "Confirmed",
        fulfillment: { shippedAt: at },
        statusHistory: ["Pending", "Shipped", "Confirmed"].map((status) => ({ status, at }))
    }));
    assert.deepEqual(reached(view), ["Pending", "Confirmed"]);
    assert.equal(view.timeline[2].at, null);
});

test("cancelled orders show how far they got", () => {
    const at = new Date("2026-01-05");
    const view = toTrackingView(order({
        status: "Cancelled",
        statusHistory: ["Pending", "Confirmed", "Cancelled"].map((status) => ({ status, at }))
    }));
    assert.equal(view.status, "Cancelled");
    assert.deepEqual(reached(view), ["Pending", "Confirmed"]);
    assert.equal(view.cancelledAt, at);
    assert.deepEqual(reached(toTrackingView(order({ status: "Cancelled" }))), ["Pending"]);
});
