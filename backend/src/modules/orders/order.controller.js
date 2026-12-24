import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { buildOrderFilter } from "./order.filter.js";
import { Order, ORDER_STATUSES } from "./order.model.js";
import { parseOrderInput } from "./order.input.js";
import { matchesCustomer, toCustomerOrder, toTrackingView } from "./order.tracking.js";
import { Product } from "../products/product.model.js";
import {
    sendOrderConfirmationEmail,
    sendAdminNewOrderNotification,
    sendOrderStatusEmail
} from "../../services/email.service.js";
import { assertHuman } from "../../services/turnstile.service.js";
import { MAX_MEASUREMENT_LENGTH, pickMeasurements } from "../../utils/measurements.js";
import { markCartsRecovered } from "../abandonedCarts/abandonedCart.service.js";
import { applyBundles } from "../bundles/bundle.service.js";
import { getGiftLine } from "../settings/freeGift.service.js";
import { notifyBackInStock } from "../stockAlerts/stockAlert.service.js";
import { formatMoney, getUnitPrice, roundMoney } from "../../utils/money.js";
import { normalizeCouponCode, validateCoupon } from "../coupons/coupon.service.js";
import { assertFeatureEnabled, getStoreSettings } from "../settings/settings.service.js";
import { getShippingOption, qualifiesForFreeShipping, getShippingOptions as listShippingOptions } from "./shipping.config.js";
import { getStoreCode } from "../../config/store.config.js";
import { getPagination } from "../../utils/pagination.js";

export const getShippingOptions = asyncHandler(async (req, res) => {
    return res.status(200).json(new ApiResponse(200, listShippingOptions(), "Shipping options fetched successfully"));
});

const isSame = (first, second) => Math.abs(first - second) < 0.01;

// Takes an order line out of stock. The filter only matches while enough is
// left, so concurrent checkouts can't take the same units.
const takeStock = async (item, session) => {
    if (item.size === "CUSTOM") {
        await Product.updateOne({ _id: item.productId }, { $inc: { soldCount: item.quantity } }, { session });
        return true;
    }
    const result = await Product.updateOne(
        {
            _id: item.productId,
            variants: {
                $elemMatch: {
                    colorName: item.color,
                    sizes: { $elemMatch: { sku: item.sku, stock: { $gte: item.quantity } } }
                }
            }
        },
        {
            $inc: {
                "variants.$[v].sizes.$[s].stock": -item.quantity,
                soldCount: item.quantity
            }
        },
        { session, arrayFilters: [{ "v.colorName": item.color }, { "s.sku": item.sku }] }
    );
    return result.modifiedCount === 1;
};

// Puts a cancelled line back into stock. Matches on the SKU alone, so it still
// works after a color was renamed. False if the SKU no longer exists.
const returnStock = async (item, session) => {
    if (item.size !== "CUSTOM") {
        const { matchedCount } = await Product.updateOne(
            { _id: item.productId, "variants.sizes.sku": item.sku },
            { $inc: { "variants.$[].sizes.$[s].stock": item.quantity, soldCount: -item.quantity } },
            { session, arrayFilters: [{ "s.sku": item.sku }] }
        );
        if (matchedCount) return true;
    }
    await Product.updateOne({ _id: item.productId }, { $inc: { soldCount: -item.quantity } }, { session });
    return item.size === "CUSTOM";
};

const getCustomMeasurements = (product, submitted) => {
    const measurements = pickMeasurements(product, submitted);
    if (measurements.length !== product.customSizing.requiredMeasurements.length) {
        throw new ApiError(400, `Some measurements for ${product.name} are missing. Please remove it from your cart and add it again.`);
    }
    if (measurements.some(({ value }) => value.length > MAX_MEASUREMENT_LENGTH)) {
        throw new ApiError(400, `Measurements for ${product.name} can be up to ${MAX_MEASUREMENT_LENGTH} characters`);
    }
    return measurements;
};

// The customer's choice, as long as it is one of the product's own photos
const getItemImage = (product, variant, image) => {
    const images = [...variant.images.map(({ url }) => url), product.thumbnail.url].filter(Boolean);
    return images.includes(image) ? image : images[0];
};

// What the storefront needs to correct an outdated price in its cart
const toCurrentPrice = ({ item, product, rule }) => ({
    productId: product._id,
    sku: item.sku,
    basePrice: product.basePrice,
    priceVariation: item.size === "CUSTOM" ? product.customSizing.surcharge || 0 : 0,
    discount: product.discount || 0,
    ...(rule && { bundle: { groupId: item.bundle.groupId, discountType: rule.discountType, discountValue: rule.discountValue } })
});

