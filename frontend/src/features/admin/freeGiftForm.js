export const MAX_GIFTS = 10; // Same limit as the server

const isAmount = (value) => value.trim() !== "" && Number.isFinite(Number(value));

// `gift` holds the form values: { enabled, minCartAmount, maxQuantityPerOrder, product }
export const getGiftErrors = ({ enabled, minCartAmount, maxQuantityPerOrder, product }) => {
  const errors = {};
  const quantity = Number(maxQuantityPerOrder);
  if (!isAmount(minCartAmount) || Number(minCartAmount) < (enabled ? 0.01 : 0)) errors.amount = "Enter an amount above 0.";
  if (!isAmount(maxQuantityPerOrder) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_GIFTS) errors.quantity = `Enter a whole number from 1 to ${MAX_GIFTS}.`;
  if (enabled && !product) errors.product = "Choose the gift.";
  else if (enabled && (product.isDeleted || !product.published)) errors.product = "This product isn't published, so it can't be given away.";
  return errors;
};
