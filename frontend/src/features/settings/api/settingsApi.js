import apiClient from "../../../services/apiClient";

export const getSettingsApi = () => apiClient.get("/settings");
