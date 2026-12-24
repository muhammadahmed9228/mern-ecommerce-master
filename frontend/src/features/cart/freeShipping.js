// The server applies the same rule when pricing an order
// (backend/src/modules/orders/shipping.config.js). A threshold of 0 means off.
export const getFreeShipping = (subtotal, threshold) => {
  if (!(threshold > 0)) return { enabled: false, unlocked: false, remaining: 0, percent: 0 };
  return {
    enabled: true,
    unlocked: subtotal >= threshold,
    remaining: Math.max(0, Math.ceil(threshold - subtotal)),
    percent: Math.min(100, Math.floor((subtotal / threshold) * 100)),
  };
};
