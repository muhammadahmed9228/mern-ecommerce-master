// Deployment-level store identity, read from the environment on every call so
// scripts and tests can set variables before use.
// StoreSettings (database) values take precedence over the name and support
// email here; see modules/settings/settings.service.js.

const DEFAULT_SITE_URL = "http://localhost:5173";

const read = (name, fallback = "") => process.env[name]?.trim() || fallback;

export const getStoreDefaults = () => ({
    storeName: read("STORE_NAME", "My Store"),
    supportEmail: read("STORE_SUPPORT_EMAIL")
});

export const getPublicSiteUrl = () =>
    read("PUBLIC_SITE_URL", read("CLIENT_URL", DEFAULT_SITE_URL)).replace(/\/+$/, "");

// Resend's shared sandbox sender only delivers to the Resend account owner.
// Set EMAIL_FROM to an address on a verified domain before going live.
export const getSenderAddress = () => read("EMAIL_FROM", "onboarding@resend.dev");

export const getImageFolder = () => read("IMAGEKIT_FOLDER", "/store/products");

// Prefix for generated SKUs and order numbers
export const getStoreCode = () => read("STORE_CODE", "ST").toUpperCase();

// Decides where a day starts in analytics, date filters and coupon expiry, and
// the times in order exports
export const getStoreTimeZone = () => read("STORE_TIMEZONE", "Asia/Karachi");

const CURRENCY_SYMBOLS = { PKR: "Rs.", USD: "$", EUR: "€", GBP: "£", AED: "AED", SAR: "SAR", INR: "₹", CAD: "CA$", AUD: "A$" };
const NO_DECIMALS = ["PKR", "INR", "JPY", "KRW"]; // Shown as 1,250 instead of 1,250.00

// The country the store sells in, and the currency its prices are stored and
// charged in. The storefront has the same settings, as VITE_STORE_COUNTRY and so on.
export const getMarket = () => {
    const country = read("STORE_COUNTRY", "Pakistan");
    const currency = read("STORE_CURRENCY", "PKR").toUpperCase();
    const symbol = read("STORE_CURRENCY_SYMBOL", CURRENCY_SYMBOLS[currency] || currency);
    return {
        country,
        currency,
        currencyPrefix: /[\p{L}.]$/u.test(symbol) ? `${symbol} ` : symbol, // "Rs. 100", but "$100"
        minDecimals: NO_DECIMALS.includes(currency) ? 0 : 2,
        // Used to turn +92 300... into the local 0300... for couriers. Empty keeps the number international.
        phoneCode: read("STORE_PHONE_CODE", country === "Pakistan" ? "92" : "").replace(/\D/g, "")
    };
};

// Rough values of one Pakistani rupee, as a starting point. The admin sets the
// real rates in the store settings.
const RUPEE_RATES = { PKR: 1, USD: 0.0036, GBP: 0.0028, AED: 0.0132, EUR: 0.0031, SAR: 0.0135, INR: 0.31, CAD: 0.005, AUD: 0.0055 };
const DISPLAY_CURRENCIES = ["PKR", "USD", "GBP", "AED"];

// What one unit of the store's currency is worth in each currency on offer
export const getDefaultCurrencyRates = () => {
    const { currency } = getMarket();
    const others = RUPEE_RATES[currency] ? DISPLAY_CURRENCIES.filter((code) => code !== currency) : [];
    return {
        [currency]: 1,
        ...Object.fromEntries(others.map((code) => [code, Number((RUPEE_RATES[code] / RUPEE_RATES[currency]).toPrecision(6))]))
    };
};

// These amounts are in rupees, so stores with another currency start at 0 (off)
const getRupeeDefault = (amount) => (getMarket().currency === "PKR" ? amount : 0);

// Cart subtotal from which delivery is free, until StoreSettings says otherwise.
// 0 turns free delivery off.
export const getDefaultFreeShippingThreshold = () => getRupeeDefault(5000);

// Taken off orders paid by bank transfer, until StoreSettings says otherwise
export const getDefaultBankTransferDiscount = () => getRupeeDefault(100);

export const ANNOUNCEMENT_COLORS = {
    background: "#111111",
    text: "#FFFFFF"
};
