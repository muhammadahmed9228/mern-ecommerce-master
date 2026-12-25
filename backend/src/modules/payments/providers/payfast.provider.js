import { ApiError } from "../../../utils/ApiError.js";

// PayFast (gopayfast.com) is not connected yet: its merchant integration guide
// isn't public, and nothing here should be built on guesses about a payment
// gateway. This file only holds the shape every provider has, so PayFast can't
// be switched on by accident. To finish it, get from PayFast:
//   - the merchant integration guide for hosted checkout
//   - test (UAT) credentials: merchant id and secured key
//   - how the callback is signed, and from which exact text
//   - an endpoint to look up a transaction's status, amount and basket id.
//     Without that, a payment can't be verified independently.
const notAvailable = () => {
    throw new ApiError(503, "PayFast payments are not available yet");
};

export const payfastProvider = {
    name: "payfast",
    isConfigured: () => false,
    supportsCurrency: () => false,
    createSession: async () => notAvailable(),
    createCheckoutUrl: async () => notAvailable(),
    fetchPayment: async () => notAvailable(),
    isSignatureValid: () => false,
    parseEvent: () => null
};
