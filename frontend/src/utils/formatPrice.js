import { storeConfig } from "../config/storeConfig.js";

// Prices are stored and charged in this currency
export const BASE_CURRENCY = "PKR";

export const currencies = {
  PKR: { name: "Pakistani Rupee", prefix: `${storeConfig.market.currencySymbol} `, minDecimals: 0 },
  USD: { name: "US Dollar", prefix: "$", minDecimals: 2 },
  GBP: { name: "British Pound", prefix: "£", minDecimals: 2 },
  AED: { name: "UAE Dirham", prefix: "AED ", minDecimals: 2 },
};

export const isValidRate = (rate) => Number.isFinite(rate) && rate > 0;

// Formats a base-currency amount. `rates` holds how much one rupee is worth in
// each currency; without a usable rate the price stays in the base currency.
export const formatPrice = (amount, currency = BASE_CURRENCY, rates = {}) => {
  const canConvert = currency !== BASE_CURRENCY && currencies[currency] && isValidRate(rates?.[currency]);
  const { prefix, minDecimals } = currencies[canConvert ? currency : BASE_CURRENCY];
  const value = (Number(amount) || 0) * (canConvert ? rates[currency] : 1);
  const digits = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: minDecimals, maximumFractionDigits: 2 });
  return `${value < 0 && /[1-9]/.test(digits) ? "-" : ""}${prefix}${digits}`;
};
