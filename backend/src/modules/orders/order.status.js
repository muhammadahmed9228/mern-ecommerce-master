import mongoose from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { sendAdminNewOrderNotification, sendOrderConfirmationEmail, sendOrderStatusEmail } from "../../services/email.service.js";
import { notifyOrderDelivered, notifyOrderDispatched, notifyOrderPlaced } from "../../services/whatsapp.service.js";
import { notifyBackInStock } from "../stockAlerts/stockAlert.service.js";
import { Order } from "./order.model.js";
import { returnStock } from "./order.stock.js";

// How long a courier request may still be on its way
export const BOOKING_TIMEOUT_MS = 2 * 60 * 1000;

const isUnpaidOnline = (order) => order.paymentMethod === "ONLINE" && order.paymentStatus !== "paid";
// A refunded parcel that is already on its way still gets delivered
const isRefundedOnItsWay = (order) => order.paymentStatus === "refunded" && ["Shipped", "Out for Delivery"].includes(order.status);

export const REFUND_DUE = "This order was cancelled after it was paid online. Refund it in the payment provider's dashboard.";

const isBeingBooked = ({ courierBookingStartedAt, trackingNumber }) =>
    Boolean(courierBookingStartedAt) && !trackingNumber && Date.now() - courierBookingStartedAt < BOOKING_TIMEOUT_MS;

const assertAllowed = (order, status) => {
    if (order.status === status) return;
    if (["Delivered", "Cancelled"].includes(order.status)) {
        throw new ApiError(400, `Cannot change a ${order.status.toLowerCase()} order status`);
    }
    // Online orders are only prepared once the payment is verified
    if (isUnpaidOnline(order) && !isRefundedOnItsWay(order) && !["Pending", "Cancelled"].includes(status)) {
        throw new ApiError(409, `This order ${order.paymentStatus === "refunded" ? "was refunded" : "hasn't been paid yet"}, so it can only be cancelled`);
    }
    if (status === "Cancelled" && isBeingBooked(order)) {
        throw new ApiError(409, "A courier is being booked for this order. Please try again in a few minutes.");
    }
};

// Every status change goes through here. `prepare(order)` runs in the same
// transaction before the order is saved: it can change more fields, or throw
// to stop. It may run more than once, so it must not call other services.
export const changeOrderStatus = async (orderId, status, prepare) => {
    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            const order = await Order.findById(orderId).session(session);
            if (!order) throw new ApiError(404, "Order not found");
            prepare?.(order);
            assertAllowed(order, status);

            const stockNotReturned = [];
            if (status === "Cancelled" && !order.inventoryRestoredAt) {
                for (const item of order.items) {
                    if (!(await returnStock(item, session))) stockNotReturned.push(`${item.name} (${item.color}, ${item.size})`);
                }
                order.inventoryRestoredAt = new Date();
            }

            const statusChanged = order.status !== status;
            if (statusChanged && status === "Cancelled" && order.paymentMethod === "ONLINE" && order.paymentStatus === "paid") {
                order.paymentAlert = REFUND_DUE;
            }
            order.status = status;
            order.fulfillment = order.fulfillment || {};
            if (status === "Shipped" && !order.fulfillment.shippedAt) order.fulfillment.shippedAt = new Date();
            if (status === "Delivered" && !order.fulfillment.deliveredAt) order.fulfillment.deliveredAt = new Date();
            await order.save({ session });
            result = { order, statusChanged, stockNotReturned };
        });
    } finally {
        await session.endSession();
    }

    const { order, statusChanged } = result;
    if (status === "Cancelled") notifyBackInStock(order.items.map((item) => item.productId));
    // Saving the same status again shouldn't tell the customer again
    if (statusChanged) {
        notifyOrderDispatched(order);
        notifyOrderDelivered(order);
        await sendOrderStatusEmail(order);
    }
    return result;
};

// Tells the customer and the store about an order that can be prepared: when
// it is placed, or once the payment is verified for online orders. Never fails,
// as problems are logged by each service, so customers don't have to wait for it.
export const announceNewOrder = (order) => Promise.all([
    sendOrderConfirmationEmail(order),
    sendAdminNewOrderNotification(order),
    notifyOrderPlaced(order)
]);
