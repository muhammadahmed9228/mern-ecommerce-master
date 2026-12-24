import { useId } from "react";

const CONTROL =
  "w-full rounded-md border border-neutral-300 bg-white px-4 py-3 focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary";

// A labelled input, or a select if it has options
export default function CheckoutField({ label, optional = false, options, ...props }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-brand-dark">
        {label}
        {optional && <span className="font-normal text-neutral-500"> (optional)</span>}
      </label>
      {options ? (
        <select id={id} className={CONTROL} {...props}>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : (
        <input id={id} type="text" className={CONTROL} {...props} />
      )}
    </div>
  );
}
