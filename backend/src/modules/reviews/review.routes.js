import { Router } from "express";
import {
    createReview,
    deleteReview,
    getAdminReviews,
    getProductReviews,
    updateReviewStatus
} from "./review.controller.js";
import { optionalAuth, verifyJWT, authorizeAdmin } from "../../middleware/auth.middleware.js";
import { requireFeature } from "../../middleware/feature.middleware.js";
import { upload } from "../../middleware/multer.middleware.js";
import { reviewLimiter } from "../../middleware/rateLimiter.middleware.js";
import { ApiError } from "../../utils/ApiError.js";

const MAX_PHOTOS = 4;

// Photos are sent with the review, so nothing is stored for a review that is
// refused, and there is no open upload endpoint.
const receivePhotos = (req, res, next) => upload.array("images", MAX_PHOTOS)(req, res, (error) => {
    if (!error) return next();
    const messages = {
        LIMIT_FILE_SIZE: "Each photo must be 5MB or less",
        LIMIT_UNEXPECTED_FILE: `You can add up to ${MAX_PHOTOS} photos`
    };
    return next(new ApiError(400, messages[error.code] || error.message));
});

const router = Router();

router.use(requireFeature("photoReviews"));
router.get("/product/:productId", getProductReviews);
router.post("/", reviewLimiter, optionalAuth, receivePhotos, createReview);

// Admin-only routes
router.use(verifyJWT, authorizeAdmin);
router.get("/", getAdminReviews);
router.route("/:id").patch(updateReviewStatus).delete(deleteReview);

export default router;
