import { DEFAULT_BANK_TRANSFER_DISCOUNT, DEFAULT_CURRENCY_RATES, DEFAULT_FREE_SHIPPING_THRESHOLD, getStoreDefaults } from "../../config/store.config.js";
import { getStorePlan, resolveFeatures } from "../../config/features.js";
import { ApiError } from "../../utils/ApiError.js";
import { StoreSettings } from "./storeSettings.model.js";

// Flags are checked on many requests, so settings are cached briefly. With
// several server instances a change can take up to this long to reach them all.
const CACHE_TTL_MS = 30 * 1000;
let cache = null;

const NO_FREE_GIFT = { enabled: false, minCartAmount: 0, giftProductId: null, maxQuantityPerOrder: 1 };

export const clearSettingsCache = () => {
    cache = null;
};

export const getStoreSettings = async () => {
    if (!cache || cache.expiresAt <= Date.now()) {
        const document = await StoreSettings.findOne({ key: "default" }).lean();
        cache = { document, expiresAt: Date.now() + CACHE_TTL_MS };
    }

    const defaults = getStoreDefaults();
    const { document } = cache;
    const plan = getStorePlan();

    return {
        storeName: document?.storeName || defaults.storeName,
        supportEmail: document?.supportEmail || defaults.supportEmail,
        freeShippingThreshold: document?.freeShippingThreshold ?? DEFAULT_FREE_SHIPPING_THRESHOLD,
        bankTransferDiscount: document?.bankTransferDiscount ?? DEFAULT_BANK_TRANSFER_DISCOUNT,
        freeGiftRule: { ...NO_FREE_GIFT, ...document?.freeGiftRule },
        currencyRates: { ...DEFAULT_CURRENCY_RATES, ...document?.currencyRates },
        plan,
        features: resolveFeatures(document?.features, plan)
    };
};

export const updateStoreSettings = async ({ features = {}, ...fields }) => {
    const document = await StoreSettings.findOne({ key: "default" }) || new StoreSettings();
    document.set(fields);
    for (const [name, enabled] of Object.entries(features)) {
        document.set(`features.${name}`, enabled);
    }
    await document.save();
    clearSettingsCache();
    return getStoreSettings();
};

export const isFeatureEnabled = async (name) => (await getStoreSettings()).features[name] === true;

export const assertFeatureEnabled = async (name) => {
    if (!(await isFeatureEnabled(name))) {
        throw new ApiError(403, `The "${name}" feature is not enabled for this store`);
    }
};
