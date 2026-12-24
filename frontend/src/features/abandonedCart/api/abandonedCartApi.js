import apiClient from "../../../services/apiClient";

export const saveAbandonedCartApi = (cart) => apiClient.post("/abandoned-carts", cart);
export const restoreAbandonedCartApi = (token) => apiClient.get(`/abandoned-carts/restore/${encodeURIComponent(token)}`);
export const unsubscribeFromRemindersApi = (token) => apiClient.post(`/abandoned-carts/unsubscribe/${encodeURIComponent(token)}`);
