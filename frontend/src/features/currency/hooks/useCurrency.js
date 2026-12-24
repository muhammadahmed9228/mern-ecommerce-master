import { useCallback } from "react";
import { useSelector } from "react-redux";
import { BASE_CURRENCY, currencies, formatPrice, isValidRate } from "../../../utils/formatPrice";
import useFeature from "../../settings/hooks/useFeature";

// Storefront prices in the customer's currency. Admin pages and past orders
// use formatPrice from utils directly, which stays in the base currency.
export default function useCurrency() {
  const enabled = useFeature("multiCurrency");
  const selected = useSelector((state) => state.currency.selected);
  const rates = useSelector((state) => state.settings.currencyRates);

  const available = enabled
    ? Object.keys(currencies).filter((code) => code === BASE_CURRENCY || isValidRate(rates?.[code]))
    : [BASE_CURRENCY];
  const currency = available.includes(selected) ? selected : BASE_CURRENCY;

  return {
    currency,
    available,
    formatPrice: useCallback((amount) => formatPrice(amount, currency, rates), [currency, rates]),
  };
}
