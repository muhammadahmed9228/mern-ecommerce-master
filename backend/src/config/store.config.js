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

// Decides where a day starts in analytics, and the times in order exports
export const getStoreTimeZone = () => read("STORE_TIMEZONE", "Asia/Karachi");

// What one Pakistani rupee is worth. Prices are stored and charged in PKR.
export const DEFAULT_CURRENCY_RATES = { PKR: 1, USD: 0.0036, GBP: 0.0028, AED: 0.0132 };

// Cart subtotal from which delivery is free, until StoreSettings says otherwise.
// 0 turns free delivery off.
export const DEFAULT_FREE_SHIPPING_THRESHOLD = 5000;

// Taken off orders paid by bank transfer, until StoreSettings says otherwise
export const DEFAULT_BANK_TRANSFER_DISCOUNT = 100;

export const ANNOUNCEMENT_COLORS = {
    background: "#111111",
    text: "#FFFFFF"
};
