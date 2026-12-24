import mongoose, { Schema } from "mongoose";

const bundleRuleSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 100 },
        slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
        description: { type: String, default: "", trim: true, maxlength: 500 },
        // fixedPrice: exactly this many items for discountValue in total.
        // percent: this many items or more, each discountValue percent off.
        minItems: { type: Number, required: true, min: 2, max: 20 },
        discountType: { type: String, enum: ["fixedPrice", "percent"], required: true },
        discountValue: { type: Number, required: true, min: 0 },
        // A product qualifies if any of the three lists covers it
        eligibleProductIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
        eligibleCollectionIds: [{ type: Schema.Types.ObjectId, ref: "Collection" }],
        eligibleCategoryIds: [{ type: Schema.Types.ObjectId, ref: "Category" }],
        isActive: { type: Boolean, default: true }
    },
    { timestamps: true }
);

export const BundleRule = mongoose.model("BundleRule", bundleRuleSchema);
