import assert from "node:assert/strict";
import test from "node:test";
import { getCheckoutTotal, getCouponDiscount } from "./checkoutTotals.js";

const percent = { discountType: "percentage", discountValue: 15 };

test("a coupon follows the cart instead of keeping the amount it was applied with", () => {
  const saved = { ...percent, discountAmount: 150 };
  assert.equal(getCouponDiscount(saved, 1000).discount, 150);
  assert.equal(getCouponDiscount(saved, 2000).discount, 300);
  assert.equal(getCouponDiscount(saved, 99.99).discount, 15);
});

test("a fixed coupon is never worth more than the cart", () => {
  const coupon = { discountType: "fixed", discountValue: 500 };
  assert.equal(getCouponDiscount(coupon, 2000).discount, 500);
  assert.equal(getCouponDiscount(coupon, 300).discount, 300);
});

test("a coupon stops counting outside its limits", () => {
  const coupon = { ...percent, minimumOrderAmount: 1000, maximumOrderAmount: 5000 };
  assert.deepEqual(getCouponDiscount(coupon, 900), { applies: false, discount: 0, missing: 100, excess: 0 });
  assert.deepEqual(getCouponDiscount(coupon, 5100), { applies: false, discount: 0, missing: 0, excess: 100 });
  assert.equal(getCouponDiscount(coupon, 1000).applies, true);
  assert.equal(getCouponDiscount(coupon, 5000).applies, true);
  assert.equal(getCouponDiscount({ ...percent, minimumOrderAmount: 0, maximumOrderAmount: null }, 1e6).applies, true);
  assert.equal(getCouponDiscount(null, 1000).discount, 0);
});

test("discounts never reach the delivery charge", () => {
  assert.equal(getCheckoutTotal({ cartAmount: 2000, couponDiscount: 300, paymentDiscount: 100, shippingCost: 250 }), 1850);
  assert.equal(getCheckoutTotal({ cartAmount: 50, paymentDiscount: 100, shippingCost: 250 }), 250);
  assert.equal(getCheckoutTotal({ cartAmount: 0.1 + 0.2 }), 0.3);
});
