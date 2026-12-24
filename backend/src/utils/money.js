import { getMarket } from "../config/store.config.js";

export const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

// What a customer pays for one item. The storefront calculates the same amount
// (frontend/src/features/cart/cartPricing.js), and the two have to stay equal.
export const getUnitPrice = ({ basePrice, priceVariation, discount }) =>
    roundMoney((Number(basePrice) + (priceVariation || 0)) * (1 - (discount || 0) / 100));

// An amount in the store's currency, as shown on the storefront: "Rs. 1,250" or "$12.50"
export const formatMoney = (amount) => {
    const { currencyPrefix, minDecimals } = getMarket();
    const value = Number(amount) || 0;
    const digits = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: minDecimals, maximumFractionDigits: 2 });
    return `${value < 0 ? "-" : ""}${currencyPrefix}${digits}`;
};
