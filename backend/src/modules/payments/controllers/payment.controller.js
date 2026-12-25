import { ApiError } from "../../../utils/ApiError.js";
import { ApiResponse } from "../../../utils/ApiResponse.js";
import { asyncHandler } from "../../../utils/asyncHandler.js";
import { checkPayment, handleWebhook, startPayment } from "../services/payment.service.js";

const parseOrderNumber = (value) => {
    if (typeof value !== "string" || !/^[A-Z0-9-]{1,60}$/i.test(value.trim())) throw new ApiError(400, "orderNumber is required");
    return value.trim().toUpperCase();
};

// Only the order number and provider are read. The amount comes from the order.
export const initiatePayment = asyncHandler(async (req, res) => {
    const { orderNumber, provider } = req.body || {};
    if (provider !== undefined && typeof provider !== "string") throw new ApiError(400, "provider must be text");
    const payment = await startPayment(req.user, parseOrderNumber(orderNumber), provider);
    return res.status(200).json(new ApiResponse(200, payment, "Payment started"));
});

export const verifyPayment = asyncHandler(async (req, res) => {
    const payment = await checkPayment(req.user, parseOrderNumber(req.params.orderNumber));
    res.set("Cache-Control", "no-store");
    return res.status(200).json(new ApiResponse(200, payment, "Payment status fetched successfully"));
});

export const receiveWebhook = asyncHandler(async (req, res) => {
    const result = await handleWebhook(req.params.provider, req.body, req.headers);
    return res.status(200).json(new ApiResponse(200, null, result));
});
