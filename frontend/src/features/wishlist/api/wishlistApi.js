import apiClient from "../../../services/apiClient";

export const getWishlistApi = () => apiClient.get("/wishlist");
export const addToWishlistApi = (productId) => apiClient.post("/wishlist", { productId });
export const mergeWishlistApi = (productIds) => apiClient.post("/wishlist/merge", { productIds });
export const removeFromWishlistApi = (productId) => apiClient.delete(`/wishlist/${productId}`);
