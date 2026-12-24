import { getCurrencyFormat } from "../config/market.js";
import { storeConfig } from "../config/storeConfig.js";

const { market } = storeConfig;

// Prices are stored and charged in this currency
export const BASE_CURRENCY = market.currency;

// What customers can view prices in, if the store has rates for them
const DISPLAY_CURRENCIES = ["PKR", "USD", "GBP", "AED"];

export const currencies = {
  [BASE_CURRENCY]: getCurrencyFormat(BASE_CURRENCY, market.currencySymbol),
  ...Object.fromEntries(DISPLAY_CURRENCIES.filter((code) => code !== BASE_CURRENCY).map((code) => [code, getCurrencyFormat(code)])),
};

export const isValidRate = (rate) => Number.isFinite(rate) && rate > 0;

// Formats a base-currency amount. `rates` holds what one unit of it is worth in
// each currency; without a usable rate the price stays in the base currency.
export const formatPrice = (amount, currency = BASE_CURRENCY, rates = {}) => {
  const canConvert = currency !== BASE_CURRENCY && currencies[currency] && isValidRate(rates?.[currency]);
  const { prefix, minDecimals } = currencies[canConvert ? currency : BASE_CURRENCY];
  const value = (Number(amount) || 0) * (canConvert ? rates[currency] : 1);
  const digits = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: minDecimals, maximumFractionDigits: 2 });
  return `${value < 0 && /[1-9]/.test(digits) ? "-" : ""}${prefix}${digits}`;
};
