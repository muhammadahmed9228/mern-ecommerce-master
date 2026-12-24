const STORAGE_KEY = "checkoutId";

let checkoutId = null;

// One random ID per checkout, so saving again updates the same cart
export const getCheckoutId = () => {
  if (checkoutId) return checkoutId;
  try {
    checkoutId = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage is blocked: the ID lasts until the page is closed
  }
  if (!checkoutId) {
    checkoutId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    try {
      localStorage.setItem(STORAGE_KEY, checkoutId);
    } catch {
      // As above
    }
  }
  return checkoutId;
};

// Called once the order is placed: the next cart is a new one
export const clearCheckoutId = () => {
  checkoutId = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored
  }
};
