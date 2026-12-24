import { Router } from "express";
import {
    createCategory,
    deleteCategory,
    getAdminCategories,
    getCategories,
    getCategoryBySlug,
    reorderCategories,
    updateCategory
} from "./category.controller.js";
import { verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";

const router = Router();
const adminOnly = [verifyJWT, authorizeAdmin];

router.get("/", getCategories);
router.get("/admin", adminOnly, getAdminCategories);
router.get("/:slug", getCategoryBySlug);

router.use(adminOnly);
router.post("/", createCategory);
router.patch("/reorder", reorderCategories);
router.route("/:id").patch(updateCategory).delete(deleteCategory);

export default router;
