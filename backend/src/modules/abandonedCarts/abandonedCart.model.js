import mongoose, { Schema } from "mongoose";

const RETENTION_SECONDS = 90 * 24 * 60 * 60;

const itemSchema = new Schema(
    {
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        name: { type: String, required: true },
        sku: { type: String, required: true },
        color: { type: String, required: true },
        size: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true },
        customMeasurements: { type: Schema.Types.Mixed, default: null },
        bundle: { ruleId: { type: String }, groupId: { type: String } }
    },
    { _id: false }
);

const abandonedCartSchema = new Schema(
    {
        // Random id kept by the customer's browser. Saves are matched on it, not
        // on the email, so nobody can overwrite a cart by typing someone's email.
        checkoutId: { type: String, required: true },
        email: { type: String, default: "", lowercase: true, trim: true },
        phone: { type: String, default: "" },
        items: { type: [itemSchema], required: true },
        subtotal: { type: Number, required: true },
        recoveryToken: { type: String, required: true, unique: true },
        reminderSentAt: { type: Date, default: null },
        reminderAttempts: { type: Number, default: 0 }, // Emails that couldn't be sent
        nextReminderAt: { type: Date, default: null }, // Set to leave the cart alone until then
        recovered: { type: Boolean, default: false }
    },
    { timestamps: true }
);

abandonedCartSchema.index({ checkoutId: 1 }, { unique: true, partialFilterExpression: { recovered: false } });
abandonedCartSchema.index({ email: 1, reminderSentAt: 1 });
abandonedCartSchema.index({ recovered: 1, reminderSentAt: 1, updatedAt: 1 }); // Finding carts to remind
// Contact details of people who never ordered aren't kept forever
abandonedCartSchema.index({ updatedAt: 1 }, { expireAfterSeconds: RETENTION_SECONDS });

export const AbandonedCart = mongoose.model("AbandonedCart", abandonedCartSchema);
