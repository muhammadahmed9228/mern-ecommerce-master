import apiClient from "../../../services/apiClient";

export const getPostsApi = (params) => apiClient.get("/blog", { params });
export const getPostApi = (slug) => apiClient.get(`/blog/${encodeURIComponent(slug)}`);
