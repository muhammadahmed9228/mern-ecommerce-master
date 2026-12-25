import apiClient from "../../../services/apiClient";

// Resolves to { checkoutUrl, reference, status }. The amount isn't sent: the
// server takes it from the order.
export const initiatePaymentApi = (orderNumber) => apiClient.post("/payments/initiate", { orderNumber });

// Asks the server to check with the payment provider
export const verifyPaymentApi = (orderNumber) => apiClient.get(`/payments/verify/${encodeURIComponent(orderNumber)}`);
