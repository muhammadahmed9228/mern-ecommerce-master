import mongoose, { Schema } from "mongoose";

const stockAlertSchema = new Schema(
    {
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        variantKey: { type: String, required: true }, // The size's SKU, since stock is kept per size
        email: { type: String, required: true, lowercase: true, trim: true },
        phone: { type: String, default: "", trim: true },
        notified: { type: Boolean, default: false },
        notifiedAt: { type: Date, default: null }
    },
    { timestamps: true }
);

// One pending alert per size and email. Once notified, a customer can ask again.
stockAlertSchema.index(
    { productId: 1, variantKey: 1, email: 1 },
    { unique: true, partialFilterExpression: { notified: false } }
);

export const StockAlert = mongoose.model("StockAlert", stockAlertSchema);
