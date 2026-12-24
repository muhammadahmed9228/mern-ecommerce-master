import { Router } from "express";
import { createStockAlert } from "./stockAlert.controller.js";
import { requireFeature } from "../../middleware/feature.middleware.js";
import { stockAlertLimiter } from "../../middleware/rateLimiter.middleware.js";

const router = Router();

router.post("/", requireFeature("stockAlerts"), stockAlertLimiter, createStockAlert);

export default router;
