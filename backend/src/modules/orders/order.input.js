import { getMarket } from "../../config/store.config.js";
import { ApiError } from "../../utils/ApiError.js";
import { isEmail, isObjectIdString, optionalText, requireText } from "../../utils/validate.js";
import { PAYMENT_METHODS } from "./order.model.js";

const MAX_ORDER_LINES = 100;

const isText = (value, maxLength) => typeof value === "string" && value.trim() !== "" && value.length <= maxLength;

const optional = (value, label, maxLength) =>
    optionalText(typeof value === "string" ? value.trim() : value, label, maxLength);

const parsePhone = (value, label) => {
    const phone = requireText(value, label, 30);
    const digits = phone.replace(/\D/g, "").length;
    if (!/^[+\d(][\d\s().-]*$/.test(phone) || digits < 7 || digits > 15) throw new ApiError(400, "Enter a valid phone number");
    return phone;
};

const parseAddress = (info, label) => ({
    address: requireText(info?.address, `${label} address`, 300),
    city: requireText(info?.city, `${label} city`, 100),
    postalCode: optional(info?.postalCode, `${label} postal code`, 20),
    country: optional(info?.country, `${label} country`, 60) || getMarket().country
});

const parseItems = (items) => {
    if (!Array.isArray(items) || items.length === 0) throw new ApiError(400, "Order items cannot be empty");
    // A negative or fractional quantity would lower the total
    if (items.length > MAX_ORDER_LINES || !items.every((item) => Number.isInteger(item?.quantity) && item.quantity > 0)) {
        throw new ApiError(400, "Your cart has an invalid quantity. Please review it and try again.");
    }
    if (!items.every(({ productId, sku, color }) => isObjectIdString(productId) && isText(sku, 200) && isText(color, 200))) {
        throw new ApiError(400, "Your cart has an invalid item. Please remove it and add it again.");
    }
    return items;
};

// Checks everything about a checkout request that doesn't need the database,
// so a bad one is refused before any stock is taken.
export const parseOrderInput = (body) => {
    const {
        items, customerInfo, shippingInfo, billingInfo, shippingMethod, couponCode, expectedTotal, idempotencyKey,
        termsAccepted, paymentMethod, whatsappOptIn
    } = body || {};

    const parsed = {
        items: parseItems(items),
        customerInfo: {
            name: requireText(customerInfo?.name, "Name", 100),
            email: requireText(customerInfo?.email, "Email", 254).toLowerCase(),
            phone: parsePhone(customerInfo?.phone, "Phone")
        },
        shippingInfo: {
            ...parseAddress(shippingInfo, "Shipping"),
            notes: optional(shippingInfo?.notes, "Notes", 500)
        },
        billingInfo: parseAddress(billingInfo, "Billing"),
        shippingCode: shippingMethod?.code || shippingMethod || "flat_rate",
        paymentMethod: paymentMethod || "COD",
        whatsappOptIn: whatsappOptIn === true, // Consent is never assumed
        couponCode: couponCode || null,
        idempotencyKey: idempotencyKey || null,
        expectedTotal: expectedTotal ?? null // Left out by clients that don't show a total
    };
    parsed.billingInfo.phone = billingInfo?.phone ? parsePhone(billingInfo.phone, "Billing phone") : parsed.customerInfo.phone;

    if (!isEmail(parsed.customerInfo.email)) throw new ApiError(400, "Enter a valid email address");
    if (!termsAccepted) throw new ApiError(400, "Terms & Conditions must be accepted before placing an order");
    if (!PAYMENT_METHODS.includes(parsed.paymentMethod)) throw new ApiError(400, "Selected payment method is not available");
    if (parsed.couponCode !== null && !isText(parsed.couponCode, 64)) throw new ApiError(400, "Invalid coupon code");
    if (parsed.idempotencyKey !== null && !isText(parsed.idempotencyKey, 100)) throw new ApiError(400, "Invalid idempotencyKey");
    if (parsed.expectedTotal !== null && !(Number.isFinite(parsed.expectedTotal) && parsed.expectedTotal >= 0)) {
        throw new ApiError(400, "expectedTotal must be a number of 0 or more");
    }
    return parsed;
};
