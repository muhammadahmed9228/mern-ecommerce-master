import mongoose, { Schema } from "mongoose";

// One row per message, so an order never sends the same update twice
const whatsappMessageSchema = new Schema(
    {
        order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
        event: { type: String, enum: ["placed", "dispatched", "delivered"], required: true },
        status: { type: String, enum: ["sending", "accepted", "sent", "delivered", "read", "failed"], default: "sending" }, // From "sent" on, told by Meta's webhook
        messageId: { type: String, default: "" }, // From Meta
        error: { type: String, default: "" }
    },
    { timestamps: true }
);

whatsappMessageSchema.index({ order: 1, event: 1 }, { unique: true });
whatsappMessageSchema.index({ messageId: 1 });

export const WhatsAppMessage = mongoose.model("WhatsAppMessage", whatsappMessageSchema);
