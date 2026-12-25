import assert from "node:assert/strict";
import test from "node:test";
import { FEATURE_NAMES, getFeatureCatalog, resolveFeatures } from "../src/config/features.js";
import { requireFeature } from "../src/middleware/feature.middleware.js";

test("built features default on", () => {
    const enabled = Object.entries(resolveFeatures({}, "enterprise")).filter(([, on]) => on).map(([name]) => name);
    assert.deepEqual(enabled.sort(), [
        "abandonedCart", "advancedAnalytics", "announcements", "bundleBuilder", "coupons", "courierExport", "multiCurrency", "photoReviews", "recentlyViewed", "shoppableLookbook", "stockAlerts", "wishlist"
    ]);
});

test("add-ons that need setup are off, but can be switched on in the settings", () => {
    const names = ["onlinePayments", "courierBooking", "whatsappNotifications", "blog"];
    const features = resolveFeatures({}, "enterprise");
    assert.ok(names.every((name) => features[name] === false));
    assert.ok(getFeatureCatalog().every(({ built }) => built));
    const stored = Object.fromEntries(names.map((name) => [name, true]));
    assert.ok(names.every((name) => resolveFeatures(stored, "enterprise")[name]));
    assert.ok(names.every((name) => !resolveFeatures(stored, "pro")[name]));
});

test("stored toggles override defaults", () => {
    const features = resolveFeatures({ coupons: false, wishlist: false }, "standard");
    assert.equal(features.coupons, false);
    assert.equal(features.wishlist, false);
});

test("the plan limits which toggles take effect", () => {
    const stored = Object.fromEntries(FEATURE_NAMES.map((name) => [name, true]));
    assert.equal(resolveFeatures(stored, "standard").photoReviews, false);
    assert.equal(resolveFeatures(stored, "pro").photoReviews, true);
    assert.equal(resolveFeatures(stored, "pro").multiCurrency, false);
    assert.ok(Object.values(resolveFeatures(stored, "enterprise")).every(Boolean));
});

test("requireFeature rejects unknown feature names at setup", () => {
    assert.throws(() => requireFeature("wishlst"), /unknown feature/);
});
