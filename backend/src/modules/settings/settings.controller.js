import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { pickAllowedFields } from "../../utils/pickAllowedFields.js";
import { FEATURES, getFeatureCatalog, isFeatureInPlan, isKnownFeature } from "../../config/features.js";
import { getDefaultCurrencyRates, getMarket } from "../../config/store.config.js";
import { isObjectIdString, requireBoolean } from "../../utils/validate.js";
import { Product } from "../products/product.model.js";
import { isWhatsAppConfigured } from "../../services/whatsapp.service.js";
import { isCourierConfigured } from "../couriers/services/courier.service.js";
import { isOnlinePaymentAvailable } from "../payments/services/payment.service.js";
import { getActiveProvider } from "../payments/providers/index.js";
import { findGift, MAX_GIFTS_PER_ORDER } from "./freeGift.service.js";
import { getStoreSettings, updateStoreSettings } from "./settings.service.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateFeatures = (features) => {
    if (features === null || typeof features !== "object" || Array.isArray(features)) {
        throw new ApiError(400, "features must be an object of boolean toggles");
    }
    for (const [name, enabled] of Object.entries(features)) {
        if (!isKnownFeature(name)) throw new ApiError(400, `Unknown feature: ${name}`);
        if (typeof enabled !== "boolean") throw new ApiError(400, `Feature "${name}" must be true or false`);
        if (enabled && !isFeatureInPlan(name)) {
            throw new ApiError(400, `Feature "${name}" requires the ${FEATURES[name].plan} plan`);
        }
    }
};

const parseCurrencyRates = (rates) => {
    if (rates === null || typeof rates !== "object" || Array.isArray(rates)) {
        throw new ApiError(400, "currencyRates must be an object");
    }
    const { currency } = getMarket();
    const known = getDefaultCurrencyRates();
    for (const [code, rate] of Object.entries(rates)) {
        if (!Object.hasOwn(known, code)) throw new ApiError(400, `Unknown currency: ${code}`);
        if (!Number.isFinite(rate) || rate <= 0) throw new ApiError(400, `The ${code} rate must be a number above 0`);
    }
    // Prices are stored in this currency, so everything else is relative to it
    if (currency in rates && rates[currency] !== 1) throw new ApiError(400, `The ${currency} rate is always 1`);
    return rates;
};

const parseFreeGiftRule = async (rule) => {
    if (rule === null || typeof rule !== "object" || Array.isArray(rule)) {
        throw new ApiError(400, "freeGiftRule must be an object");
    }
    const { minCartAmount = 0, maxQuantityPerOrder = 1 } = rule;
    const enabled = requireBoolean(rule.enabled, "freeGiftRule.enabled");
    const giftProductId = rule.giftProductId || null;

    if (!Number.isFinite(minCartAmount) || minCartAmount < 0 || (enabled && minCartAmount === 0)) {
        throw new ApiError(400, "The free gift's minimum spend must be above 0");
    }
    if (!Number.isInteger(maxQuantityPerOrder) || maxQuantityPerOrder < 1 || maxQuantityPerOrder > MAX_GIFTS_PER_ORDER) {
        throw new ApiError(400, `Gifts per order must be a whole number from 1 to ${MAX_GIFTS_PER_ORDER}`);
    }
    if (giftProductId && !isObjectIdString(giftProductId)) throw new ApiError(400, "giftProductId must be a product id");
    if (enabled && !(giftProductId && await Product.exists({ _id: giftProductId, published: true, isDeleted: { $ne: true } }))) {
        throw new ApiError(400, "Choose a published product as the free gift");
    }
    return { enabled, minCartAmount, giftProductId, maxQuantityPerOrder };
};

// What the storefront needs to announce the gift. Null while there is none to
// give, so a gift that has run out is never advertised.
const getPublicGift = async (rule) => {
    const product = await findGift(rule);
    if (!product) return null;
    return { minCartAmount: rule.minCartAmount, maxQuantityPerOrder: rule.maxQuantityPerOrder, product };
};

const toPublicSettings = async ({ freeGiftRule, ...settings }) => ({
    ...settings,
    freeGift: await getPublicGift(freeGiftRule),
    onlinePaymentAvailable: await isOnlinePaymentAvailable() // The feature is on and the keys are set
});

// Add-ons that need keys on the server, and whether those are there
const getSetupStates = () => ({
    onlinePayments: Boolean(getActiveProvider(getMarket().currency)),
    courierBooking: isCourierConfigured(),
    whatsappNotifications: isWhatsAppConfigured()
});

const getAdminCatalog = () => {
    const setup = getSetupStates();
    return getFeatureCatalog().map((feature) => ({ ...feature, ...(setup[feature.name] === false && { needsSetup: true }) }));
};

const toAdminSettings = async (settings) => ({
    ...await toPublicSettings(settings),
    freeGiftRule: settings.freeGiftRule,
    giftProduct: settings.freeGiftRule.giftProductId
        ? await Product.findById(settings.freeGiftRule.giftProductId).select("name thumbnail published isDeleted variants").lean()
        : null
});

export const getSettings = asyncHandler(async (req, res) => {
    return res.status(200).json(
        new ApiResponse(200, await toPublicSettings(await getStoreSettings()), "Store settings fetched successfully")
    );
});

export const getAdminSettings = asyncHandler(async (req, res) => {
    const settings = await getStoreSettings();
    return res.status(200).json(
        new ApiResponse(200, { ...await toAdminSettings(settings), featureCatalog: getAdminCatalog() }, "Store settings fetched successfully")
    );
});

export const updateSettings = asyncHandler(async (req, res) => {
    const updates = pickAllowedFields(req.body, ["storeName", "supportEmail", "freeShippingThreshold", "bankTransferDiscount", "freeGiftRule", "currencyRates", "features"]);

    for (const field of ["storeName", "supportEmail"]) {
        if (field in updates && typeof updates[field] !== "string") {
            throw new ApiError(400, `${field} must be text`);
        }
    }
    if (updates.supportEmail?.trim() && !EMAIL_PATTERN.test(updates.supportEmail.trim())) {
        throw new ApiError(400, "supportEmail must be a valid email address");
    }
    for (const field of ["freeShippingThreshold", "bankTransferDiscount"]) {
        if (field in updates && !(Number.isFinite(updates[field]) && updates[field] >= 0)) {
            throw new ApiError(400, `${field} must be a number of 0 or more`);
        }
    }
    if ("features" in updates) validateFeatures(updates.features);
    if ("currencyRates" in updates) {
        // Merged, so sending one rate keeps the others
        updates.currencyRates = { ...(await getStoreSettings()).currencyRates, ...parseCurrencyRates(updates.currencyRates) };
        updates.baseCurrency = getMarket().currency;
    }
    if ("freeGiftRule" in updates) updates.freeGiftRule = await parseFreeGiftRule(updates.freeGiftRule);

    const settings = await toAdminSettings(await updateStoreSettings(updates));
    return res.status(200).json(new ApiResponse(200, settings, "Store settings updated successfully"));
});
