import { roundMoney } from "../cart/cartPricing.js";

// Works out a saved coupon for the cart as it is now, with the server's rules
// (backend/src/modules/coupons/coupon.service.js), which has the final say.
// `missing` is how much more the cart needs, and `excess` how much is too much.
export const getCouponDiscount = (coupon, cartAmount) => {
  const none = { applies: false, discount: 0, missing: 0, excess: 0 };
  if (!coupon) return none;

  const minimum = coupon.minimumOrderAmount ?? 0;
  const maximum = coupon.maximumOrderAmount ?? Infinity;
  if (cartAmount < minimum) return { ...none, missing: roundMoney(minimum - cartAmount) };
  if (cartAmount > maximum) return { ...none, excess: roundMoney(cartAmount - maximum) };

  const discount = coupon.discountType === "percentage" ? cartAmount * (coupon.discountValue / 100) : coupon.discountValue;
  return { ...none, applies: true, discount: roundMoney(Math.min(cartAmount, Math.max(0, discount))) };
};

export const getCheckoutTotal = ({ cartAmount, couponDiscount = 0, paymentDiscount = 0, shippingCost = 0 }) =>
  roundMoney(Math.max(0, cartAmount - couponDiscount - paymentDiscount) + shippingCost);
