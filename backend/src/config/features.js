// Single source of truth for feature flags.
//   plan    - lowest plan that may use the feature
//   default - state when StoreSettings has no explicit value
// Add a new feature with `default: false` until it has actually been built.

export const PLANS = ["standard", "pro", "enterprise"];

export const FEATURES = {
    coupons: { plan: "standard", default: true },
    announcements: { plan: "standard", default: true },
    wishlist: { plan: "standard", default: true },
    recentlyViewed: { plan: "standard", default: true },
    shoppableLookbook: { plan: "pro", default: true },
    photoReviews: { plan: "pro", default: true },
    stockAlerts: { plan: "pro", default: true },
    abandonedCart: { plan: "pro", default: true },
    bundleBuilder: { plan: "enterprise", default: true },
    multiCurrency: { plan: "enterprise", default: true },
    courierExport: { plan: "enterprise", default: true },
    advancedAnalytics: { plan: "enterprise", default: true }
};

export const FEATURE_NAMES = Object.keys(FEATURES);

export const isKnownFeature = (name) => Object.hasOwn(FEATURES, name);

// The plan is set by whoever deploys the store, not by the store's admins.
export const getStorePlan = () => {
    const plan = process.env.STORE_PLAN?.trim().toLowerCase();
    return PLANS.includes(plan) ? plan : "standard";
};

export const isFeatureInPlan = (name, plan = getStorePlan()) =>
    isKnownFeature(name) && PLANS.indexOf(FEATURES[name].plan) <= PLANS.indexOf(plan);

// For the admin settings page. Unbuilt features are the ones still off by default.
export const getFeatureCatalog = () => FEATURE_NAMES.map((name) => ({
    name,
    plan: FEATURES[name].plan,
    inPlan: isFeatureInPlan(name),
    built: FEATURES[name].default
}));

// Effective flags: the stored toggle (or its default), limited by the plan.
export const resolveFeatures = (stored = {}, plan = getStorePlan()) =>
    Object.fromEntries(FEATURE_NAMES.map((name) => [
        name,
        isFeatureInPlan(name, plan) && (stored?.[name] ?? FEATURES[name].default)
    ]));
