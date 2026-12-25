import apiClient from "../../../services/apiClient";

export const getDashboardStatsApi = () => {
    return apiClient.get("/admin/dashboard");
};

export const getAnalyticsApi = (range) => apiClient.get("/admin/analytics", { params: { range } });

// Admin List APIs
export const getAdminProductsApi = (params) => apiClient.get("/products", { params });
export const getAdminOrdersApi = (params) => apiClient.get("/orders", { params });
export const getAdminCustomersApi = (params) => apiClient.get("/customers", { params });

// Resolves to the CSV text
export const exportOrdersApi = (params) => apiClient.get("/admin/orders/export", { params: { ...params, format: "csv" }, responseType: "text" });

// Courier booking
export const getOrderApi = (id) => apiClient.get(`/orders/${id}`);
export const getCourierCitiesApi = () => apiClient.get("/admin/couriers/cities");
export const bookCourierApi = (id, booking) => apiClient.post(`/admin/orders/${id}/book-courier`, booking);
export const syncTrackingApi = (id) => apiClient.post(`/admin/orders/${id}/sync-tracking`);

// Resolves to the PDF. Errors arrive as a file too, so their message is read from it.
export const getAirwayBillApi = (id) =>
  apiClient.get(`/admin/orders/${id}/airway-bill`, { responseType: "blob" }).catch(async (error) => {
    const answer = await error.data?.text?.().then(JSON.parse).catch(() => null);
    throw { ...error, message: answer?.message || error.message };
  });

// Admin Action APIs
export const updateOrderStatusApi = (id, status) => apiClient.patch(`/orders/${id}/status`, { status });
export const updateOrderFulfillmentApi = (id, fulfillment) => apiClient.patch(`/orders/${id}/fulfillment`, fulfillment);
export const createProductApi = (productData) => apiClient.post("/products", productData);
export const checkProductSlugApi = (slug) => apiClient.get("/products/check-slug", { params: { slug } });

