import { Router } from "express";
import {
    createProduct,
    getAllProducts,
    searchProducts,
    getProductById,
    getAdminProductById,
    updateProductById,
    deleteProductById,
    checkSlugAvailability,
    updateProductStock,
    toggleProductFeatured,
    toggleProductStatus,
    bulkUpdateProducts
} from "./product.controller.js";
import { verifyJWT, authorizeAdmin, optionalAuth } from "../../middleware/auth.middleware.js";

const router = Router();

// Public routes
router.route("/").get(optionalAuth, getAllProducts);
router.route("/search").get(searchProducts);
router.route("/check-slug").get(checkSlugAvailability);
router.route("/:id").get(getProductById);

// Admin only routes
router.use(verifyJWT, authorizeAdmin);
router.route("/").post(createProduct);
router.route("/admin/:id").get(getAdminProductById);
router.route("/bulk-action").post(bulkUpdateProducts);
router.route("/:id/stock").patch(updateProductStock);
router.route("/:id/toggle-featured").patch(toggleProductFeatured);
router.route("/:id/toggle-status").patch(toggleProductStatus);
router.route("/:id")
    .patch(verifyJWT, authorizeAdmin, updateProductById)
    .delete(verifyJWT, authorizeAdmin, deleteProductById);

export default router;