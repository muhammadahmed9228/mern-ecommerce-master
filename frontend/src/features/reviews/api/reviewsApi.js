import apiClient from "../../../services/apiClient";

export const getProductReviewsApi = (productId, params) => apiClient.get(`/reviews/product/${productId}`, { params });

// `fields` are text values, `photos` are File objects
export const createReviewApi = (fields, photos) => {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) formData.append(name, value);
  for (const photo of photos) formData.append("images", photo);
  return apiClient.post("/reviews", formData, { headers: { "Content-Type": "multipart/form-data" } });
};
