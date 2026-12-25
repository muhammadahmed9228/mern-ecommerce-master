import express, { Router } from "express";
import { verifyJWT } from "../../../middleware/auth.middleware.js";
import { initiatePaymentLimiter, paymentWebhookLimiter, verifyPaymentLimiter } from "../../../middleware/rateLimiter.middleware.js";
import { initiatePayment, receiveWebhook, verifyPayment } from "../controllers/payment.controller.js";

// Mounted before the CORS check, body parsers and CSRF check in app.js. The
// provider's server has no origin or cookie, and the signature covers the
// exact bytes, so the body must arrive here unread.
export const paymentWebhookRouter = Router();
paymentWebhookRouter.post(
    "/:provider",
    paymentWebhookLimiter,
    express.raw({ type: () => true, limit: "100kb" }),
    receiveWebhook
);

// The service checks the feature flag: payments that were already started can
// still be verified after it is switched off.
const router = Router();
router.use(verifyJWT);
router.post("/initiate", initiatePaymentLimiter, initiatePayment);
router.get("/verify/:orderNumber", verifyPaymentLimiter, verifyPayment);

export default router;
