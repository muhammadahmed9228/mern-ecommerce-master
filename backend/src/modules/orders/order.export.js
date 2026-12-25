import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { getMarket, getStoreTimeZone } from "../../config/store.config.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { BYTE_ORDER_MARK, toCsvRow } from "../../utils/csv.js";
import { toStoreDay } from "../../utils/storeDates.js";
import { buildOrderFilter } from "./order.filter.js";
import { Order, ORDER_STATUSES } from "./order.model.js";

const oneLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

// Couriers expect local numbers: +92 300 1234567 becomes 03001234567
export const toCourierPhone = (phone) => {
    const { phoneCode } = getMarket();
    const isInternational = /^\s*(\+|00)/.test(phone ?? "");
    const digits = String(phone ?? "").replace(/\D/g, "").replace(/^00/, "");
    if (!phoneCode || !digits.startsWith(phoneCode) || (!isInternational && digits.length < 11)) return digits;
    return `${phoneCode === "1" ? "" : "0"}${digits.slice(phoneCode.length)}`; // US and Canadian numbers have no 0
};

const toItemSummary = (items) => items
    .map(({ quantity, name, color, size, isGift }) => `${quantity} x ${name} (${color}, ${size}${isGift ? ", free gift" : ""})`)
    .join("; ");

const PAYMENT_LABELS = { COD: "COD", BANK_TRANSFER: "Bank Transfer" };

const getPaymentLabel = ({ paymentMethod, paymentStatus }) =>
    (paymentMethod === "ONLINE" ? `Online (${paymentStatus || "unpaid"})` : PAYMENT_LABELS[paymentMethod] || "COD");

const COLUMNS = {
    "Order Number": (order) => order.orderNumber,
    "Customer Name": (order) => oneLine(order.customerInfo.name),
    "Phone": (order) => toCourierPhone(order.customerInfo.phone),
    "City": (order) => oneLine(order.shippingInfo.city),
    "Address": (order) => oneLine([order.shippingInfo.address, order.shippingInfo.postalCode].filter(Boolean).join(" ")),
    // What the rider collects, so nothing for orders paid by bank transfer or online
    "COD Amount": (order) => (order.paymentMethod === "COD" ? order.pricing.total : 0),
    "Payment Method": getPaymentLabel,
    "Status": (order) => order.status,
    "Item Summary": (order) => oneLine(toItemSummary(order.items)),
    "Created At": (order, formatDate) => formatDate(order.createdAt)
};

// sv-SE formats dates as 2026-01-31 18:05
const createDateFormatter = (timeZone) => {
    const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" });
    return (date) => formatter.format(date);
};

const toRow = (order, formatDate) => toCsvRow(Object.values(COLUMNS).map((getValue) => getValue(order, formatDate)));

// `orders` can be a database cursor, so a long export is never in memory at once
export async function* generateOrdersCsv(orders, timeZone = getStoreTimeZone()) {
    const formatDate = createDateFormatter(timeZone);
    yield BYTE_ORDER_MARK + toCsvRow(Object.keys(COLUMNS));
    for await (const order of orders) yield toRow(order, formatDate);
}

// Takes the same filters as the order list, so the file holds what the admin sees
export const exportOrders = asyncHandler(async (req, res) => {
    const { status, format = "csv" } = req.query;
    if (format !== "csv") throw new ApiError(400, "format must be csv");
    if (status && !ORDER_STATUSES.includes(status)) throw new ApiError(400, "Invalid status provided");

    const orders = Order.find({ ...buildOrderFilter(req.query), ...(status && { status }) })
        .select("orderNumber customerInfo shippingInfo pricing.total paymentMethod paymentStatus status items createdAt")
        .sort({ createdAt: -1 })
        .lean()
        .cursor();

    res.set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="orders-${toStoreDay(new Date())}.csv"`,
        "Cache-Control": "no-store"
    });
    try {
        await pipeline(Readable.from(generateOrdersCsv(orders)), res);
    } catch (error) {
        // The headers are gone, so the closed connection tells the browser
        if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") console.error("Order export failed:", error);
    }
});
