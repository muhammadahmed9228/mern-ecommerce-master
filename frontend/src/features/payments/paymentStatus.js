// What the return page shows. Only the server's answer decides whether an order
// is paid; `wasCancelled` comes from the address bar and only picks the wording
// for a payment that is still open.
export const getPaymentView = (payment, { wasCancelled = false } = {}) => {
  if (!payment) return "checking";
  const { paymentStatus, orderStatus, needsReview, lastTryDeclined } = payment;
  if (paymentStatus === "refunded") return "refunded";
  if (paymentStatus === "paid") return orderStatus === "Cancelled" ? "paidTooLate" : "paid";
  if (needsReview) return "review";
  if (orderStatus === "Cancelled") return "closed";
  if (paymentStatus === "failed" || lastTryDeclined) return "failed";
  if (paymentStatus === "unpaid") return "notStarted";
  return wasCancelled ? "cancelled" : "pending";
};

const POLL_DELAYS = [2000, 2000, 3000, 3000, 5000, 5000, 8000, 8000, 12000, 12000];

// Milliseconds until the next automatic check, or null when it is time to stop
export const getPollDelay = (view, checks) =>
  (["checking", "pending"].includes(view) ? POLL_DELAYS[checks - 1] ?? null : null);

// The customer is only ever sent to a secure address
export const isCheckoutUrl = (value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const METHOD_LABELS = { COD: "Cash on delivery", BANK_TRANSFER: "Bank transfer", ONLINE: "Online payment" };
const STATUS_LABELS = { unpaid: "Not paid", pending: "Not paid yet", paid: "Paid", failed: "Payment failed", refunded: "Refunded" };

export const getMethodLabel = ({ paymentMethod }) => METHOD_LABELS[paymentMethod] || METHOD_LABELS.COD;

// Null for COD and bank transfers, whose payments the store follows itself
export const getStatusLabel = ({ paymentMethod, paymentStatus }) =>
  (paymentMethod === "ONLINE" ? STATUS_LABELS[paymentStatus] || STATUS_LABELS.unpaid : null);

export const isAwaitingPayment = ({ paymentMethod, paymentStatus, status }) =>
  paymentMethod === "ONLINE" && status === "Pending" && !["paid", "refunded"].includes(paymentStatus);
