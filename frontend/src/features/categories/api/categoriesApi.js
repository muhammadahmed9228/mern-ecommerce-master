import apiClient from "../../../services/apiClient";

export const getCategoryTreeApi = () => apiClient.get("/categories", { params: { tree: true } });
export const getCategoryBySlugApi = (slug) => apiClient.get(`/categories/${slug}`);
