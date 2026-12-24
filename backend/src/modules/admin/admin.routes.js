import { Router } from "express";
import { getDashboardStats } from "./admin.controller.js";
import { getAdminAnalytics } from "./analytics.controller.js";
import { exportOrders } from "../orders/order.export.js";
import { requireFeature } from "../../middleware/feature.middleware.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";

const router = Router();

// All admin routes strictly require authentication and admin authorization
router.use(verifyJWT, authorizeAdmin);

router.route("/dashboard").get(getDashboardStats);
router.get("/analytics", requireFeature("advancedAnalytics"), getAdminAnalytics);
router.get("/orders/export", requireFeature("courierExport"), exportOrders);

export default router;