export const uploadImageApi = (imageFile) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp"];
  const extension = imageFile.name.slice(imageFile.name.lastIndexOf(".")).toLowerCase();

  if (!allowedTypes.includes(imageFile.type) || !allowedExtensions.includes(extension)) {
    return Promise.reject(new Error("Only JPG, JPEG, PNG, and WEBP images are allowed."));
  }

  if (imageFile.size > 5 * 1024 * 1024) {
    return Promise.reject(new Error("Image size must be 5MB or less."));
  }

  const formData = new FormData();
  formData.append("image", imageFile);
  return apiClient.post("/uploads/images", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// Store settings
export const getAdminSettingsApi = () => apiClient.get("/settings/admin");
export const updateSettingsApi = (changes) => apiClient.patch("/settings", changes);

// Category APIs
export const getAdminCategoriesApi = () => apiClient.get("/categories/admin");
export const createCategoryApi = (data) => apiClient.post("/categories", data);
export const updateCategoryApi = (id, data) => apiClient.patch(`/categories/${id}`, data);
export const reorderCategoriesApi = (ids) => apiClient.patch("/categories/reorder", { ids });
export const deleteCategoryApi = (id, params) => apiClient.delete(`/categories/${id}`, { params });

// Bundle APIs
export const getAdminBundlesApi = () => apiClient.get("/bundles/admin");
export const createBundleApi = (data) => apiClient.post("/bundles", data);
export const updateBundleApi = (id, data) => apiClient.patch(`/bundles/${id}`, data);
export const deleteBundleApi = (id) => apiClient.delete(`/bundles/${id}`);

// Review APIs
export const getAdminReviewsApi = (params) => apiClient.get("/reviews", { params });
export const updateReviewStatusApi = (id, status) => apiClient.patch(`/reviews/${id}`, { status });
export const deleteReviewApi = (id) => apiClient.delete(`/reviews/${id}`);

// Journal APIs
export const getAdminPostsApi = (params) => apiClient.get("/admin/blog", { params });
export const getAdminPostApi = (id) => apiClient.get(`/admin/blog/${id}`);
export const createPostApi = (data) => apiClient.post("/admin/blog", data);
export const updatePostApi = (id, data) => apiClient.patch(`/admin/blog/${id}`, data);
export const deletePostApi = (id) => apiClient.delete(`/admin/blog/${id}`);

// Lookbook APIs
export const getAdminLookbooksApi = () => apiClient.get("/lookbooks/admin");
export const createLookbookApi = (data) => apiClient.post("/lookbooks", data);
export const updateLookbookApi = (id, data) => apiClient.patch(`/lookbooks/${id}`, data);
export const deleteLookbookApi = (id) => apiClient.delete(`/lookbooks/${id}`);

// Hero Slide APIs
export const getHeroSlidesApi = (params) => apiClient.get("/home/hero-slides", {params});
export const createHeroSlideApi = (data) => apiClient.post("/home/hero-slides", data);
export const deleteHeroSlideApi = (id) => apiClient.delete(`/home/hero-slides/${id}`);
export const updateHeroSlideApi = (id, data) => apiClient.patch(`/home/hero-slides/${id}`, data);

//update, delete product (admin)
export const getAdminProductByIdApi = (id) => apiClient.get(`/products/admin/${id}`); // Drafts too
export const updateProductApi = (id, productData) => apiClient.patch(`/products/${id}`, productData);
export const deleteProductApi = (id) => apiClient.delete(`/products/${id}`);
export const updateProductStockApi = (id, data) => apiClient.patch(`/products/${id}/stock`, data);
export const toggleProductFeaturedApi = (id) => apiClient.patch(`/products/${id}/toggle-featured`);
export const toggleProductStatusApi = (id) => apiClient.patch(`/products/${id}/toggle-status`);
export const bulkUpdateProductsApi = (data) => apiClient.post("/products/bulk-action", data);

// Collection APIs
export const getAdminCollectionsApi = (params) => apiClient.get("/collections", { params });
export const createCollectionApi = (data) => apiClient.post("/collections", data);
export const updateCollectionApi = (id, data) => apiClient.patch(`/collections/${id}`, data);
export const deleteCollectionApi = (id) => apiClient.delete(`/collections/${id}`);

//delete order
export const deleteOrderApi = (id) => apiClient.delete(`/orders/${id}`);

export const getPublicHomeSectionsApi = (params) => apiClient.get("/home-sections", {params}); // <--- Restored this line!
export const getPublicHomeSectionsWithProductsApi = () => apiClient.get("/home-sections/with-products");
// Home Sections APIs (Dynamic Homepage)
export const getAdminHomeSectionsApi = (params) => apiClient.get("/home-sections", {params});
export const createHomeSectionApi = (data) => apiClient.post("/home-sections", data);
export const updateHomeSectionApi = (id, data) => apiClient.patch(`/home-sections/${id}`, data);
export const deleteHomeSectionApi = (id) => apiClient.delete(`/home-sections/${id}`);

// Announcement APIs
export const getAdminAnnouncementsApi = (params) => apiClient.get("/announcements", { params });
export const saveAnnouncementApi = (data) => {
    if (data.id) return apiClient.put(`/announcements`, data);
    return apiClient.post("/announcements", data);
};
export const deleteAnnouncementApi = (id) => apiClient.delete(`/announcements/${id}`);
export const toggleAnnouncementStatusApi = (id) => apiClient.patch(`/announcements/${id}/toggle-status`);

// Coupon APIs
export const getCouponsApi = (params) => apiClient.get("/coupons", { params });
export const createCouponApi = (data) => apiClient.post("/coupons", data);
export const updateCouponApi = (id, data) => apiClient.patch(`/coupons/${id}`, data);
export const deleteCouponApi = (id) => apiClient.delete(`/coupons/${id}`);
export const toggleCouponStatusApi = (id) => apiClient.patch(`/coupons/${id}/toggle-status`);
