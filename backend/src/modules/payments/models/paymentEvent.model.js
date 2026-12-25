import mongoose, { Schema } from "mongoose";

// Webhooks received with a valid signature. Providers can send one several times.
const paymentEventSchema = new Schema(
    {
        provider: { type: String, required: true },
        eventId: { type: String, required: true },
        type: { type: String, required: true },
        gatewayId: { type: String, default: "" },
        status: { type: String, enum: ["received", "processed", "ignored", "failed"], default: "received" },
        attempts: { type: Number, default: 1 }
    },
    { timestamps: true }
);

paymentEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

export const PaymentEvent = mongoose.model("PaymentEvent", paymentEventSchema);
