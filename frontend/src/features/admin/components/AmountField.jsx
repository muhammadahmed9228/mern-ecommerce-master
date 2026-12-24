import { storeConfig } from "../../../config/storeConfig";

// An amount of 0 or more in the store's currency. `help` is replaced by the
// error while the value isn't valid.
export default function AmountField({ id, label, value, onChange, isValid, help }) {
  return (
    <>
      <label htmlFor={id} className="mt-4 block text-sm font-medium">{label}</label>
      <div className={`mt-1.5 flex max-w-60 border bg-white focus-within:border-brand-dark ${isValid ? "border-neutral-300" : "border-red-700"}`}>
        <span className="flex items-center border-r border-neutral-200 px-3 text-sm text-neutral-600">{storeConfig.market.currencySymbol}</span>
        <input
          id={id}
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={!isValid}
          aria-describedby={`${id}-help`}
          className="w-full min-w-0 px-3 py-2 tabular-nums outline-none"
        />
      </div>
      <p id={`${id}-help`} className={`mt-2 text-sm ${isValid ? "text-neutral-600" : "text-red-800"}`}>
        {isValid ? help : "Enter 0 or a higher number."}
      </p>
    </>
  );
}
