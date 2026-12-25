import { payfastProvider } from "./payfast.provider.js";
import { safepayProvider } from "./safepay.provider.js";

const PROVIDERS = { safepay: safepayProvider, payfast: payfastProvider };

export const getPaymentProvider = (name) => (Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : null);

// The provider chosen in the environment, or null if it can't be used
export const getActiveProvider = (currency) => {
    const provider = getPaymentProvider(process.env.PAYMENT_PROVIDER?.trim().toLowerCase());
    return provider?.isConfigured() && provider.supportsCurrency(currency) ? provider : null;
};
