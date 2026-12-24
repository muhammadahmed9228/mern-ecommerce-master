import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { isEmail, isObjectIdString } from "../../utils/validate.js";
import { Product } from "../products/product.model.js";
import { StockAlert } from "./stockAlert.model.js";

const PHONE_PATTERN = /^[+\d][\d\s().-]{6,24}$/;

export const createStockAlert = asyncHandler(async (req, res) => {
    const { productId, variantKey } = req.body || {};
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const phone = String(req.body?.phone ?? "").trim();

    if (!isObjectIdString(productId) || typeof variantKey !== "string") {
        throw new ApiError(400, "A valid productId and variantKey are required");
    }
    if (!isEmail(email)) throw new ApiError(400, "Enter a valid email address");
    if (phone && !PHONE_PATTERN.test(phone)) throw new ApiError(400, "Enter a valid phone number, or leave it empty");

    const product = await Product.findOne({ _id: productId, published: true, isDeleted: { $ne: true } }).select("variants").lean();
    const size = product?.variants.flatMap((variant) => variant.sizes).find((item) => item.sku === variantKey);
    if (!size) throw new ApiError(404, "Product not found");
    if (size.stock > 0) throw new ApiError(400, "This item is back in stock. You can add it to your cart now.");

    const pending = { productId, variantKey, email, notified: false };
    try {
        await StockAlert.updateOne(pending, { $setOnInsert: pending, ...(phone && { $set: { phone } }) }, { upsert: true });
    } catch (error) {
        if (error?.code !== 11000) throw error; // Same request twice at once: already saved
    }
    return res.status(201).json(new ApiResponse(201, {}, "We'll email you when it's back in stock"));
});
