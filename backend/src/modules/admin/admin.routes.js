import { Router } from "express";
import { getDashboardStats } from "./admin.controller.js";
import { getAdminAnalytics } from "./analytics.controller.js";
import { exportOrders } from "../orders/order.export.js";
import { adminBlogRouter } from "../blog/routes/blog.routes.js";
import courierRouter from "../couriers/routes/courier.routes.js";
import { requireFeature } from "../../middleware/feature.middleware.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";

const router = Router();

// All admin routes strictly require authentication and admin authorization
router.use(verifyJWT, authorizeAdmin);

router.route("/dashboard").get(getDashboardStats);
router.get("/analytics", requireFeature("advancedAnalytics"), getAdminAnalytics);
router.get("/orders/export", requireFeature("courierExport"), exportOrders);
router.use("/blog", adminBlogRouter);
router.use(courierRouter);

export default router;