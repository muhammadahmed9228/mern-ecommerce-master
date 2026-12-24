import { randomBytes } from "node:crypto";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { getUnitPrice, roundMoney } from "../../utils/money.js";
import { isEmail } from "../../utils/validate.js";
import { AbandonedCart } from "./abandonedCart.model.js";
import { ReminderOptOut } from "./reminderOptOut.model.js";
import { buildCartItems, normalizePhone, restoreCart } from "./abandonedCart.service.js";

const MAX_LINES = 100;
const CHECKOUT_ID_PATTERN = /^[\w-]{16,64}$/;
const PHONE_PATTERN = /^\+?\d{7,15}$/;

export const saveAbandonedCart = asyncHandler(async (req, res) => {
    const { checkoutId, items } = req.body || {};
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const phone = normalizePhone(req.body?.phone);

    if (typeof checkoutId !== "string" || !CHECKOUT_ID_PATTERN.test(checkoutId)) throw new ApiError(400, "A valid checkoutId is required");
    if (email && !isEmail(email)) throw new ApiError(400, "Enter a valid email address");
    if (phone && !PHONE_PATTERN.test(phone)) throw new ApiError(400, "Enter a valid phone number");
    if (!email && !phone) throw new ApiError(400, "An email or phone number is required");
    if (!Array.isArray(items) || !items.length || items.length > MAX_LINES ||
        !items.every((item) => Number.isInteger(item?.quantity) && item.quantity > 0)) {
        throw new ApiError(400, "items must be a list of cart items");
    }

    const lines = (await buildCartItems(items)).map((item) => ({ ...item, unitPrice: getUnitPrice(item) }));
    if (!lines.length) throw new ApiError(400, "None of these items are available");

    // A corrected email address gets its own chances to be reached
    await AbandonedCart.updateOne(
        { checkoutId, recovered: false, email: { $ne: email } },
        { $set: { reminderAttempts: 0, nextReminderAt: null } }
    );

    const save = () => AbandonedCart.updateOne(
        { checkoutId, recovered: false },
        {
            $set: {
                email,
                phone,
                items: lines,
                subtotal: roundMoney(lines.reduce((total, line) => total + line.unitPrice * line.quantity, 0))
            },
            $setOnInsert: { recoveryToken: randomBytes(32).toString("hex") }
        },
        { upsert: true, runValidators: true }
    );
    try {
        await save();
    } catch (error) {
        if (error?.code !== 11000) throw error;
        await save(); // Two first saves at once: this one now updates the other
    }
    // The recovery token is only ever sent to the email address
    return res.status(200).json(new ApiResponse(200, {}, "Cart saved"));
});

// The token from the reminder email stands in for the address. It works until
// the cart is deleted, 90 days after its last change.
export const unsubscribeFromReminders = asyncHandler(async (req, res) => {
    const cart = await AbandonedCart.findOne({ recoveryToken: String(req.params.token), email: { $ne: "" } }).select("email").lean();
    if (!cart) throw new ApiError(404, "This link has expired");
    await ReminderOptOut.updateOne({ email: cart.email }, { $setOnInsert: { email: cart.email } }, { upsert: true });
    return res.status(200).json(new ApiResponse(200, {}, "You won't get any more cart reminders"));
});

export const restoreAbandonedCart = asyncHandler(async (req, res) => {
    const cart = await AbandonedCart.findOne({ recoveryToken: String(req.params.token), recovered: false }).lean();
    if (!cart) throw new ApiError(404, "This link has expired, or the order was already placed");
    return res.status(200).json(new ApiResponse(200, await restoreCart(cart), "Cart restored"));
});
