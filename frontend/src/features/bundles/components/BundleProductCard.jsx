import { useState } from "react";
import { calculateItemPrice } from "../../cart/cartPricing";
import useCurrency from "../../currency/hooks/useCurrency";
import { getOptions } from "../bundle";

export default function BundleProductCard({ product, countBySku, isFull, onAdd }) {
  const { formatPrice } = useCurrency();
  const options = getOptions(product);
  const [sku, setSku] = useState(options[0].sku);
  const option = options.find((item) => item.sku === sku) || options[0];
  const picked = countBySku[option.sku] || 0;
  const isStockUsed = picked >= option.stock;
  const total = options.reduce((sum, item) => sum + (countBySku[item.sku] || 0), 0);

  return (
    <li className="flex flex-col">
      <div className="relative aspect-[3/4] overflow-hidden bg-brand-secondary/30">
        <img src={option.image} alt="" loading="lazy" className="h-full w-full object-cover" />
        {total > 0 && (
          <span className="absolute left-3 top-3 bg-brand-dark px-2.5 py-1 text-xs font-medium tabular-nums text-white">{total} in bundle</span>
        )}
      </div>
      <h3 className="mt-3 font-sans text-sm font-medium text-brand-dark">{product.name}</h3>
      <p className="mt-1 flex items-baseline gap-2 text-sm tabular-nums text-neutral-700">
        {formatPrice(calculateItemPrice(product))}
        {product.discount > 0 && <s className="text-xs text-neutral-500">{formatPrice(product.basePrice)}</s>}
      </p>
      <div className="mt-auto pt-3">
        {options.length > 1 ? (
          <select
            value={option.sku}
            onChange={(event) => setSku(event.target.value)}
            aria-label={`Color and size for ${product.name}`}
            className="mb-2 w-full border border-brand-secondary bg-white px-2 py-2 text-sm text-brand-dark outline-none focus:border-brand-dark"
          >
            {options.map((item) => <option key={item.sku} value={item.sku}>{item.color}, {item.size}</option>)}
          </select>
        ) : (
          <p className="mb-2 truncate py-2 text-sm text-neutral-600">{option.color}, {option.size}</p>
        )}
        <button
          type="button"
          onClick={() => onAdd({ product, option })}
          disabled={isFull || isStockUsed}
          aria-label={`Add ${product.name} to bundle`}
          className="w-full cursor-pointer border border-brand-dark py-2.5 text-sm font-medium text-brand-dark transition-colors enabled:hover:bg-brand-dark enabled:hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isFull ? "Bundle full" : isStockUsed ? "No more in stock" : "Add to bundle"}
        </button>
      </div>
    </li>
  );
}
