import { ApiError } from "../../../utils/ApiError.js";
import { ApiResponse } from "../../../utils/ApiResponse.js";
import { asyncHandler } from "../../../utils/asyncHandler.js";
import { getPagination } from "../../../utils/pagination.js";
import { optionalText } from "../../../utils/validate.js";
import { POST_STATUSES } from "../models/blogPost.model.js";
import { createPost, deletePost, getPost, getPublishedPost, listAllPosts, listPublishedPosts, updatePost } from "../services/blog.service.js";

export const getPosts = asyncHandler(async (req, res) => {
    const tag = optionalText(req.query.tag, "tag", 40);
    const posts = await listPublishedPosts(tag, getPagination(req.query, { defaultLimit: 9, maxLimit: 50 }));
    return res.status(200).json(new ApiResponse(200, posts, "Articles fetched successfully"));
});

export const getPostBySlug = asyncHandler(async (req, res) => {
    return res.status(200).json(new ApiResponse(200, await getPublishedPost(req.params.slug), "Article fetched successfully"));
});

export const getAdminPosts = asyncHandler(async (req, res) => {
    const { status } = req.query;
    if (status && !POST_STATUSES.includes(status)) throw new ApiError(400, `status must be one of: ${POST_STATUSES.join(", ")}`);
    const posts = await listAllPosts(status, getPagination(req.query, { defaultLimit: 20 }));
    return res.status(200).json(new ApiResponse(200, posts, "Articles fetched successfully"));
});

export const getAdminPost = asyncHandler(async (req, res) => {
    return res.status(200).json(new ApiResponse(200, await getPost(req.params.id), "Article fetched successfully"));
});

export const createBlogPost = asyncHandler(async (req, res) => {
    return res.status(201).json(new ApiResponse(201, await createPost(req.body), "Article created successfully"));
});

export const updateBlogPost = asyncHandler(async (req, res) => {
    return res.status(200).json(new ApiResponse(200, await updatePost(req.params.id, req.body), "Article updated successfully"));
});

export const deleteBlogPost = asyncHandler(async (req, res) => {
    await deletePost(req.params.id);
    return res.status(200).json(new ApiResponse(200, {}, "Article deleted successfully"));
});
