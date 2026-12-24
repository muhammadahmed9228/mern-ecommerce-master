import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import useCurrency from "../../currency/hooks/useCurrency";
import { calculateItemPrice } from "../../cart/cartPricing";
import { addToCart } from "../../cart/cartSlice";
import { getInitialSelection, getOnlySize, isInStock, toCartItem } from "../lookbook";

// A sheet at the bottom of the screen on phones; from md up it sits beside its
// pin, on whichever side has more room.
export default function HotspotPopover({ hotspot, onClose }) {
  const { product, xPercent, yPercent } = hotspot;
  const { formatPrice } = useCurrency();
  const dispatch = useDispatch();
  const panelRef = useRef(null);
  const [selection, setSelection] = useState(() => getInitialSelection(product));
  const { variant, size } = selection;

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  const hasStock = isInStock(variant);
  const image = variant?.images?.[0]?.url || product.thumbnail?.url;

  const handleAdd = () => {
    onClose();
    dispatch(addToCart(toCartItem(product, variant, size))); // Opens the cart drawer
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={product.name}
      tabIndex={-1}
      style={{ "--x": `${xPercent}%`, "--y": `${yPercent}%` }}
      className={`fixed inset-x-0 bottom-0 z-[10000] border-t border-brand-secondary bg-brand-background p-5 text-left shadow-[0_-12px_40px_rgb(0_0_0/0.18)] outline-none md:absolute md:inset-auto md:left-[var(--x)] md:top-[var(--y)] md:z-20 md:w-80 md:-translate-y-[var(--y)] md:border md:shadow-xl ${
        xPercent > 50 ? "md:-translate-x-[calc(100%+1.75rem)]" : "md:translate-x-7"
      }`}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-1.5 top-1.5 flex h-10 w-10 cursor-pointer items-center justify-center text-neutral-500 transition-colors hover:text-brand-dark"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>

      <div className="flex gap-4 pr-7">
        {image && <img src={image} alt="" loading="lazy" className="h-28 w-21 shrink-0 bg-brand-secondary/30 object-cover" />}
        <div className="min-w-0">
          <h3 className="text-xl font-medium leading-tight text-brand-dark">{product.name}</h3>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
            <span className="font-medium text-brand-dark">{formatPrice(calculateItemPrice(product))}</span>
            {product.discount > 0 && <s className="text-xs text-neutral-500">{formatPrice(product.basePrice)}</s>}
          </p>
          {variant && <p className="mt-1.5 text-xs text-neutral-600">{variant.colorName}</p>}
        </div>
      </div>

      {product.variants?.length > 1 && (
        <div role="group" aria-label="Color" className="mt-4 flex flex-wrap gap-2.5">
          {product.variants.map((option) => (
            <button
              key={option._id}
              type="button"
              onClick={() => setSelection({ variant: option, size: getOnlySize(option) })}
              aria-label={option.colorName}
              aria-pressed={option._id === variant?._id}
              title={option.colorName}
              style={{ backgroundColor: option.colorCode }}
              className={`h-7 w-7 cursor-pointer rounded-full border border-black/15 outline-offset-2 ${option._id === variant?._id ? "outline-2 outline-brand-dark" : "focus-visible:outline-2 focus-visible:outline-brand-primary"}`}
            />
          ))}
        </div>
      )}

      {variant?.sizes?.length > 0 && (
        <div role="group" aria-label="Size" className="mt-4 flex flex-wrap gap-2">
          {variant.sizes.map((option) => (
            <button
              key={option._id}
              type="button"
              disabled={option.stock < 1}
              onClick={() => setSelection({ variant, size: option })}
              aria-pressed={option._id === size?._id}
              className={`min-h-9 min-w-10 cursor-pointer border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:border-brand-secondary/60 disabled:text-neutral-400 disabled:line-through ${
                option._id === size?._id
                  ? "border-brand-dark bg-brand-dark text-white"
                  : "border-brand-secondary text-brand-dark enabled:hover:border-brand-dark"
              }`}
            >
              {option.size}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={handleAdd}
        disabled={!size}
        className="mt-5 w-full cursor-pointer bg-brand-dark py-3 text-sm font-medium text-white transition-colors enabled:hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        {size ? "Add to Cart" : hasStock ? "Select a size" : "Out of stock"}
      </button>
      <Link
        to={`/products/${product._id}`}
        className="mt-3 block py-1 text-center text-sm text-brand-dark underline underline-offset-4 hover:text-brand-primary"
      >
        View Product
      </Link>
    </div>
  );
}
