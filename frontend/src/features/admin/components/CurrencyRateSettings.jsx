import { BASE_CURRENCY, currencies, formatPrice, isValidRate } from "../../../utils/formatPrice";
import { parseRate } from "../currencyRates";

export default function CurrencyRateSettings({ rates, onChange }) {
  return (
    <section className="rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
      <h2 className="text-xl font-bold text-brand-dark">Currency rates</h2>
      <p className="mt-1 text-sm text-neutral-600">What 1 {BASE_CURRENCY} is worth in each currency. Rates don't update by themselves, and orders are always charged in {BASE_CURRENCY}.</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-3">
        {Object.entries(rates).map(([code, value]) => {
          const rate = parseRate(value);
          const isValid = isValidRate(rate);
          const id = `rate-${code}`;
          return (
            <div key={code}>
              <label htmlFor={id} className="block text-sm font-medium">{currencies[code]?.name || code}</label>
              <div className={`mt-1.5 flex border bg-white focus-within:border-brand-dark ${isValid ? "border-neutral-300" : "border-red-700"}`}>
                <span className="flex items-center border-r border-neutral-200 px-3 text-sm text-neutral-600">{code}</span>
                <input
                  id={id}
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={value}
                  onChange={(event) => onChange({ ...rates, [code]: event.target.value })}
                  aria-invalid={!isValid}
                  aria-describedby={`${id}-help`}
                  className="w-full min-w-0 px-3 py-2 tabular-nums outline-none"
                />
              </div>
              <p id={`${id}-help`} className={`mt-2 text-sm tabular-nums ${isValid ? "text-neutral-600" : "text-red-800"}`}>
                {isValid ? `1 ${code} = ${formatPrice(1 / rate)}` : "Enter a number above 0."}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
