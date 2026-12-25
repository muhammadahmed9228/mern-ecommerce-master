// Safepay hosted checkout. The addresses, fields and signature follow Safepay's
// own SDK and documentation:
//   https://github.com/getsafepay/safepay-python
//   https://safepay-docs.netlify.app/concepts/fetch-tracker/
//   https://safepay-docs.netlify.app/developers/webhooks/verify-hmac-signatures/
import crypto from "node:crypto";
import axios from "axios";
import { isSameHex } from "../utils/payment.utils.js";

const TIMEOUT_MS = 8000; // Webhooks have to be answered within 10 seconds
const HOSTS = {
    sandbox: { api: "https://sandbox.api.getsafepay.com", checkout: "https://sandbox.api.getsafepay.com" },
    production: { api: "https://api.getsafepay.com", checkout: "https://getsafepay.com" }
};

// Everything else, such as STARTED, ENROLLED and AUTHORIZED, is still open:
// after a declined card the customer can try again in the same session.
const OUTCOMES = {
    TRACKER_ENDED: "paid",
    TRACKER_CANCELLED: "failed",
    TRACKER_EXPIRED: "failed",
    TRACKER_REFUNDED: "refunded",
    TRACKER_PARTIAL_REFUND: "review",
    TRACKER_DISPUTED: "review",
    TRACKER_REVERSED: "review",
    TRACKER_VOIDED: "review"
};
const OPEN_STATES = ["TRACKER_STARTED", "TRACKER_ENROLLED", "TRACKER_AUTHORIZED"];
const HELD_STATE = "TRACKER_AUTHORIZED"; // The bank has set the money aside, but it isn't collected yet

const read = (name) => process.env[name]?.trim() || "";

const getEnvironment = () => {
    const name = read("SAFEPAY_ENV").toLowerCase() || "sandbox";
    return name === "live" ? "production" : name;
};

// Test cards cost nothing, so on a live store they would be free orders
const isEnvironmentAllowed = () =>
    getEnvironment() !== "sandbox" || process.env.NODE_ENV !== "production" || read("SAFEPAY_ALLOW_SANDBOX").toLowerCase() === "true";

// The JSON without spaces and with other alphabets escaped, as PHP and Python write it
const toCompactJson = (rawBody) => {
    try {
        return JSON.stringify(JSON.parse(rawBody.toString("utf8")))
            .replace(/[\u007f-\uffff]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
    } catch {
        return null;
    }
};

const isText = (value) => typeof value === "string" && value !== "" && value.length <= 200;

const call = async (method, path, data) => {
    const response = await axios.request({
        method,
        url: `${HOSTS[getEnvironment()].api}${path}`,
        timeout: TIMEOUT_MS,
        maxRedirects: 0,
        headers: { "X-SFPY-MERCHANT-SECRET": read("SAFEPAY_SECRET_KEY"), "Content-Type": "application/json" },
        ...(data && { data })
    });
    return response.data?.data;
};

const toMoney = (value) =>
    (Number.isSafeInteger(value?.amount) && isText(value?.currency) ? { amountMinor: value.amount, currency: value.currency } : null);

export const safepayProvider = {
    name: "safepay",

    isConfigured: () => Object.hasOwn(HOSTS, getEnvironment()) && isEnvironmentAllowed() &&
        ["SAFEPAY_API_KEY", "SAFEPAY_SECRET_KEY", "SAFEPAY_WEBHOOK_SECRET"].every((name) => read(name)),

    supportsCurrency: (currency) => ["PKR", "USD"].includes(currency),

    // Resolves to the id of a new payment session at Safepay
    createSession: async ({ amountMinor, currency, orderNumber }) => {
        const data = await call("post", "/order/payments/v3/", {
            merchant_api_key: read("SAFEPAY_API_KEY"),
            intent: "CYBERSOURCE",
            mode: "payment",
            currency,
            amount: amountMinor,
            include_fees: false,
            metadata: { order_id: orderNumber }
        });
        const gatewayId = data?.tracker?.token;
        if (!isText(gatewayId)) throw new Error("Safepay didn't return a tracker");
        return gatewayId;
    },

    // A link that works for one hour, for the page where the customer pays
    createCheckoutUrl: async ({ gatewayId, orderNumber, returnUrl, cancelUrl }) => {
        const token = await call("post", "/client/passport/v1/token");
        if (typeof token !== "string" || !token) throw new Error("Safepay didn't return a checkout token");
        const query = new URLSearchParams({
            tbt: token,
            tracker: gatewayId,
            environment: getEnvironment(),
            source: "hosted",
            redirect_url: returnUrl,
            cancel_url: cancelUrl,
            order_id: orderNumber
        });
        return `${HOSTS[getEnvironment()].checkout}/embedded/?${query}`;
    },

    // What Safepay itself says about a session, without the card and customer
    // details that are also in the answer
    fetchPayment: async (gatewayId) => {
        const data = await call("get", `/reporter/api/v1/payments/${encodeURIComponent(gatewayId)}`);
        const tracker = data?.tracker ?? data;
        const quoted = toMoney(tracker?.purchase_totals?.quote_amount);
        const charged = toMoney(tracker?.charge?.amount);
        const problem = [
            [!isText(tracker?.token), "tracker.token"], [!isText(tracker?.state), "tracker.state"],
            [!quoted, "tracker.purchase_totals.quote_amount"], [tracker?.charge?.amount && !charged, "tracker.charge.amount"]
        ].find(([isWrong]) => isWrong);
        if (problem) throw new Error(`Safepay sent an unexpected answer: check ${problem[1]}`);
        const isOurs = (!tracker.client?.api_key || tracker.client.api_key === read("SAFEPAY_API_KEY")) &&
            (!tracker.environment || tracker.environment === getEnvironment());
        const metadata = tracker.metadata?.order_id;
        return {
            gatewayId: tracker.token,
            orderNumber: metadata?.value ?? metadata,
            amounts: [quoted, charged].filter(Boolean),
            isOurs,
            state: tracker.state,
            isHeld: tracker.state === HELD_STATE,
            chargeId: isText(tracker.charge?.token) ? tracker.charge.token : "",
            outcome: OUTCOMES[tracker.state] || (OPEN_STATES.includes(tracker.state) ? "pending" : "review")
        };
    },

    // `rawBody` is the exact bytes received: parsing and writing the JSON again
    // could change them, and with them the signature. Safepay's own SDKs differ
    // on whether it signs those or the compact JSON, so like its Python SDK this
    // accepts both. Either way it can only be made with the shared secret.
    isSignatureValid: (rawBody, headers) => [rawBody, toCompactJson(rawBody)].some((signed) => {
        if (signed === null) return false;
        const expected = crypto.createHmac("sha512", read("SAFEPAY_WEBHOOK_SECRET")).update(signed).digest("hex");
        return isSameHex(expected, headers["x-sfpy-signature"]);
    }),

    // Null if the message doesn't have the documented shape
    parseEvent: (payload) => {
        if (!isText(payload?.token) || !isText(payload?.type)) return null;
        const gatewayId = payload.data?.tracker;
        const isFailure = payload.type === "payment.failed";
        return {
            id: payload.token,
            type: payload.type,
            gatewayId: isText(gatewayId) ? gatewayId : "",
            isSuccess: payload.type === "payment.succeeded",
            failure: isFailure ? (isText(payload.data?.category) ? payload.data.category : "declined") : ""
        };
    }
};
