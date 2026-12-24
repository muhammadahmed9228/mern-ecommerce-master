import apiClient from "../../../services/apiClient";

export const trackOrderApi = (orderNumber, emailOrPhone) =>
  apiClient.post("/orders/track", { orderNumber, emailOrPhone });
