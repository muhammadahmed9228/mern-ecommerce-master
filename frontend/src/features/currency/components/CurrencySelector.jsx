import { useId } from "react";
import { useDispatch } from "react-redux";
import { currencies } from "../../../utils/formatPrice";
import { selectCurrency } from "../currencySlice";
import useCurrency from "../hooks/useCurrency";

// Hidden unless the store offers more than one currency
export default function CurrencySelector({ showLabel = false, className = "" }) {
  const id = useId();
  const dispatch = useDispatch();
  const { currency, available } = useCurrency();
  if (available.length < 2) return null;

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <label htmlFor={id} className={showLabel ? "text-sm" : "sr-only"}>Currency</label>
      <span className="relative inline-flex items-center">
        <select
          id={id}
          value={currency}
          onChange={(event) => dispatch(selectCurrency(event.target.value))}
          className="cursor-pointer appearance-none border-b border-current/30 bg-transparent py-1 pl-0.5 pr-5 text-sm font-medium outline-none transition-colors hover:border-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-primary"
        >
          {available.map((code) => (
            <option key={code} value={code} title={currencies[code].name} className="bg-white text-brand-text">{code}</option>
          ))}
        </select>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-0 h-3.5 w-3.5" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </span>
    </div>
  );
}
