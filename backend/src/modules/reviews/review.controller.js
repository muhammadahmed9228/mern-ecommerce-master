import mongoose from "mongoose";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { getPagination } from "../../utils/pagination.js";
import { isEmail, isObjectIdString, requireText } from "../../utils/validate.js";
import { deleteImageKitFile, uploadImageKitFile } from "../../services/imagekit.service.js";
import { Order } from "../orders/order.model.js";
import { Product } from "../products/product.model.js";
import { Review, REVIEW_STATUSES } from "./review.model.js";

const PUBLIC_FIELDS = "name rating comment images isVerifiedPurchase createdAt";
const DUPLICATE_MESSAGE = "You've already reviewed this product";

// The upload filter trusts the browser's file type; this checks the contents.
const isImage = ({ buffer }) =>
    buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
    buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ||
    (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP");

const hasReceivedProduct = async (productId, email, userId) => Boolean(await Order.exists({
    status: "Delivered",
    "items.productId": productId,
    $or: [{ "customerInfo.email": email }, ...(userId ? [{ userRef: userId }] : [])]
}));

const deleteFiles = async (fileIds) => {
    const results = await Promise.allSettled(fileIds.map(deleteImageKitFile));
    for (const { reason } of results.filter((result) => result.status === "rejected")) {
        console.error("Review image cleanup failed:", reason);
    }
};

const uploadPhotos = async (files) => {
    const results = await Promise.allSettled(files.map((file) => uploadImageKitFile(file, "reviews")));
    const uploaded = results.filter((result) => result.status === "fulfilled").map((result) => result.value);
    if (uploaded.length < files.length) {
        await deleteFiles(uploaded.map((image) => image.fileId));
        throw new ApiError(502, "Your photos couldn't be uploaded. Please try again.");
    }
    return uploaded;
};

export const getProductReviews = asyncHandler(async (req, res) => {
    const { productId } = req.params;
    if (!isObjectIdString(productId)) throw new ApiError(400, "Invalid product id");
    const { page, limit, skip } = getPagination(req.query, { defaultLimit: 6, maxLimit: 24 });

    const approved = { productId, status: "approved" };
    const filter = req.query.photos === "true" ? { ...approved, "images.0": { $exists: true } } : approved;
    const [reviews, total, ratings, photoCount] = await Promise.all([
        Review.find(filter).select(PUBLIC_FIELDS).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        Review.countDocuments(filter),
        Review.aggregate([
            { $match: { productId: new mongoose.Types.ObjectId(productId), status: "approved" } },
            { $group: { _id: "$rating", count: { $sum: 1 } } }
        ]),
        Review.countDocuments({ ...approved, "images.0": { $exists: true } })
    ]);

    // The summary always covers every approved review, whatever the filter
    const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, ...Object.fromEntries(ratings.map(({ _id, count }) => [_id, count])) };
    const count = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
    const points = Object.entries(breakdown).reduce((sum, [rating, value]) => sum + rating * value, 0);
    return res.status(200).json(new ApiResponse(200, {
        reviews,
        total,
        page,
        pages: Math.ceil(total / limit),
        summary: { average: count ? Math.round((points / count) * 10) / 10 : 0, count, breakdown, photoCount }
    }, "Reviews fetched successfully"));
});

export const createReview = asyncHandler(async (req, res) => {
    const body = req.body || {};
    const files = req.files || [];
    const { productId } = body;
    const rating = Number(body.rating); // Multipart fields arrive as text

    if (!isObjectIdString(productId)) throw new ApiError(400, "A valid productId is required");
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, "Choose a rating from 1 to 5 stars");
    const name = requireText(body.name || req.user?.name, "Name", 80);
    const comment = requireText(body.comment, "Review", 2000);
    // Signed-in customers always review as themselves
    const email = String(req.user?.email || body.email || "").trim().toLowerCase();
    if (!isEmail(email)) throw new ApiError(400, "Enter a valid email address");
    if (!files.every(isImage)) throw new ApiError(400, "Only JPG, PNG, and WEBP images are allowed");

    if (!(await Product.exists({ _id: productId, published: true, isDeleted: { $ne: true } }))) {
        throw new ApiError(404, "Product not found");
    }
    if (await Review.exists({ productId, email, status: { $ne: "rejected" } })) throw new ApiError(409, DUPLICATE_MESSAGE);

    const isVerifiedPurchase = await hasReceivedProduct(productId, email, req.user?._id);
    const photos = await uploadPhotos(files);
    try {
        await Review.create({
            productId,
            userId: req.user?._id || null,
            name,
            email,
            rating,
            comment,
            images: photos.map((photo) => photo.url),
            imageFileIds: photos.map((photo) => photo.fileId),
            isVerifiedPurchase
        });
    } catch (error) {
        await deleteFiles(photos.map((photo) => photo.fileId));
        if (error?.code === 11000) throw new ApiError(409, DUPLICATE_MESSAGE);
        throw error;
    }
    // Says nothing about past orders, since a guest can type in any email
    return res.status(201).json(new ApiResponse(201, { status: "pending" }, "Thank you. Your review will appear once it's approved."));
});

export const getAdminReviews = asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req.query);
    const filter = REVIEW_STATUSES.includes(req.query.status) ? { status: req.query.status } : {};
    const [reviews, total, counts] = await Promise.all([
        Review.find(filter).select("-imageFileIds").populate("productId", "name thumbnail").sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        Review.countDocuments(filter),
        Promise.all(REVIEW_STATUSES.map(async (status) => [status, await Review.countDocuments({ status })]))
    ]);
    return res.status(200).json(new ApiResponse(200, {
        reviews: reviews.map(({ productId: product, ...review }) => ({ ...review, product })),
        total,
        statusCounts: Object.fromEntries(counts),
        page,
        pages: Math.ceil(total / limit)
    }, "Reviews fetched successfully"));
});

export const updateReviewStatus = asyncHandler(async (req, res) => {
    const { status } = req.body || {};
    if (!REVIEW_STATUSES.includes(status)) throw new ApiError(400, `status must be one of: ${REVIEW_STATUSES.join(", ")}`);
    const review = isObjectIdString(req.params.id) && await Review.findById(req.params.id);
    if (!review) throw new ApiError(404, "Review not found");
    review.status = status;
    try {
        await review.save();
    } catch (error) {
        if (error?.code === 11000) throw new ApiError(409, "This customer has a newer review for the same product");
        throw error;
    }
    return res.status(200).json(new ApiResponse(200, { _id: review._id, status }, "Review updated successfully"));
});

export const deleteReview = asyncHandler(async (req, res) => {
    const review = isObjectIdString(req.params.id) && await Review.findByIdAndDelete(req.params.id);
    if (!review) throw new ApiError(404, "Review not found");
    await deleteFiles(review.imageFileIds);
    return res.status(200).json(new ApiResponse(200, {}, "Review deleted successfully"));
});
