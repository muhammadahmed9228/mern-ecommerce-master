import { BASE_CURRENCY, isValidRate } from "../../utils/formatPrice.js";

export const parseRate = (value) => (value.trim() === "" ? NaN : Number(value));

// The base currency is always 1, so it isn't part of the form
export const toRateForm = (rates) =>
  Object.fromEntries(Object.entries(rates).filter(([code]) => code !== BASE_CURRENCY).map(([code, rate]) => [code, String(rate)]));

export const areRatesValid = (form) => Object.values(form).every((value) => isValidRate(parseRate(value)));

export const getChangedRates = (form, saved) =>
  Object.fromEntries(Object.entries(form).map(([code, value]) => [code, parseRate(value)]).filter(([code, rate]) => rate !== saved[code]));
