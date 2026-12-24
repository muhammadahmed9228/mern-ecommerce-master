import { useEffect, useRef } from "react";
import useCurrency from "../../currency/hooks/useCurrency";
import { getProgress } from "../bundle";

// Fixed to the bottom of the screen
export default function BundleBar({ bundle, picks, maxItems, onRemove, onAddToCart }) {
  const { formatPrice } = useCurrency();
  const barRef = useRef(null);
  const { total, missing, discount, price } = getProgress(bundle, picks, maxItems);
  const emptySlots = Array.from({ length: missing });

  // Leaves room below the page, and moves the WhatsApp button above the bar
  useEffect(() => {
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      const height = `${barRef.current?.offsetHeight || 0}px`;
      root.style.setProperty("--bottom-bar", height);
      document.body.style.paddingBottom = height;
    });
    observer.observe(barRef.current);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--bottom-bar");
      document.body.style.paddingBottom = "";
    };
  }, []);

  return (
    <section ref={barRef} aria-label="Your bundle" className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-secondary bg-brand-background shadow-[0_-8px_30px_rgb(0_0_0/0.08)]">
      <div role="progressbar" aria-label="Bundle progress" aria-valuemin={0} aria-valuemax={bundle.minItems} aria-valuenow={Math.min(picks.length, bundle.minItems)} className="h-1 bg-brand-secondary/60">
        <div className="h-full origin-left bg-brand-primary transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${Math.min(1, picks.length / bundle.minItems)})` }} />
      </div>
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:gap-8 md:px-6">
        <ul className="no-scrollbar flex min-w-0 gap-2 overflow-x-auto md:flex-1">
          {picks.map(({ key, product, option }) => (
            <li key={key} className="shrink-0">
              <button type="button" onClick={() => onRemove(key)} aria-label={`Remove ${product.name} from bundle`} title={`Remove ${product.name}`} className="group relative block h-16 w-12 cursor-pointer">
                <img src={option.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                <span className="absolute right-0 top-0 flex h-5 w-5 items-center justify-center bg-brand-dark text-white transition-colors group-hover:bg-red-800">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="h-3 w-3" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
                </span>
              </button>
            </li>
          ))}
          {emptySlots.map((_, index) => (
            <li key={index} aria-hidden="true" className="flex h-16 w-12 shrink-0 items-center justify-center border border-dashed border-brand-primary/60 text-sm tabular-nums text-neutral-500">
              {picks.length + index + 1}
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-4 md:gap-6">
          <div aria-live="polite">
            <p className="text-sm text-neutral-700">
              {missing > 0
                ? `Add ${missing} more ${missing === 1 ? "item" : "items"}`
                : discount > 0 ? `You save ${formatPrice(discount)}` : "Bundle complete"}
            </p>
            <p className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap tabular-nums">
              <span className="text-lg font-semibold text-brand-dark">{formatPrice(price)}</span>
              {discount > 0 && <s className="text-sm text-neutral-500">{formatPrice(total)}</s>}
            </p>
          </div>
          <button type="button" onClick={onAddToCart} disabled={missing > 0} className="shrink-0 cursor-pointer bg-brand-dark px-5 py-3.5 text-sm font-medium text-white transition-colors enabled:hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-40">
            Add Bundle to Cart
          </button>
        </div>
      </div>
    </section>
  );
}
