// Meta Pixel and Google Analytics 4 shopping events. Set VITE_META_PIXEL_ID
// and/or VITE_GA4_MEASUREMENT_ID to turn them on. Without them, and until the
// visitor accepts tracking, nothing is loaded and every function here does
// nothing. Tracking never throws.
import { getConsent } from "./consent.js";
import { BASE_CURRENCY } from "./formatPrice.js";

const env = import.meta.env ?? globalThis.process?.env ?? {};
const pixelId = env.VITE_META_PIXEL_ID?.trim();
const measurementId = env.VITE_GA4_MEASUREMENT_ID?.trim();

// The services this store uses, for the cookie banner and the privacy policy
export const trackingServices = [measurementId && "Google Analytics", pixelId && "Meta Pixel"].filter(Boolean);

// The address of these pages holds a personal token that others must not see
const PRIVATE_PATHS = ["/recover-cart/", "/unsubscribe/", "/verify-email/", "/reset-password/"];

let isLoaded = false;

const addScript = (src) => {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
};

const loadPixel = () => {
  if (!window.fbq) {
    // Queues calls until the script has loaded, like Meta's own snippet
    const fbq = function fbq(...args) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    };
    Object.assign(fbq, { push: fbq, loaded: true, version: "2.0", queue: [] });
    window.fbq = fbq;
    window._fbq ||= fbq;
    addScript("https://connect.facebook.net/en_US/fbevents.js");
  }
  window.fbq("init", pixelId);
  window.fbq("track", "PageView");
};

const loadGoogle = () => {
  window.dataLayer ||= [];
  window.gtag ||= function gtag() {
    window.dataLayer.push(arguments); // gtag.js only reads `arguments` objects
  };
  window.gtag("js", new Date());
  window.gtag("config", measurementId);
  addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`);
};

const safely = (task) => {
  try {
    return task();
  } catch {
    return undefined; // Blocked or broken tracking must not affect shopping
  }
};

// Safe to call often: loads the scripts once. Page changes after that are
// followed by both scripts themselves.
export const initAnalytics = () => safely(() => {
  if (typeof window === "undefined" || !trackingServices.length || getConsent() !== "accepted") return false;
  if (PRIVATE_PATHS.some((path) => window.location.pathname.startsWith(path))) return false;
  if (!isLoaded) {
    isLoaded = true;
    if (pixelId) safely(loadPixel);
    if (measurementId) safely(loadGoogle);
  }
  return true;
}) ?? false;

// Also removed from the parent domains, where both services put their cookies
const removeCookies = () => {
  const names = document.cookie.split(";").map((cookie) => cookie.split("=")[0].trim()).filter((name) => /^_(ga|gid|fbp|fbc)/.test(name));
  const labels = window.location.hostname.split(".");
  const domains = ["", ...labels.map((_, index) => `; domain=${labels.slice(index).join(".")}`)];
  for (const name of names) {
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
};

// For a visitor who takes back their consent. Loaded scripts can't be removed,
// so the page is reloaded without them.
export const stopAnalytics = () => safely(() => {
  if (isLoaded && measurementId) window[`ga-disable-${measurementId}`] = true;
  removeCookies();
  if (isLoaded) window.location.reload();
});

const send = ([metaName, metaData, metaOptions], [googleName, googleData]) => {
  if (!initAnalytics()) return;
  if (pixelId) safely(() => window.fbq("track", metaName, metaData, ...(metaOptions ? [metaOptions] : [])));
  if (measurementId) safely(() => window.gtag("event", googleName, googleData));
};

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

const getValue = (items) => round(items.reduce((sum, { price, quantity }) => sum + price * quantity, 0));

const toMeta = (items, value) => ({
  content_ids: items.map(({ id }) => id),
  content_type: "product",
  contents: items.map(({ id, quantity, price }) => ({ id, quantity, item_price: round(price) })),
  value,
  currency: BASE_CURRENCY,
});

const toGoogle = (items, value) => ({
  currency: BASE_CURRENCY,
  value,
  items: items.map(({ id, name, variant, quantity, price }) => ({
    item_id: id,
    item_name: name,
    ...(variant && { item_variant: variant }),
    price: round(price),
    quantity,
  })),
});

// Turns cart or order lines into the shape used below. Prices are in the store's currency.
export const toTrackedItems = (lines) => lines.map(({ productId, name, color, size, unitPrice, quantity }) => ({
  id: String(productId),
  name,
  variant: [color, size].filter(Boolean).join(" / "),
  price: Number(unitPrice) || 0,
  quantity,
}));

// Items are { id, name, variant, price, quantity }
export const trackViewContent = (item) => {
  const items = [{ ...item, quantity: 1 }];
  const value = getValue(items);
  send(["ViewContent", { ...toMeta(items, value), content_name: item.name }], ["view_item", toGoogle(items, value)]);
};

export const trackAddToCart = (items) => {
  const value = getValue(items);
  send(["AddToCart", toMeta(items, value)], ["add_to_cart", toGoogle(items, value)]);
};

// `value` is the cart's worth after bundle savings
export const trackInitiateCheckout = (items, value) => {
  const count = items.reduce((sum, { quantity }) => sum + quantity, 0);
  send(["InitiateCheckout", { ...toMeta(items, round(value)), num_items: count }], ["begin_checkout", toGoogle(items, round(value))]);
};

export const trackSearch = (term) =>
  send(["Search", { search_string: term }], ["search", { search_term: term }]);

export const trackPurchase = ({ orderId, total, shipping, coupon, items }) => {
  // The order number lets both services drop a repeated event
  send(
    ["Purchase", { ...toMeta(items, round(total)), order_id: orderId, num_items: items.reduce((sum, { quantity }) => sum + quantity, 0) }, { eventID: orderId }],
    ["purchase", { transaction_id: orderId, ...toGoogle(items, round(total)), shipping: round(shipping), ...(coupon && { coupon }) }],
  );
};
