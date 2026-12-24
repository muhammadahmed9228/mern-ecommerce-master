import { Coupon } from "./coupon.model.js";
import { ApiError } from "../../utils/ApiError.js";
import { formatMoney, roundMoney } from "../../utils/money.js";
import { endOfStoreDay, isDay, toStoreDay } from "../../utils/storeDates.js";

export const COUPON_CODE_PATTERN = /^[A-Z0-9_-]{3,32}$/;

export const normalizeCouponCode = (code) => String(code || "").trim().toUpperCase();

// A coupon works until the end of its last day in the store's time zone
export const toEndOfDay = (dateInput) => {
    const text = typeof dateInput === "string" ? dateInput.trim() : dateInput;
    if (isDay(text)) return endOfStoreDay(text);
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? date : endOfStoreDay(toStoreDay(date));
};

export const assertValidCouponPayload = ({
    code,
    discountType,
    discountValue,
    minimumOrderAmount = 0,
    maximumOrderAmount = null,
    expiryDate,
    allowPastExpiry = false
}) => {
    const normalizedCode = normalizeCouponCode(code);
    if (!COUPON_CODE_PATTERN.test(normalizedCode)) {
        throw new ApiError(400, "Coupon code must be 3-32 letters, numbers, underscores, or hyphens");
    }
    if (!["percentage", "fixed"].includes(discountType)) {
        throw new ApiError(400, "Invalid discount type");
    }

    const value = Number(discountValue);
    const minimum = Number(minimumOrderAmount);
    const maximum = maximumOrderAmount === null || maximumOrderAmount === "" || maximumOrderAmount === undefined
        ? null
        : Number(maximumOrderAmount);
    const expiry = (allowPastExpiry && expiryDate instanceof Date)
        ? new Date(expiryDate)
        : toEndOfDay(expiryDate);

    if (!Number.isFinite(value) || value <= 0 || (discountType === "percentage" && value > 100)) {
        throw new ApiError(400, "Invalid discount value");
    }
    if (!Number.isFinite(minimum) || minimum < 0) {
        throw new ApiError(400, "Invalid minimum order amount");
    }
    if (maximum !== null && (!Number.isFinite(maximum) || maximum < 0)) {
        throw new ApiError(400, "Invalid maximum order amount");
    }
    if (maximum !== null && maximum < minimum) {
        throw new ApiError(400, "Maximum order amount cannot be less than the minimum order amount");
    }
    if (Number.isNaN(expiry.getTime())) {
        throw new ApiError(400, "Invalid expiry date");
    }
    if (!allowPastExpiry && expiry.getTime() < Date.now()) {
        throw new ApiError(400, "Expiry date must be in the future");
    }

    return {
        code: normalizedCode,
        discountType,
        discountValue: value,
        minimumOrderAmount: minimum,
        maximumOrderAmount: maximum,
        expiryDate: expiry
    };
};

export const validateCoupon = async (code, subtotal) => {
    const normalizedCode = normalizeCouponCode(code);
    if (!COUPON_CODE_PATTERN.test(normalizedCode)) {
        throw new ApiError(400, "Invalid coupon code");
    }

    const amount = Number(subtotal);
    if (!Number.isFinite(amount) || amount < 0) {
        throw new ApiError(400, "A valid subtotal is required");
    }

    const coupon = await Coupon.findOne({ code: normalizedCode, isActive: true });
    if (!coupon) {
        throw new ApiError(400, "Invalid or inactive coupon code");
    }
    if (coupon.expiryDate <= new Date()) {
        throw new ApiError(400, "This coupon has expired");
    }
    if (amount < coupon.minimumOrderAmount) {
        throw new ApiError(400, `Minimum order amount is ${formatMoney(coupon.minimumOrderAmount)}`);
    }
    if (coupon.maximumOrderAmount !== null && coupon.maximumOrderAmount !== undefined && amount > coupon.maximumOrderAmount) {
        throw new ApiError(400, `This coupon is only valid for orders up to ${formatMoney(coupon.maximumOrderAmount)}`);
    }

    const rawDiscount = coupon.discountType === "percentage"
        ? amount * (coupon.discountValue / 100)
        : coupon.discountValue;

    return {
        coupon,
        discountAmount: roundMoney(Math.min(amount, Math.max(0, rawDiscount)))
    };
};
