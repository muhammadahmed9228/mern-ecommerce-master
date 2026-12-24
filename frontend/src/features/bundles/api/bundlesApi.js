import apiClient from "../../../services/apiClient";

export const getBundlesApi = () => apiClient.get("/bundles");
export const getBundleProductsApi = (id, page) => apiClient.get(`/bundles/${id}/products`, { params: { page } });
