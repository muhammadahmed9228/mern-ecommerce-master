// PostEx, following its "Merchant API Integration Guide" v4.1.9.
import axios from "axios";
import { toCourierPhone } from "../../orders/order.export.js";
import { CourierError } from "./courierError.js";

const BASE_URL = "https://api.postex.pk/services/integration/api/order";
const TIMEOUT_MS = 20000;
const read = (name) => process.env[name]?.trim() || "";

// Our status for each of theirs. Anything else is still on its way.
const STATUSES = {
    "out for delivery": "Out for Delivery",
    delivered: "Delivered"
};

// The request never reached PostEx, so nothing can have been booked
const NOT_SENT = ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"];

const request = async (method, path, options = {}) => {
    try {
        return await axios.request({
            method,
            url: `${BASE_URL}${path}`,
            timeout: TIMEOUT_MS,
            headers: { token: read("POSTEX_API_TOKEN") },
            ...options
        });
    } catch (error) {
        // Without the error itself, which holds the token
        const status = error.response?.status;
        const message = error.response?.data?.statusMessage || error.response?.data?.message;
        if (status >= 400 && status < 500 && status !== 408) {
            throw new CourierError(typeof message === "string" ? `PostEx: ${message.slice(0, 300)}` : `PostEx refused the request (HTTP ${status})`);
        }
        console.error(`PostEx request failed: ${status ? `HTTP ${status}` : error.code || error.message}`);
        throw new CourierError("PostEx could not be reached. Please try again.", { isUncertain: !NOT_SENT.includes(error.code) });
    }
};

// PostEx can answer HTTP 200 with an error in the body
const requestJson = async (...args) => {
    const { data } = await request(...args);
    if (String(data?.statusCode) !== "200") {
        const message = data?.statusMessage || data?.message;
        throw new CourierError(typeof message === "string" ? `PostEx: ${message.slice(0, 300)}` : "PostEx sent an unexpected answer", {
            isUncertain: typeof message !== "string" || !/^4\d\d$/.test(String(data?.statusCode))
        });
    }
    return data.dist;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const toPakistaniDate = (time) => new Date(time).toLocaleDateString("sv-SE", { timeZone: "Asia/Karachi" }); // 2026-01-31

export const postexProvider = {
    name: "postex",
    label: "PostEx",
    isConfigured: () => Boolean(read("POSTEX_API_TOKEN") && read("POSTEX_PICKUP_ADDRESS_CODE")),

    getCities: async () => {
        const cities = await requestJson("get", "/v2/get-operational-city", { params: { operationalCityType: "delivery" } });
        if (!Array.isArray(cities)) throw new CourierError("PostEx sent an unexpected answer");
        return cities
            .filter(({ isDeliveryCity, operationalCityName }) => String(isDeliveryCity) === "true" && typeof operationalCityName === "string")
            .map(({ operationalCityName }) => operationalCityName.trim());
    },

    createShipment: async ({ order, city, codAmount }) => {
        const shipment = await requestJson("post", "/v3/create-order", {
            data: {
                orderRefNumber: order.orderNumber,
                orderType: "Normal",
                invoicePayment: codAmount,
                invoiceDivision: 1, // One parcel
                items: order.items.reduce((total, { quantity }) => total + quantity, 0),
                orderDetail: order.items.map(({ quantity, name, color, size }) => `${quantity} x ${name} (${color}, ${size})`).join("; ").slice(0, 500),
                customerName: order.customerInfo.name,
                customerPhone: toCourierPhone(order.customerInfo.phone),
                deliveryAddress: [order.shippingInfo.address, order.shippingInfo.postalCode].filter(Boolean).join(" "),
                cityName: city,
                transactionNotes: order.shippingInfo.notes || "",
                pickupAddressCode: read("POSTEX_PICKUP_ADDRESS_CODE")
            }
        });
        const trackingNumber = shipment?.trackingNumber;
        if (typeof trackingNumber !== "string" || !trackingNumber.trim()) {
            throw new CourierError("PostEx didn't return a tracking number", { isUncertain: true });
        }
        return { trackingNumber: trackingNumber.trim(), courierStatus: typeof shipment.orderStatus === "string" ? shipment.orderStatus : "Booked" };
    },

    // Looks for a booking whose answer never arrived. New ones are "unbooked" at
    // PostEx until they are picked up. Null if it isn't on that list, which
    // doesn't prove that it doesn't exist.
    findShipment: async ({ orderNumber, since }) => {
        const shipments = await requestJson("get", "/v2/get-unbooked-orders", {
            params: { startDate: toPakistaniDate(since - DAY_MS), endDate: toPakistaniDate(Date.now() + DAY_MS) }
        });
        if (!Array.isArray(shipments)) throw new CourierError("PostEx sent an unexpected answer");
        const found = shipments.find((shipment) => String(shipment?.orderRefNumber ?? "").trim() === orderNumber);
        const trackingNumber = typeof found?.trackingNumber === "string" ? found.trackingNumber.trim() : "";
        if (!trackingNumber) return null;
        return { trackingNumber, courierStatus: typeof found.transactionStatus === "string" && found.transactionStatus.trim() || "Booked" };
    },

    // The airway bill as a PDF
    getLabel: async (trackingNumber) => {
        const { data } = await request("get", "/v1/get-invoice", { params: { trackingNumbers: trackingNumber }, responseType: "arraybuffer" });
        return Buffer.from(data);
    },

    track: async (trackingNumber) => {
        const shipment = await requestJson("get", `/v1/track-order/${encodeURIComponent(trackingNumber)}`);
        const courierStatus = shipment?.transactionStatus;
        if (typeof courierStatus !== "string" || !courierStatus.trim()) throw new CourierError("PostEx sent an unexpected answer");
        return { courierStatus: courierStatus.trim(), status: STATUSES[courierStatus.trim().toLowerCase()] || null };
    }
};
