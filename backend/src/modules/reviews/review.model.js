import mongoose, { Schema } from "mongoose";

export const REVIEW_STATUSES = ["pending", "approved", "rejected"];

const reviewSchema = new Schema(
    {
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
        name: { type: String, required: true, trim: true, maxlength: 80 },
        email: { type: String, required: true, lowercase: true, trim: true }, // Never sent to the storefront
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String, required: true, trim: true, maxlength: 2000 },
        images: [String],
        imageFileIds: [String], // ImageKit ids, needed to delete the files
        isVerifiedPurchase: { type: Boolean, default: false },
        status: { type: String, enum: REVIEW_STATUSES, default: "pending" }
    },
    { timestamps: true }
);

reviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });
// One review per product and email. A rejected review doesn't use it up.
reviewSchema.index(
    { productId: 1, email: 1 },
    { unique: true, partialFilterExpression: { status: { $in: ["pending", "approved"] } } }
);

export const Review = mongoose.model("Review", reviewSchema);
