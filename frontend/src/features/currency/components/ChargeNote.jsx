import { BASE_CURRENCY, formatPrice } from "../../../utils/formatPrice";
import useCurrency from "../hooks/useCurrency";

// Orders are always charged in the base currency, so say so when the total is
// shown in another one.
export default function ChargeNote({ amount }) {
  const { currency } = useCurrency();
  if (currency === BASE_CURRENCY) return null;
  return (
    <p className="text-sm leading-relaxed text-neutral-600">
      {currency} prices are approximate. You'll pay <span className="whitespace-nowrap font-medium tabular-nums text-brand-dark">{formatPrice(amount)}</span>.
    </p>
  );
}
