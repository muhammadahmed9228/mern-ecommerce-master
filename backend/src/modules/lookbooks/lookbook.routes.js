import { Router } from "express";
import {
    createLookbook,
    deleteLookbook,
    getAdminLookbooks,
    getLookbooks,
    updateLookbook
} from "./lookbook.controller.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";
import { requireFeature } from "../../middleware/feature.middleware.js";

const router = Router();

router.use(requireFeature("shoppableLookbook"));
router.get("/", getLookbooks);

// Admin-only routes
router.use(verifyJWT, authorizeAdmin);
router.get("/admin", getAdminLookbooks); // Includes inactive lookbooks
router.post("/", createLookbook);
router.route("/:id").patch(updateLookbook).delete(deleteLookbook);

export default router;
