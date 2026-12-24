// The server applies the same rule and adds the gift itself when the order is
// placed (backend/src/modules/settings/freeGift.service.js). `freeGift` comes
// from the store settings and is null while there is no gift to give.
export const getFreeGift = (cartAmount, freeGift) => {
  if (!freeGift || cartAmount <= 0) return { enabled: false, unlocked: false, remaining: 0, percent: 0, quantity: 0 };
  const { minCartAmount, maxQuantityPerOrder, product } = freeGift;
  return {
    enabled: true,
    product,
    unlocked: cartAmount >= minCartAmount,
    remaining: Math.max(0, Math.ceil(minCartAmount - cartAmount)),
    percent: Math.min(100, Math.floor((cartAmount / minCartAmount) * 100)),
    quantity: Math.min(maxQuantityPerOrder, product.available, Math.floor(cartAmount / minCartAmount)),
  };
};
