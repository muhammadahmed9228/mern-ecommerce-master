import { Router } from "express";
import { restoreAbandonedCart, saveAbandonedCart, unsubscribeFromReminders } from "./abandonedCart.controller.js";
import { requireFeature } from "../../middleware/feature.middleware.js";
import { abandonedCartLimiter, unsubscribeLimiter } from "../../middleware/rateLimiter.middleware.js";

const router = Router();

// Works with the feature off too: emails that were already sent still link here
router.post("/unsubscribe/:token", unsubscribeLimiter, unsubscribeFromReminders);

router.use(requireFeature("abandonedCart"));
router.post("/", abandonedCartLimiter, saveAbandonedCart);
router.get("/restore/:token", restoreAbandonedCart);

export default router;
