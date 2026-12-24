import apiClient from "../../../services/apiClient";

export const createStockAlertApi = (data) => apiClient.post("/stock-alerts", data);
