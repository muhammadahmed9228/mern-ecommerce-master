import { Router } from "express";
import { createBundle, deleteBundle, getAdminBundles, getBundleProductPage, getBundles, updateBundle } from "./bundle.controller.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";
import { requireFeature } from "../../middleware/feature.middleware.js";

const router = Router();

router.use(requireFeature("bundleBuilder"));
router.get("/", getBundles);
router.get("/:id/products", getBundleProductPage);

// Admin-only routes
router.use(verifyJWT, authorizeAdmin);
router.get("/admin", getAdminBundles); // Includes inactive bundles
router.post("/", createBundle);
router.route("/:id").patch(updateBundle).delete(deleteBundle);

export default router;
