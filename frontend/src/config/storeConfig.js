// Storefront identity: edit this file, or set the matching VITE_* variable.
// Also imported by vite.config.js and scripts/prerender.mjs, which run in Node,
// so keep it free of browser APIs and asset imports. (The logo is src/assets/logo.png.)
// Colors and fonts live in src/index.css, one block per design preset.
import { createMarket } from "./market.js";
import { pickThemePreset } from "./theme.js";

const env = import.meta.env ?? globalThis.process?.env ?? {};
const read = (value, fallback = "") => value?.trim() || fallback;

const name = read(env.VITE_STORE_NAME, "My Store");
const phone = read(env.VITE_STORE_PHONE);

// Anything left empty is hidden in the UI instead of showing a placeholder.
export const storeConfig = {
  name,
  tagline: read(env.VITE_STORE_TAGLINE, "Thoughtfully Selected Products"),
  description: `Discover ${name}'s collection of quality products, chosen for thoughtful detail and lasting style.`,
  about: `${name} was created with a simple belief: good products should be easy to find and a pleasure to own. We create and curate pieces that combine lasting quality with thoughtful detail.`,
  siteUrl: read(env.VITE_SITE_URL, "http://localhost:5173").replace(/\/+$/, ""),

  // The storefront's design: "standard", "pro" or "enterprise". Left empty, it
  // follows the backend's STORE_PLAN. VITE_STORE_THEME wins over the value here.
  themePreset: pickThemePreset(env.VITE_STORE_THEME, ""),

  contact: {
    email: read(env.VITE_STORE_EMAIL, "support@example.com"),
    phone,
    // International format, digits only, e.g. 15551234567
    whatsapp: read(env.VITE_STORE_WHATSAPP).replace(/\D/g, ""),
    address: read(env.VITE_STORE_ADDRESS),
  },

  social: {
    instagram: read(env.VITE_SOCIAL_INSTAGRAM),
    facebook: read(env.VITE_SOCIAL_FACEBOOK),
    twitter: read(env.VITE_SOCIAL_TWITTER),
    tiktok: read(env.VITE_SOCIAL_TIKTOK),
  },

  // Bank Transfer is offered at checkout only when an account number is set.
  bankTransfer: {
    bankName: read(env.VITE_BANK_NAME),
    accountTitle: read(env.VITE_BANK_ACCOUNT_TITLE),
    accountNumber: read(env.VITE_BANK_ACCOUNT_NUMBER),
    // Where customers send their payment screenshot
    contactPhone: read(env.VITE_BANK_CONTACT_PHONE, phone),
  },

  // Falls back to Cloudflare's always-pass test key, which only works together
  // with their test secret key on the backend.
  turnstileSiteKey: read(env.VITE_TURNSTILE_SITE_KEY, "1x00000000000000000000AA"),

  // Up to 5 chips shown under the empty search box. If empty, the store's
  // first collections are used.
  trendingSearches: read(env.VITE_TRENDING_SEARCHES)
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean),

  // Country, currency, and the cities and couriers named in the policies
  market: createMarket(env),

  footerMenu: [
    { label: "Home page", to: "/" },
    { label: "Shop all", to: "/products" },
    { label: "Track order", to: "/track-order" },
  ],
};
