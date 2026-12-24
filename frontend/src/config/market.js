// The country a store sells in and the currency its prices are in, from the
// VITE_STORE_* variables. The backend reads the same from STORE_COUNTRY and
// STORE_CURRENCY (backend/src/config/store.config.js), so set both.
const SYMBOLS = { PKR: "Rs.", USD: "$", EUR: "€", GBP: "£", AED: "AED", SAR: "SAR", INR: "₹", CAD: "CA$", AUD: "A$" };
const NO_DECIMALS = ["PKR", "INR", "JPY", "KRW"]; // Shown as 1,250 instead of 1,250.00

const DEFAULT_COUNTRY = "Pakistan";
const PAKISTAN = { cities: "Karachi,Lahore,Islamabad,Rawalpindi", couriers: "Leopard,TCS,Trax" };

const read = (value, fallback = "") => value?.trim() || fallback;
const toList = (value) => value.split(",").map((item) => item.trim()).filter(Boolean);

// "Rs. 100" and "AED 100", but "$100"
export const toPrefix = (symbol) => (/[\p{L}.]$/u.test(symbol) ? `${symbol} ` : symbol);

export const getCurrencyFormat = (code, symbol = SYMBOLS[code] || code) => ({
  name: new Intl.DisplayNames("en", { type: "currency" }).of(code),
  prefix: toPrefix(symbol),
  minDecimals: NO_DECIMALS.includes(code) ? 0 : 2,
});

// "Pakistani rupees", "euros"
const getPluralName = (code) =>
  new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "name" })
    .formatToParts(2).find(({ type }) => type === "currency").value;

export const createMarket = (env) => {
  const country = read(env.VITE_STORE_COUNTRY, DEFAULT_COUNTRY);
  const currency = read(env.VITE_STORE_CURRENCY, "PKR").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("VITE_STORE_CURRENCY must be a three-letter code, such as USD");
  const defaults = country === DEFAULT_COUNTRY ? PAKISTAN : { cities: "", couriers: "" };
  return {
    country,
    currency,
    currencySymbol: read(env.VITE_STORE_CURRENCY_SYMBOL, SYMBOLS[currency] || currency),
    currencyName: `${getPluralName(currency)} (${currency})`,
    // Named in the shipping and privacy policies; left out when empty
    majorCities: toList(read(env.VITE_STORE_CITIES, defaults.cities)),
    couriers: toList(read(env.VITE_STORE_COURIERS, defaults.couriers)),
  };
};
