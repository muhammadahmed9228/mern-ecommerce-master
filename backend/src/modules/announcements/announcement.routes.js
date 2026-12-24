import { Router } from "express";
import { getActiveAnnouncement, getAnnouncements, upsertAnnouncement, toggleAnnouncementStatus, deleteAnnouncement } from "./announcement.controller.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";
import { requireFeature } from "../../middleware/feature.middleware.js";

const router = Router();

router.use(requireFeature("announcements"));
router.get("/active", getActiveAnnouncement);
router.use(verifyJWT, authorizeAdmin);
router.get("/", getAnnouncements);
router.put("/", upsertAnnouncement);
router.post("/", upsertAnnouncement);
router.patch("/:id/toggle-status", toggleAnnouncementStatus);
router.delete("/:id", deleteAnnouncement);

export default router;
