// Order updates through Meta's WhatsApp Cloud API. Nothing here ever throws or
// holds up an order: problems are logged, and kept in WhatsAppMessage.
import crypto from "node:crypto";
import axios from "axios";
import { formatMoney } from "../utils/money.js";
import { isFeatureEnabled } from "../modules/settings/settings.service.js";
import { WhatsAppMessage } from "./whatsappMessage.model.js";

const TIMEOUT_MS = 10000;
const read = (name, fallback = "") => process.env[name]?.trim() || fallback;

// Each template has to be approved in Meta's WhatsApp Manager, with the same
// number of variables in the same order (see README.md).
const MESSAGES = {
    placed: {
        getTemplate: () => read("WHATSAPP_TEMPLATE_ORDER_PLACED", "order_placed"),
        getValues: (order) => [order.customerInfo.name, order.orderNumber, formatMoney(order.pricing.total)]
    },
    dispatched: {
        getTemplate: () => read("WHATSAPP_TEMPLATE_ORDER_DISPATCHED", "order_dispatched"),
        getValues: (order) => [order.customerInfo.name, order.orderNumber, order.fulfillment.courier, order.fulfillment.trackingNumber]
    },
    delivered: {
        getTemplate: () => read("WHATSAPP_TEMPLATE_ORDER_DELIVERED", "order_delivered"),
        getValues: (order) => [order.customerInfo.name, order.orderNumber]
    }
};

export const isWhatsAppConfigured = () => Boolean(read("WHATSAPP_TOKEN") && read("WHATSAPP_PHONE_NUMBER_ID"));

// 03001234567, 923001234567 and +923001234567 all become +923001234567.
// Null for anything that isn't a Pakistani mobile number.
export const toWhatsAppNumber = (phone) => {
    const value = String(phone ?? "").trim();
    if (!/^\+?[\d\s().-]+$/.test(value)) return null;
    const match = /^(?:\+92|92|0)(3\d{9})$/.exec(value.replace(/[\s().-]/g, ""));
    return match ? `+92${match[1]}` : null;
};

const maskNumber = (number) => `${number.slice(0, 5)}*****${number.slice(-2)}`;

// Template variables have to be one line of text
const toParameter = (value) => ({ type: "text", text: String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 200) });

const callApi = async (to, template, values) => {
    const { data } = await axios.request({
        method: "post",
        url: `https://graph.facebook.com/${read("WHATSAPP_API_VERSION", "v27.0")}/${read("WHATSAPP_PHONE_NUMBER_ID")}/messages`,
        timeout: TIMEOUT_MS,
        headers: { Authorization: `Bearer ${read("WHATSAPP_TOKEN")}` },
        data: {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to,
            type: "template",
            template: {
                name: template,
                language: { code: read("WHATSAPP_TEMPLATE_LANGUAGE", "en") },
                components: [{ type: "body", parameters: values.map(toParameter) }]
            }
        }
    });
    const messageId = data?.messages?.[0]?.id;
    if (typeof messageId !== "string") throw new Error("WhatsApp sent an unexpected answer");
    return messageId;
};

// Without the request, which holds the access token and the phone number
const describeError = (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;
    return [status ? `HTTP ${status}` : error.code || error.message, code && `code ${code}`].filter(Boolean).join(", ");
};

// True if WhatsApp accepted the message
const notify = async (order, event) => {
    try {
        if (order.whatsappOptIn !== true || !(await isFeatureEnabled("whatsappNotifications"))) return false;

        const label = `WhatsApp "${event}" message for order ${order.orderNumber}`;
        const to = toWhatsAppNumber(order.customerInfo.phone);
        if (!to) {
            console.warn(`${label} not sent: the phone number isn't a Pakistani mobile number`);
            return false;
        }
        const { getTemplate, getValues } = MESSAGES[event];
        if (!isWhatsAppConfigured()) {
            console.log(`${label} not sent: WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing (template ${getTemplate()})`);
            return false;
        }

        let message;
        try {
            message = await WhatsAppMessage.create({ order: order._id, event });
        } catch (error) {
            if (error?.code === 11000) return false; // Already sent, or being sent
            throw error;
        }

        try {
            message.messageId = await callApi(to, getTemplate(), getValues(order));
            message.status = "accepted";
            console.log(`${label} accepted for ${maskNumber(to)} (ID: ${message.messageId})`);
        } catch (error) {
            message.status = "failed";
            message.error = describeError(error);
            console.error(`${label} failed: ${message.error}`);
        }
        await message.save();
        return message.status === "accepted";
    } catch (error) {
        console.error("WhatsApp notification failed:", error.message);
        return false;
    }
};

export const notifyOrderPlaced = (order) => notify(order, "placed");

// The message names the courier and tracking number, so it waits for both
export const notifyOrderDispatched = async (order) =>
    ["Shipped", "Out for Delivery"].includes(order.status) && Boolean(order.fulfillment?.courier && order.fulfillment?.trackingNumber) &&
    notify(order, "dispatched");

export const notifyOrderDelivered = async (order) => order.status === "Delivered" && notify(order, "delivered");

// --- Delivery reports from Meta's webhook ---
// https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint

export const isWebhookConfigured = () => Boolean(read("WHATSAPP_APP_SECRET") && read("WHATSAPP_WEBHOOK_VERIFY_TOKEN"));

const isSameText = (first, second) => {
    const [one, two] = [first, second].map((value) => crypto.createHash("sha256").update(value).digest());
    return crypto.timingSafeEqual(one, two);
};

export const isVerifyToken = (value) => typeof value === "string" && isSameText(value, read("WHATSAPP_WEBHOOK_VERIFY_TOKEN"));

export const isWebhookSignatureValid = (rawBody, signature) => {
    const expected = `sha256=${crypto.createHmac("sha256", read("WHATSAPP_APP_SECRET")).update(rawBody).digest("hex")}`;
    return typeof signature === "string" && isSameText(signature.toLowerCase(), expected);
};

// Reports can arrive twice and in any order, so a message only moves forward
const EARLIER_STATUSES = {
    sent: ["sending", "accepted"],
    delivered: ["sending", "accepted", "sent"],
    read: ["sending", "accepted", "sent", "delivered"],
    failed: ["sending", "accepted", "sent"]
};

const toList = (value) => (Array.isArray(value) ? value : []);

export const recordDeliveryReports = async (payload) => {
    const reports = toList(payload?.entry)
        .flatMap((entry) => toList(entry?.changes))
        .flatMap((change) => toList(change?.value?.statuses));
    for (const { id, status, errors } of reports.filter(Boolean)) {
        if (typeof id !== "string" || !id || !Object.hasOwn(EARLIER_STATUSES, status)) continue;
        const code = Number(toList(errors)[0]?.code);
        const error = status === "failed" ? `code ${Number.isFinite(code) ? code : "unknown"}` : "";
        const { modifiedCount } = await WhatsAppMessage.updateOne({ messageId: id, status: { $in: EARLIER_STATUSES[status] } }, { status, error });
        if (modifiedCount && error) console.error(`WhatsApp could not deliver message ${id}: ${error}`);
    }
};
