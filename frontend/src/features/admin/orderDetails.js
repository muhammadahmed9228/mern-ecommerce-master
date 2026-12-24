// Orders from before the discount was a setting always had 100 off
export const getBankDiscount = (order) =>
  (order.paymentMethod === "BANK_TRANSFER" ? order.pricing?.bankTransferDiscount ?? 100 : 0);

// Cancelling puts stock back, except for sizes that no longer exist
export const getStockWarning = ({ stockNotReturned } = {}) =>
  (stockNotReturned?.length ? `Not put back in stock, because the size no longer exists: ${stockNotReturned.join(", ")}` : null);
