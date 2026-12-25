import { isVerifyToken, isWebhookConfigured, isWebhookSignatureValid, recordDeliveryReports } from "../../services/whatsapp.service.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

const assertConfigured = () => {
    if (!isWebhookConfigured()) throw new ApiError(503, "WhatsApp delivery reports aren't set up");
};

// Meta calls this once, when the address is entered in its dashboard
export const verifyWebhook = asyncHandler(async (req, res) => {
    assertConfigured();
    const { "hub.mode": mode, "hub.verify_token": token, "hub.challenge": challenge } = req.query;
    if (mode !== "subscribe" || typeof challenge !== "string" || !isVerifyToken(token)) throw new ApiError(403, "Wrong verify token");
    return res.status(200).type("text/plain").send(challenge);
});

// Reports are recorded even while the feature is off: they are about messages already sent
export const receiveReports = asyncHandler(async (req, res) => {
    assertConfigured();
    if (!Buffer.isBuffer(req.body) || !isWebhookSignatureValid(req.body, req.headers["x-hub-signature-256"])) {
        throw new ApiError(401, "Invalid webhook signature");
    }
    let payload;
    try {
        payload = JSON.parse(req.body.toString("utf8"));
    } catch {
        throw new ApiError(400, "The webhook could not be read");
    }
    await recordDeliveryReports(payload);
    return res.status(200).json(new ApiResponse(200, null, "Received"));
});
