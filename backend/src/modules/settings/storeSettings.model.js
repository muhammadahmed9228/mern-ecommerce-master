import mongoose, { Schema } from "mongoose";
import { FEATURE_NAMES } from "../../config/features.js";
import { getDefaultBankTransferDiscount, getDefaultFreeShippingThreshold } from "../../config/store.config.js";

// Unset toggles stay undefined so they follow the defaults in config/features.js.
const featuresSchema = new Schema(
    Object.fromEntries(FEATURE_NAMES.map((name) => [name, { type: Boolean }])),
    { _id: false }
);

const storeSettingsSchema = new Schema(
    {
        // The unique key guarantees there is only ever one settings document.
        key: { type: String, default: "default", unique: true, immutable: true },
        storeName: { type: String, trim: true, maxlength: 80 },
        supportEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
        // Cart subtotal from which delivery is free; 0 turns it off
        freeShippingThreshold: { type: Number, min: 0, default: getDefaultFreeShippingThreshold },
        // Amount taken off orders paid by bank transfer; 0 turns it off
        bankTransferDiscount: { type: Number, min: 0, default: getDefaultBankTransferDiscount },
        // One free gift each time the cart reaches minCartAmount
        freeGiftRule: {
            enabled: { type: Boolean, default: false },
            minCartAmount: { type: Number, min: 0, default: 0 },
            giftProductId: { type: Schema.Types.ObjectId, ref: "Product", default: null },
            maxQuantityPerOrder: { type: Number, min: 1, default: 1 }
        },
        // What one unit of baseCurrency is worth in each currency. Unset until
        // an admin changes a rate; until then config/store.config.js has the rates.
        currencyRates: { type: Schema.Types.Mixed },
        baseCurrency: { type: String },
        features: { type: featuresSchema, default: () => ({}) }
    },
    { timestamps: true }
);

export const StoreSettings = mongoose.model("StoreSettings", storeSettingsSchema);
