import { Router } from "express";
import { getAdminSettings, getSettings, updateSettings } from "./settings.controller.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";

const router = Router();

router.get("/", getSettings);
router.get("/admin", verifyJWT, authorizeAdmin, getAdminSettings);
router.patch("/", verifyJWT, authorizeAdmin, updateSettings);

export default router;
