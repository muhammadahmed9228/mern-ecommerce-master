import express, { Router } from "express";
import { whatsappWebhookLimiter } from "../../middleware/rateLimiter.middleware.js";
import { receiveReports, verifyWebhook } from "./whatsapp.controller.js";

// Mounted before the CORS check, body parsers and CSRF check in app.js, like
// the payment webhooks: Meta's servers have no origin or cookie, and the
// signature covers the exact bytes. Meta's messages can be up to 3 MB.
const router = Router();
router.use(whatsappWebhookLimiter);
router.get("/", verifyWebhook);
router.post("/", express.raw({ type: () => true, limit: "3mb" }), receiveReports);

export default router;
