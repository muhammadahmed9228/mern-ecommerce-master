import { Router } from "express";
import { requireFeature } from "../../../middleware/feature.middleware.js";
import { bookOrder, downloadAirwayBill, getCities, syncOrderTracking } from "../controllers/courier.controller.js";

// Mounted in admin.routes.js, which only lets admins through
const router = Router();
const guard = requireFeature("courierBooking");

router.get("/couriers/cities", guard, getCities);
router.post("/orders/:id/book-courier", guard, bookOrder);
router.get("/orders/:id/airway-bill", guard, downloadAirwayBill);
router.post("/orders/:id/sync-tracking", guard, syncOrderTracking);

export default router;
