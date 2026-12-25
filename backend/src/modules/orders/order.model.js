import mongoose, { Schema } from "mongoose";
import { getMarket } from "../../config/store.config.js";

export const PAYMENT_METHODS = ["COD", "BANK_TRANSFER", "ONLINE"];
export const PAYMENT_STATUSES = ["unpaid", "pending", "paid", "failed", "refunded"];
export const ORDER_STATUSES = ["Pending", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"];

const orderItemSchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    color: { type: String, required: true },
    size: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true }, // The authoritative price at purchase time
    image: { type: String, required: true },
    isGift: { type: Boolean, default: false }, // Added by the store's free-gift rule, always at price 0
    // Set on items bought as part of a bundle; the saving is in pricing.bundleDiscount
    bundle: {
        ruleId: { type: Schema.Types.ObjectId, ref: "BundleRule" },
        groupId: { type: String },
        title: { type: String }
    },
    // [{ name, value }] for the "CUSTOM" size. Mixed, because older orders hold { name: value }.
    customMeasurements: { type: Schema.Types.Mixed }
});

const orderSchema = new Schema(
    {
        orderNumber: { type: String, required: true, unique: true },
        userRef: { type: Schema.Types.ObjectId, ref: "User", default: null }, // Null for guests
        status: {
            type: String,
            enum: ORDER_STATUSES,
            default: "Pending"
        },
        // Filled in by the save hook below; empty on orders older than this field
        statusHistory: [{
            _id: false,
            status: { type: String, enum: ORDER_STATUSES, required: true },
            at: { type: Date, default: Date.now }
        }],
        customerInfo: {
            name: { type: String, required: true },
            email: { type: String, required: true },
            phone: { type: String, required: true }
        },
        shippingInfo: {
            address: { type: String, required: true },
            city: { type: String, required: true },
            postalCode: { type: String, default: "" },
            country: { type: String, default: () => getMarket().country },
            notes: { type: String }
        },
        billingInfo: {
            address: { type: String, default: "" },
            city: { type: String, default: "" },
            postalCode: { type: String, default: "" },
            country: { type: String, default: () => getMarket().country },
            phone: { type: String, default: "" }
        },
        shippingMethod: {
            code: { type: String, default: "flat_rate" },
            name: { type: String, default: "Standard Delivery" },
            minDays: { type: Number, default: 2 },
            maxDays: { type: Number, default: 5 }
        },
        items: [orderItemSchema],
        pricing: {
            subtotal: { type: Number, required: true },
            discount: { type: Number, default: 0 }, // Everything taken off, including bundleDiscount
            bundleDiscount: { type: Number, default: 0 },
            bankTransferDiscount: { type: Number }, // Missing on older orders, where it was always 100
            shippingCost: { type: Number, required: true },
            total: { type: Number, required: true }
        },
        coupon: {
            code: { type: String },
            discountType: { type: String },
            discountValue: { type: Number },
            discountAmount: { type: Number }
        },
        paymentMethod: { type: String, enum: PAYMENT_METHODS, default: "COD" },
        // Only followed for online payments, and only changed by the payments
        // module after asking the payment provider. COD and bank orders stay "unpaid".
        paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "unpaid" },
        paymentProvider: { type: String, default: "" },
        paymentReference: { type: String, default: "" },
        paidAt: { type: Date, default: null },
        paymentAlert: { type: String, default: "" }, // Something the store has to sort out, never shown to customers
        // A shipment booked through a courier's API. The customer sees the
        // courier and tracking number in `fulfillment`, which admins can edit.
        courierName: { type: String, default: "" },
        trackingNumber: { type: String, default: "" },
        courierBookedAt: { type: Date, default: null },
        courierProvider: { type: String, default: "" },
        courierStatus: { type: String, default: "" }, // In the courier's own words
        courierBookingStartedAt: { type: Date, default: null }, // Stops the same order from being booked twice
        whatsappOptIn: { type: Boolean, default: false },
        fulfillment: {
            courier: { type: String, default: "" },
            trackingNumber: { type: String, default: "" },
            internalNotes: { type: String, default: "" },
            shippedAt: { type: Date, default: null },
            deliveredAt: { type: Date, default: null }
        },
        inventoryRestoredAt: { type: Date, default: null },
        idempotencyKey: { type: String, unique: true, sparse: true, index: true },
        termsAccepted: { type: Boolean, default: false },
        termsAcceptedAt: { type: Date, default: null }
    },
    { timestamps: true }
);

// A customer may use a coupon code only once while an order is active. The
// partial index excludes cancelled orders so the code can be used again after
// cancellation, while the unique constraint closes concurrent checkout races.
orderSchema.index(
    { "customerInfo.email": 1, "coupon.code": 1 },
    {
        // Named so that databases holding the earlier version of this index,
        // without "Out for Delivery", can build this one next to it.
        name: "coupon_once_per_customer",
        unique: true,
        partialFilterExpression: {
            "coupon.code": { $type: "string" },
            status: { $in: ORDER_STATUSES.filter((status) => status !== "Cancelled") }
        }
    }
);

orderSchema.index({ "customerInfo.email": 1, status: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ userRef: 1, createdAt: -1 }); // A customer's own orders
orderSchema.index({ status: 1, createdAt: -1 }); // Admin list, dashboard and export
orderSchema.index({ status: 1, "pricing.total": 1 }); // Dashboard revenue

// Online orders waiting for payment, for the job that cancels old ones
orderSchema.index({ createdAt: 1 }, { name: "awaiting_payment", partialFilterExpression: { paymentMethod: "ONLINE", status: "Pending" } });

orderSchema.pre("save", function recordStatusChange() {
    if (this.isNew || this.isModified("status")) {
        this.statusHistory.push({ status: this.status });
    }
});

export const Order = mongoose.model("Order", orderSchema);
