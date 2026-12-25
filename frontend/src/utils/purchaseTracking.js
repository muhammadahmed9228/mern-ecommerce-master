import { trackPurchase } from "./analytics";

const TRACKED_KEY = "trackedOrder";
const PENDING_KEY = "pendingPurchase";

// Once per order, even if the page is reloaded
export const trackPurchaseOnce = (purchase) => {
  try {
    if (sessionStorage.getItem(TRACKED_KEY) === purchase.orderId) return;
    sessionStorage.setItem(TRACKED_KEY, purchase.orderId);
  } catch {
    // Storage is blocked: the order number still lets both services drop repeats
  }
  trackPurchase(purchase);
};

// An online order only counts as a purchase once it is paid, which the browser
// learns after leaving for the payment page and coming back.
export const savePendingPurchase = (purchase) => {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(purchase));
  } catch {
    // Not tracked then
  }
};

export const trackPendingPurchase = (orderNumber) => {
  try {
    const purchase = JSON.parse(sessionStorage.getItem(PENDING_KEY));
    if (purchase?.orderId !== orderNumber) return;
    sessionStorage.removeItem(PENDING_KEY);
    trackPurchaseOnce(purchase);
  } catch {
    // Nothing usable was saved
  }
};
