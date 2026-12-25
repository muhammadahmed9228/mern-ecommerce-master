import mongoose, { Schema } from "mongoose";

export const TRANSACTION_STATUSES = ["created", "pending", "paid", "failed", "refunded"];

// One attempt to pay for an order. The amount never changes after creation.
// Card numbers and customer details from the provider are never saved here.
const paymentTransactionSchema = new Schema(
    {
        order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
        orderNumber: { type: String, required: true },
        user: { type: Schema.Types.ObjectId, ref: "User", required: true },
        provider: { type: String, required: true },
        reference: { type: String, required: true, unique: true }, // Ours
        gatewayId: { type: String }, // Theirs. Missing until the session exists there
        amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger }, // Paisa or cents
        currency: { type: String, required: true },
        // "created" until the provider has a session for it
        status: { type: String, enum: TRANSACTION_STATUSES, default: "created" },
        lockedUntil: { type: Date, default: null }, // While a session is being created
        sessionExpiresAt: { type: Date, default: null }, // When the last checkout link stops working
        gateway: {
            state: { type: String, default: "" },
            isHeld: { type: Boolean, default: false }, // Money is set aside, but not collected
            chargeId: { type: String, default: "" },
            lastFailure: { type: String, default: "" } // Why the customer's last try was declined
        },
        verifiedAt: { type: Date, default: null }, // When the provider confirmed the payment
        lastCheckedAt: { type: Date, default: null }, // Also when the provider didn't answer
        failingSince: { type: Date, default: null }, // First of the checks in a row that failed
        announcedAt: { type: Date, default: null }, // When the paid order was passed on to the customer and store
        webhookStatus: { type: String, enum: ["none", "processed", "failed"], default: "none" },
        webhookAt: { type: Date, default: null },
        alert: { type: String, default: "" }, // The provider reported something that doesn't fit
        history: [{
            _id: false,
            from: { type: String },
            to: { type: String },
            source: { type: String },
            note: { type: String },
            at: { type: Date, default: Date.now }
        }]
    },
    { timestamps: true }
);

// Two requests at once can't start two payments for one order
paymentTransactionSchema.index(
    { order: 1 },
    { name: "one_open_payment_per_order", unique: true, partialFilterExpression: { status: { $in: ["created", "pending", "paid"] } } }
);
paymentTransactionSchema.index(
    { provider: 1, gatewayId: 1 },
    { unique: true, partialFilterExpression: { gatewayId: { $type: "string" } } }
);
paymentTransactionSchema.index({ order: 1, createdAt: -1 });
paymentTransactionSchema.index({ status: 1, lastCheckedAt: 1 }); // For the job that follows up on payments

export const PaymentTransaction = mongoose.model("PaymentTransaction", paymentTransactionSchema);
