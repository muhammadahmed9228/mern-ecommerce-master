import crypto from "node:crypto";

// Only currencies with 100 minor units (paisa, cents) that a provider names in
// its documentation. Add others only after checking their minor units.
const MINOR_UNITS = { PKR: 100, USD: 100 };

export const isPayableCurrency = (currency) => Object.hasOwn(MINOR_UNITS, currency);

// 1250.5 rupees becomes 125050. Providers take whole numbers, and comparing
// those can't go wrong by a rounding error.
export const toMinorUnits = (amount, currency) => {
    if (!isPayableCurrency(currency)) throw new Error(`Unsupported currency: ${currency}`);
    const exact = amount * MINOR_UNITS[currency];
    const minor = Math.round(exact);
    if (typeof amount !== "number" || !Number.isSafeInteger(minor) || minor <= 0 || Math.abs(exact - minor) > 1e-4) {
        throw new Error("The order total can't be charged");
    }
    return minor;
};

export const createReference = () => `PAY-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;

// Compares without revealing, through timing, how much of it was right
export const isSameHex = (expected, received) => {
    if (typeof received !== "string" || !/^[0-9a-f]+$/i.test(received)) return false;
    const [first, second] = [Buffer.from(expected, "hex"), Buffer.from(received, "hex")];
    return first.length === second.length && received.length === expected.length && crypto.timingSafeEqual(first, second);
};

// What may be written to the logs about a failed provider request. Axios errors
// hold the request, including the secret key, and the response can hold
// customer and card details.
export const describeProviderError = (error) => {
    const status = error?.response?.status;
    return status ? `HTTP ${status}` : error?.code || error?.message || "unknown error";
};
