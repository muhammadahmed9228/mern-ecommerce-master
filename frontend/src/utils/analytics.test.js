import assert from "node:assert/strict";
import process from "node:process";
import test from "node:test";
import { setConsent } from "./consent.js";

let copies = 0;
// A fresh copy of the module, which reads its settings when it loads
const load = async ({ pixel = "", google = "", pathname = "/", consent = "accepted" } = {}) => {
  setConsent(consent);
  process.env.VITE_META_PIXEL_ID = pixel;
  process.env.VITE_GA4_MEASUREMENT_ID = google;
  const scripts = [];
  globalThis.window = { location: { pathname } };
  globalThis.document = { createElement: () => ({}), head: { appendChild: (script) => scripts.push(script.src) } };
  copies += 1;
  const analytics = await import(`./analytics.js?copy=${copies}`);
  return { analytics, scripts, meta: () => window.fbq.queue, google: () => window.dataLayer.map((entry) => [...entry]) };
};
test.after(() => {
  delete globalThis.window;
  delete globalThis.document;
});

const item = { id: "p1", name: "Chair", variant: "Oak / M", price: 1000, quantity: 2 };

test("nothing is loaded or sent without the IDs", async () => {
  const { analytics, scripts } = await load();
  assert.equal(analytics.initAnalytics(), false);
  analytics.trackViewContent(item);
  analytics.trackAddToCart([item]);
  analytics.trackInitiateCheckout([item], 2000);
  analytics.trackSearch("chair");
  analytics.trackPurchase({ orderId: "1", total: 1, items: [item] });
  assert.deepEqual(scripts, []);
  assert.equal(window.fbq, undefined);
  assert.equal(window.dataLayer, undefined);
});

test("nothing is loaded or sent until the visitor accepts", async () => {
  for (const consent of [null, "declined"]) {
    const { analytics, scripts } = await load({ pixel: "123", google: "G-1", consent });
    assert.deepEqual(analytics.trackingServices, ["Google Analytics", "Meta Pixel"]);
    assert.equal(analytics.initAnalytics(), false);
    analytics.trackPurchase({ orderId: "1", total: 1, items: [item] });
    assert.deepEqual([scripts, window.fbq, window.dataLayer], [[], undefined, undefined]);
    setConsent("accepted");
    assert.equal(analytics.initAnalytics(), true);
    assert.equal(scripts.length, 2);
    setConsent("declined");
    const sent = window.fbq.queue.length;
    analytics.trackSearch("chair");
    assert.equal(window.fbq.queue.length, sent);
  }
});

test("taking consent back removes the services' cookies and reloads without them", async () => {
  const { analytics } = await load({ pixel: "123", google: "G-1" });
  const written = [];
  let reloads = 0;
  Object.defineProperty(document, "cookie", { get: () => "_ga=1; _ga_ABC=2; _fbp=3; cart=4", set: (value) => { written.push(value); } });
  Object.assign(window.location, { hostname: "www.shop.test", reload: () => { reloads += 1; } });
  analytics.stopAnalytics();
  assert.equal(reloads, 0); // Nothing was loaded yet
  analytics.initAnalytics();
  analytics.stopAnalytics();
  assert.equal(reloads, 1);
  assert.equal(window["ga-disable-G-1"], true);
  assert.ok(written.includes("_ga_ABC=; path=/; max-age=0; domain=shop.test"));
  assert.ok(!written.some((cookie) => cookie.startsWith("cart")));
});

test("each service works without the other, and scripts are loaded once", async () => {
  const { analytics, scripts, meta } = await load({ pixel: "123" });
  analytics.initAnalytics();
  analytics.trackSearch("chair");
  assert.deepEqual(scripts, ["https://connect.facebook.net/en_US/fbevents.js"]);
  assert.deepEqual(meta(), [["init", "123"], ["track", "PageView"], ["track", "Search", { search_string: "chair" }]]);
  assert.equal(window.gtag, undefined);

  const other = await load({ google: "G-1" });
  other.analytics.trackSearch("chair");
  assert.deepEqual(other.scripts, ["https://www.googletagmanager.com/gtag/js?id=G-1"]);
  assert.deepEqual(other.google().at(-1), ["event", "search", { search_term: "chair" }]);
  assert.equal(window.fbq, undefined);
});

test("a purchase carries the order number, total, currency and items", async () => {
  const { analytics, meta, google } = await load({ pixel: "123", google: "G-1" });
  analytics.trackPurchase({ orderId: "ST-1", total: 2250, shipping: 250, coupon: "SAVE", items: [item] });
  assert.deepEqual(meta().at(-1), ["track", "Purchase", {
    content_ids: ["p1"], content_type: "product", contents: [{ id: "p1", quantity: 2, item_price: 1000 }],
    value: 2250, currency: "PKR", order_id: "ST-1", num_items: 2,
  }, { eventID: "ST-1" }]);
  assert.deepEqual(google().at(-1), ["event", "purchase", {
    transaction_id: "ST-1", currency: "PKR", value: 2250, shipping: 250, coupon: "SAVE",
    items: [{ item_id: "p1", item_name: "Chair", item_variant: "Oak / M", price: 1000, quantity: 2 }],
  }]);
});

test("cart events add up the items", async () => {
  const { analytics, meta, google } = await load({ pixel: "123", google: "G-1" });
  const lines = [{ productId: "p1", name: "Chair", color: "Oak", size: "M", unitPrice: 1000, quantity: 2 }, { productId: "p2", name: "Mug", unitPrice: 99.5, quantity: 1 }];
  analytics.trackAddToCart(analytics.toTrackedItems(lines));
  assert.equal(meta().at(-1)[1], "AddToCart");
  assert.equal(meta().at(-1)[2].value, 2099.5);
  assert.equal(google().at(-1)[1], "add_to_cart");
  analytics.trackInitiateCheckout(analytics.toTrackedItems(lines), 1800);
  assert.deepEqual([meta().at(-1)[1], meta().at(-1)[2].value, meta().at(-1)[2].num_items], ["InitiateCheckout", 1800, 3]);
  assert.equal(google().at(-1)[1], "begin_checkout");
  analytics.trackViewContent(item);
  assert.deepEqual([meta().at(-1)[1], meta().at(-1)[2].value], ["ViewContent", 1000]);
  assert.equal(google().at(-1)[1], "view_item");
});

test("pages with a personal token in their address are never reported", async () => {
  const { analytics, scripts } = await load({ pixel: "123", google: "G-1", pathname: "/recover-cart/secret" });
  assert.equal(analytics.initAnalytics(), false);
  analytics.trackSearch("chair");
  assert.deepEqual(scripts, []);
  window.location.pathname = "/checkout";
  assert.equal(analytics.initAnalytics(), true);
  assert.equal(scripts.length, 2);
});

test("a blocked or broken script never causes an error", async () => {
  const { analytics } = await load({ pixel: "123", google: "G-1" });
  document.head.appendChild = () => { throw new Error("blocked"); };
  assert.doesNotThrow(() => analytics.initAnalytics());
  window.fbq = window.gtag = () => { throw new Error("broken"); };
  assert.doesNotThrow(() => analytics.trackAddToCart([item]));
});

test("pages with a personal token in their address are never tracked", async () => {
  for (const pathname of ["/reset-password/abc", "/verify-email/abc", "/recover-cart/abc", "/unsubscribe/abc"]) {
    const { analytics, scripts } = await load({ pixel: "123", google: "G-1", pathname });
    assert.equal(analytics.initAnalytics(), false);
    assert.deepEqual(scripts, []);
  }
});