export const createOrder = asyncHandler(async (req, res) => {
    const input = parseOrderInput(req.body);
    const { items, customerInfo, paymentMethod, idempotencyKey } = input;

    const sendExistingOrder = async () => {
        const existingOrder = idempotencyKey && await Order.findOne({ idempotencyKey });
        if (!existingOrder) return false;
        res.status(200).json(new ApiResponse(200, toCustomerOrder(existingOrder), "Order already placed"));
        return true;
    };

    // Return an already-created order before re-validating a one-time Turnstile
    // token. This makes safe client retries possible after a network timeout.
    if (await sendExistingOrder()) return;

    await assertHuman(req.body.turnstileToken);

    const selectedShipping = getShippingOption(input.shippingCode);
    if (!selectedShipping) {
        throw new ApiError(400, "Selected shipping method is not available");
    }

    let calculatedSubtotal = 0;
    const pricedLines = [];
    const productIds = [...new Set(items.map((item) => item.productId))];
    const products = await Product.find({ _id: { $in: productIds } });
    const productsById = new Map(products.map((product) => [product._id.toString(), product]));

    // 1. Authoritative Backend Price Calculation & Stock Verification
    for (const item of items) {
        const product = productsById.get(item.productId.toLowerCase());
        // The same message for hidden products, so it doesn't reveal them
        if (!product?.published || product.isDeleted) {
            throw new ApiError(404, "An item in your cart is no longer available. Please remove it to continue.");
        }

        const variant = product.variants.find(v => v.colorName === item.color);
        if (!variant) throw new ApiError(400, `Color ${item.color} invalid for ${product.name}`);

        let priceVariation = 0;
        let size = "CUSTOM";
        let customMeasurements;

        if (item.size === "CUSTOM") {
            if (!product.customSizing?.enabled) {
                throw new ApiError(400, `Custom sizing is not enabled for ${product.name}`);
            }
            customMeasurements = getCustomMeasurements(product, item.customMeasurements);
            // Standard sizes have no extra price, only custom ones
            priceVariation = product.customSizing.surcharge || 0;
        } else {
            const sizeObj = variant.sizes.find(s => s.sku === item.sku);
            if (!sizeObj) throw new ApiError(400, `SKU ${item.sku} invalid`);
            size = sizeObj.size; // Never the label the client sent
            if (sizeObj.stock < item.quantity) {
                throw new ApiError(400, `Insufficient stock for ${product.name} (${size}). Available: ${sizeObj.stock}`);
            }
        }

        // Calculate authoritative price
        const finalUnitPrice = getUnitPrice({ basePrice: product.basePrice, priceVariation, discount: product.discount });

        calculatedSubtotal = roundMoney(calculatedSubtotal + finalUnitPrice * item.quantity);

        pricedLines.push({
            item: {
                productId: product._id,
                name: product.name,
                sku: item.sku,
                color: variant.colorName,
                size,
                quantity: item.quantity,
                unitPrice: finalUnitPrice,
                image: getItemImage(product, variant, item.image),
                customMeasurements
            },
            product,
            bundle: item.bundle
        });
    }
    const orderItems = pricedLines.map(({ item }) => item);

    // Coupons, free delivery and the free gift all work on the amount left
    // after bundle savings.
    const bundleDiscount = await applyBundles(pricedLines);
    const cartAmount = roundMoney(calculatedSubtotal - bundleDiscount);

    let couponDiscount = 0;
    let appliedCoupon = null;

    if (input.couponCode) {
        await assertFeatureEnabled("coupons");
        try {
            // NEW: Enforce one-time use of coupon per email address
            const previousOrder = await Order.findOne({
                "customerInfo.email": customerInfo.email,
                "coupon.code": normalizeCouponCode(input.couponCode),
                status: { $ne: "Cancelled" }
            });

            if (previousOrder) {
                throw new ApiError(400, "You have already used this coupon code.");
            }

            const result = await validateCoupon(input.couponCode, cartAmount);
            couponDiscount = result.discountAmount;
            appliedCoupon = {
                code: result.coupon.code,
                discountType: result.coupon.discountType,
                discountValue: result.coupon.discountValue,
                discountAmount: result.discountAmount
            };
        } catch (error) {
            throw new ApiError(400, `Coupon Error: ${error.message}`);
        }
    }

    const { freeShippingThreshold, freeGiftRule, bankTransferDiscount } = await getStoreSettings();
    const giftLine = await getGiftLine(freeGiftRule, cartAmount, orderItems);
    const shippingCost = qualifiesForFreeShipping(cartAmount, freeShippingThreshold)
        ? 0
        : selectedShipping.cost;
    const paymentDiscount = paymentMethod === "BANK_TRANSFER" ? bankTransferDiscount : 0;
    const total = roundMoney(Math.max(0, cartAmount - couponDiscount - paymentDiscount) + shippingCost);

    // Nobody is charged an amount they weren't shown
    if (input.expectedTotal !== null && !isSame(total, input.expectedTotal)) {
        throw new ApiError(
            409,
            `Prices or offers have changed. Your total is now ${formatMoney(total)}. Please check it and order again.`,
            [{ total, cartAmount, items: pricedLines.map(toCurrentPrice) }]
        );
    }

    // 2. Stock and order are saved together or not at all
    const orderNumber = `${getStoreCode()}-${Date.now().toString().slice(-6)}-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
    let order;

    try {
        // Runs again from the start if another checkout touches the same product
        await mongoose.connection.transaction(async (session) => {
            const lines = [...orderItems];
            for (const item of orderItems) {
                if (!(await takeStock(item, session))) {
                    throw new ApiError(400, `Stock changed before checkout completed for ${item.name} (${item.size}). Please review your cart.`);
                }
            }
            // If someone else just took the last gift, the order goes ahead without it
            if (giftLine && await takeStock(giftLine, session)) lines.push(giftLine);

            [order] = await Order.create([{
                orderNumber,
                ...(idempotencyKey ? { idempotencyKey } : {}),
                userRef: req.user?._id || null,
                customerInfo,
                shippingInfo: input.shippingInfo,
                billingInfo: input.billingInfo,
                shippingMethod: selectedShipping,
                items: lines,
                pricing: {
                    subtotal: calculatedSubtotal,
                    discount: roundMoney(couponDiscount + paymentDiscount + bundleDiscount),
                    bundleDiscount,
                    bankTransferDiscount: paymentDiscount,
                    shippingCost,
                    total
                },
                coupon: appliedCoupon,
                paymentMethod,
                termsAccepted: true,
                termsAcceptedAt: new Date()
            }], { session });
        });
    } catch (error) {
        // The same request sent twice at once: the other one placed the order
        if (await sendExistingOrder()) return;
        if (error?.code === 11000 && error?.keyPattern?.["customerInfo.email"] && error?.keyPattern?.["coupon.code"]) {
            throw new ApiError(400, "You have already used this coupon code.");
        }
        throw error;
    }

    await markCartsRecovered(order.customerInfo);

    // Not awaited, so the customer doesn't wait for the email service. Failures
    // are logged there.
    sendOrderConfirmationEmail(order);
    sendAdminNewOrderNotification(order);

    return res.status(201).json(new ApiResponse(201, toCustomerOrder(order), "Order placed successfully"));
});

// Public: the order number and a matching email or phone stand in for a login.
export const trackOrder = asyncHandler(async (req, res) => {
    const { orderNumber, emailOrPhone } = req.body || {};
    for (const value of [orderNumber, emailOrPhone]) {
        if (typeof value !== "string" || !value.trim() || value.length > 254) {
            throw new ApiError(400, "Enter your order number and the email or phone used for the order");
        }
    }

    const order = await Order.findOne({ orderNumber: orderNumber.trim().replace(/^#/, "").toUpperCase() }).lean();

    // One message for both cases, so it never confirms that an order exists
    if (!order || !matchesCustomer(order.customerInfo, emailOrPhone)) {
        throw new ApiError(404, "We couldn't find an order matching those details");
    }
    return res.status(200).json(new ApiResponse(200, toTrackingView(order), "Order found"));
});

export const getMyOrders = asyncHandler(async (req, res) => {
    // req.user is guaranteed by verifyJWT
    const { page, limit, skip } = getPagination(req.query, { defaultLimit: 10 });
    const filter = { userRef: req.user._id };
    const [orders, total] = await Promise.all([
        Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Order.countDocuments(filter)
    ]);

    return res.status(200).json(new ApiResponse(200, {
        orders: orders.map(toCustomerOrder),
        total,
        page,
        pages: Math.ceil(total / limit)
    }, "Orders fetched successfully"));
});

export const getOrderById = asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, "Order not found");

    // Security: Customers can only view their own orders; Admins can view any.
    if (req.user.role !== "admin" && order.userRef?.toString() !== req.user._id.toString()) {
        throw new ApiError(403, "Unauthorized access to this order");
    }

    return res.status(200).json(new ApiResponse(200, req.user.role === "admin" ? order : toCustomerOrder(order), "Order fetched successfully"));
});

export const getAllOrders = asyncHandler(async (req, res) => {
    const { sort = "newest", status } = req.query;
    const { page, limit, skip } = getPagination(req.query, { defaultLimit: 10 });

    const baseQuery = buildOrderFilter(req.query);

    // NEW: Calculate counts for each status using Aggregation
    const statusCountsAgg = await Order.aggregate([
        { $match: baseQuery },
        { $group: { _id: "$status", count: { $sum: 1 } } }
    ]);

    const statusCounts = Object.fromEntries(["Total", ...ORDER_STATUSES].map((name) => [name, 0]));
    statusCountsAgg.forEach(item => {
        if (item._id && statusCounts[item._id] !== undefined) {
            statusCounts[item._id] = item.count;
        }
        statusCounts.Total += item.count;
    });

    // Apply the user's status filter for the actual list
    const query = { ...baseQuery };
    if (status) query.status = status;

    let sortOptions = { createdAt: -1 };
    if (sort === "oldest") sortOptions = { createdAt: 1 };
    if (sort === "amount_high") sortOptions = { "pricing.total": -1 };
    if (sort === "amount_low") sortOptions = { "pricing.total": 1 };

    const orders = await Order.find(query)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit);

    const total = await Order.countDocuments(query);

    return res.status(200).json(new ApiResponse(200, {
        orders,
        total,
        statusCounts, // <-- Sending the calculated counts to the frontend
        page,
        pages: Math.ceil(total / limit)
    }, "Orders fetched successfully"));
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
    const { status } = req.body;

    if (!ORDER_STATUSES.includes(status)) {
        throw new ApiError(400, "Invalid status provided");
    }

    const session = await mongoose.startSession();
    let order;
    let stockNotReturned = [];
    let statusChanged = false;

    try {
        await session.withTransaction(async () => {
            stockNotReturned = [];
            order = await Order.findById(req.params.id).session(session);

            if (!order) throw new ApiError(404, "Order not found");

            if (["Delivered", "Cancelled"].includes(order.status) && order.status !== status) {
                throw new ApiError(400, `Cannot change a ${order.status.toLowerCase()} order status`);
            }

            if (status === "Cancelled" && !order.inventoryRestoredAt) {
                for (const item of order.items) {
                    if (!(await returnStock(item, session))) stockNotReturned.push(`${item.name} (${item.color}, ${item.size})`);
                }
                order.inventoryRestoredAt = new Date();
            }

            statusChanged = order.status !== status;
            order.status = status;
            order.fulfillment = order.fulfillment || {};
            if (status === "Shipped" && !order.fulfillment?.shippedAt) {
                order.fulfillment.shippedAt = new Date();
            }
            if (status === "Delivered" && !order.fulfillment?.deliveredAt) {
                order.fulfillment.deliveredAt = new Date();
            }
            await order.save({ session });
        });
    } finally {
        await session.endSession();
    }

    if (status === "Cancelled") notifyBackInStock(order.items.map((item) => item.productId));

    // Saving the same status again shouldn't email the customer again
    if (statusChanged) await sendOrderStatusEmail(order);
    // Lists the items whose size was renamed or removed since the order
    return res.status(200).json(new ApiResponse(200, { ...order.toJSON(), stockNotReturned }, "Order status updated successfully"));
});

export const updateOrderFulfillment = asyncHandler(async (req, res) => {
    const { courier = "", trackingNumber = "", internalNotes = "", shippedAt = null, deliveredAt = null } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, "Order not found");

    const parseDate = (value, label) => {
        if (!value) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) throw new ApiError(400, `Invalid ${label}`);
        return date;
    };

    order.fulfillment = {
        courier: String(courier).trim().slice(0, 120),
        trackingNumber: String(trackingNumber).trim().slice(0, 120),
        internalNotes: String(internalNotes).trim().slice(0, 1000),
        shippedAt: parseDate(shippedAt, "shipped date"),
        deliveredAt: parseDate(deliveredAt, "delivered date")
    };
    await order.save();
    return res.status(200).json(new ApiResponse(200, order, "Fulfillment details updated successfully"));
});

export const deleteOrder = asyncHandler(async (req, res) => {
    // Cancelling is what returns the stock, and delivered orders are kept as records
    const order = await Order.findOneAndDelete({ _id: req.params.id, status: "Cancelled" });
    if (!order) {
        if (!(await Order.exists({ _id: req.params.id }))) throw new ApiError(404, "Order not found");
        throw new ApiError(409, "Only cancelled orders can be deleted. Cancel this order first.");
    }

    return res.status(200).json(new ApiResponse(200, {}, "Order deleted successfully"));
});
