// "2–5 business days", from an option of GET /orders/shipping-options
export const formatDeliveryTime = ({ minDays, maxDays }) =>
  (minDays === maxDays ? `${maxDays} business ${maxDays === 1 ? "day" : "days"}` : `${minDays}–${maxDays} business days`);
