// Customer-facing view of an order for the public tracking page. Only the
// fields returned here are public: never add addresses, contact details,
// prices or internal notes.

// Admin statuses are more detailed than the steps a customer sees.
const STEPS = [
    { name: "Pending", statuses: ["Pending"] },
    { name: "Confirmed", statuses: ["Confirmed", "Processing"] },
    { name: "Dispatched", statuses: ["Shipped"] },
    { name: "Out for Delivery", statuses: ["Out for Delivery"] },
    { name: "Delivered", statuses: ["Delivered"] }
];

const stepIndex = (status) => STEPS.findIndex((step) => step.statuses.includes(status));

const digitsOf = (value) => String(value ?? "").replace(/\D/g, "").replace(/^0+/, "");

// Long enough to skip a country code or leading zero, but never to accept just
// the end of a number.
const MIN_PARTIAL_DIGITS = 9;

export const isSamePhone = (first, second) => {
    const [short, long] = [digitsOf(first), digitsOf(second)].sort((a, b) => a.length - b.length);
    if (!short) return false;
    return short === long || (short.length >= MIN_PARTIAL_DIGITS && long.endsWith(short));
};

export const matchesCustomer = (customerInfo, emailOrPhone) => {
    const value = emailOrPhone.trim().toLowerCase();
    if (!value) return false;
    if (value === customerInfo?.email?.trim().toLowerCase()) return true;
    return !value.includes("@") && isSamePhone(value, customerInfo?.phone);
};

// The customer's own order, without the store's notes and bookkeeping
export const toCustomerOrder = (order) => {
    const {
        idempotencyKey, inventoryRestoredAt, paymentAlert, courierProvider, courierStatus, courierBookingStartedAt,
        fulfillment, ...view
    } = order.toJSON();
    const { internalNotes, ...delivery } = fulfillment || {};
    return { ...view, fulfillment: delivery };
};

export const toTrackingView = (order) => {
    const history = order.statusHistory || [];
    const { courier, trackingNumber, shippedAt, deliveredAt } = order.fulfillment || {};
    const isCancelled = order.status === "Cancelled";

    // Orders placed before statusHistory existed only have these dates.
    const knownDates = { Pending: order.createdAt, Dispatched: shippedAt, Delivered: deliveredAt };

    // A cancelled order shows how far it got before it was cancelled.
    const current = isCancelled
        ? Math.max(0, shippedAt ? stepIndex("Shipped") : 0, ...history.map((entry) => stepIndex(entry.status)))
        : stepIndex(order.status);

    return {
        orderNumber: order.orderNumber,
        status: isCancelled ? "Cancelled" : STEPS[current].name,
        placedAt: order.createdAt,
        timeline: STEPS.map(({ name, statuses }, index) => {
            const reached = index <= current;
            const at = knownDates[name] || history.find((entry) => statuses.includes(entry.status))?.at;
            return { step: name, reached, at: (reached && at) || null };
        }),
        cancelledAt: isCancelled
            ? history.findLast((entry) => entry.status === "Cancelled")?.at || order.inventoryRestoredAt || null
            : null,
        courier: courier || null,
        trackingNumber: trackingNumber || null,
        itemCount: order.items.reduce((total, item) => total + item.quantity, 0),
        items: order.items.map(({ name, color, size, quantity, image }) => ({ name, color, size, quantity, image }))
    };
};
