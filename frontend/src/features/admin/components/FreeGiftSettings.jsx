import { useState } from "react";
import { storeConfig } from "../../../config/storeConfig";
import { getGiftErrors, MAX_GIFTS } from "../freeGiftForm";
import ProductPicker from "./ProductPicker";

const hasStock = (product) => product.variants?.some((variant) => variant.sizes.some((size) => size.stock > 0));

export default function FreeGiftSettings({ gift, onChange }) {
  const [isPicking, setIsPicking] = useState(false);
  const errors = getGiftErrors(gift);
  const set = (changes) => onChange({ ...gift, ...changes });

  return (
    <section className="rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
      <h2 className="text-xl font-bold text-brand-dark">Free gift</h2>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={gift.enabled} onChange={(event) => set({ enabled: event.target.checked })} className="h-4 w-4 accent-brand-dark" />
        Add a free gift to larger orders
      </label>

      {gift.enabled && (
        <div className="mt-5 space-y-5">
          <div>
            <p className="text-sm font-medium">Gift</p>
            {gift.product && (
              <div className="mt-2 flex items-center gap-3 text-sm">
                <img src={gift.product.thumbnail?.url} alt="" loading="lazy" className="h-14 w-11 shrink-0 bg-brand-secondary/30 object-cover" />
                <span className="min-w-0 flex-1 truncate">{gift.product.name}</span>
                {!isPicking && <button type="button" onClick={() => setIsPicking(true)} className="cursor-pointer underline underline-offset-4 hover:text-brand-primary">Change</button>}
              </div>
            )}
            {(isPicking || !gift.product) && (
              <div className="mt-2 max-w-md">
                <ProductPicker
                  autoFocus={isPicking}
                  onSelect={(product) => {
                    set({ product });
                    setIsPicking(false);
                  }}
                />
              </div>
            )}
            {errors.product && <p className="mt-2 text-sm text-red-800">{errors.product}</p>}
            {gift.product && !errors.product && !hasStock(gift.product) && <p className="mt-2 text-sm text-red-800">This product is sold out. The offer stays hidden until it's back in stock.</p>}
          </div>
          <div className="grid max-w-md gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="gift-amount" className="text-sm font-medium">Minimum spend</label>
              <div className="mt-1.5 flex border border-neutral-300 focus-within:border-brand-dark">
                <span className="flex items-center border-r border-neutral-200 px-3 text-sm text-neutral-600">{storeConfig.market.currencySymbol}</span>
                <input id="gift-amount" type="number" min="0" step="any" inputMode="decimal" value={gift.minCartAmount} onChange={(event) => set({ minCartAmount: event.target.value })} aria-invalid={Boolean(errors.amount)} className="w-full min-w-0 px-3 py-2 tabular-nums outline-none" />
              </div>
              {errors.amount && <p className="mt-1.5 text-sm text-red-800">{errors.amount}</p>}
            </div>
            <div>
              <label htmlFor="gift-quantity" className="text-sm font-medium">Most gifts per order</label>
              <input id="gift-quantity" type="number" min="1" max={MAX_GIFTS} step="1" value={gift.maxQuantityPerOrder} onChange={(event) => set({ maxQuantityPerOrder: event.target.value })} aria-invalid={Boolean(errors.quantity)} className="mt-1.5 w-full border border-neutral-300 px-3 py-2 tabular-nums outline-none focus:border-brand-dark" />
              {errors.quantity && <p className="mt-1.5 text-sm text-red-800">{errors.quantity}</p>}
            </div>
          </div>
          <p className="text-sm text-neutral-600">
            Customers get one gift each time their cart reaches the minimum spend again, up to this limit. Gifts come out of your stock.
          </p>
        </div>
      )}
    </section>
  );
}
