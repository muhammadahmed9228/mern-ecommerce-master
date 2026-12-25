import assert from "node:assert/strict";
import test from "node:test";
import { getMethodLabel, getPaymentView, getPollDelay, getStatusLabel, isAwaitingPayment, isCheckoutUrl } from "./paymentStatus.js";

const pending = { paymentStatus: "pending", orderStatus: "Pending" };

test("only the server's answer shows a payment as successful", () => {
  assert.equal(getPaymentView(null), "checking");
  assert.equal(getPaymentView({ paymentStatus: "paid", orderStatus: "Confirmed" }), "paid");
  assert.equal(getPaymentView({ ...pending, success: true, status: "success" }), "pending");
  // Coming back through the "cancel" link doesn't hide a payment that went through
  assert.equal(getPaymentView({ paymentStatus: "paid", orderStatus: "Confirmed" }, { wasCancelled: true }), "paid");
});

test("each unsuccessful outcome has its own message", () => {
  assert.equal(getPaymentView(pending), "pending");
  assert.equal(getPaymentView(pending, { wasCancelled: true }), "cancelled");
  assert.equal(getPaymentView({ ...pending, lastTryDeclined: true }), "failed");
  assert.equal(getPaymentView({ paymentStatus: "failed", orderStatus: "Pending" }), "failed");
  assert.equal(getPaymentView({ paymentStatus: "unpaid", orderStatus: "Pending" }), "notStarted");
  assert.equal(getPaymentView({ paymentStatus: "pending", orderStatus: "Cancelled" }), "closed");
  assert.equal(getPaymentView({ paymentStatus: "paid", orderStatus: "Cancelled" }), "paidTooLate");
  assert.equal(getPaymentView({ ...pending, needsReview: true }), "review");
  assert.equal(getPaymentView({ paymentStatus: "refunded", orderStatus: "Confirmed" }), "refunded");
});

test("checking again stops by itself after about a minute", () => {
  let [checks, total] = [1, 0];
  while (getPollDelay("pending", checks)) {
    total += getPollDelay("pending", checks);
    checks += 1;
  }
  assert.ok(checks <= 11 && total >= 45000 && total <= 90000);
  for (const view of ["paid", "failed", "cancelled", "closed", "review"]) assert.equal(getPollDelay(view, 1), null);
});

test("customers are only sent to a secure payment page", () => {
  assert.equal(isCheckoutUrl("https://sandbox.api.getsafepay.com/embedded/?tracker=1"), true);
  for (const url of ["http://a.test", "javascript:alert(1)", "/embedded", "", undefined]) assert.equal(isCheckoutUrl(url), false);
});

test("labels tell online payments apart from the others", () => {
  assert.equal(getMethodLabel({ paymentMethod: "COD" }), "Cash on delivery");
  assert.equal(getMethodLabel({}), "Cash on delivery");
  assert.equal(getStatusLabel({ paymentMethod: "COD", paymentStatus: "unpaid" }), null);
  assert.equal(getStatusLabel({ paymentMethod: "ONLINE", paymentStatus: "paid" }), "Paid");
  assert.equal(isAwaitingPayment({ paymentMethod: "ONLINE", paymentStatus: "failed", status: "Pending" }), true);
  assert.equal(isAwaitingPayment({ paymentMethod: "ONLINE", paymentStatus: "paid", status: "Confirmed" }), false);
  assert.equal(isAwaitingPayment({ paymentMethod: "COD", paymentStatus: "unpaid", status: "Pending" }), false);
});
