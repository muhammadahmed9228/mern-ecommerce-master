import apiClient from "../../../services/apiClient";

export const getLookbooksApi = () => apiClient.get("/lookbooks");
