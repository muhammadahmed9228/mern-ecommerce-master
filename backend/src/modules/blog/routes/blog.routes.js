import { Router } from "express";
import { requireFeature } from "../../../middleware/feature.middleware.js";
import {
    createBlogPost, deleteBlogPost, getAdminPost, getAdminPosts, getPostBySlug, getPosts, updateBlogPost
} from "../controllers/blog.controller.js";

const router = Router();
router.use(requireFeature("blog"));
router.get("/", getPosts);
router.get("/:slug", getPostBySlug);

// Mounted in admin.routes.js, which only lets admins through
export const adminBlogRouter = Router();
adminBlogRouter.use(requireFeature("blog"));
adminBlogRouter.route("/").get(getAdminPosts).post(createBlogPost);
adminBlogRouter.route("/:id").get(getAdminPost).patch(updateBlogPost).delete(deleteBlogPost);

export default router;
