import { useEffect, useState } from "react";
import { getAdminProductsApi } from "../api/adminApi";

const DEBOUNCE_MS = 300;

export default function ProductPicker({ onSelect, autoFocus = true }) {
  const [query, setQuery] = useState("");
  // `query` records what the results are for, so stale ones count as loading
  const [results, setResults] = useState({ query: null, products: [], failed: false });
  const term = query.trim();
  const isLoading = results.query !== term;

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await getAdminProductsApi({ limit: 8, ...(term && { search: term }) });
        if (active) setResults({ query: term, products: data.products, failed: false });
      } catch {
        if (active) setResults({ query: term, products: [], failed: true });
      }
    }, term ? DEBOUNCE_MS : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term]);

  return (
    <div>
      <input
        type="search"
        autoFocus={autoFocus}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} // Don't submit the form
        placeholder="Search products"
        aria-label="Search products"
        className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-brand-dark"
      />
      <div className="mt-2 max-h-64 overflow-y-auto" aria-live="polite">
        {isLoading && <p className="py-3 text-sm text-neutral-600">Searching...</p>}
        {!isLoading && results.products.length === 0 && (
          <p className="py-3 text-sm text-neutral-600">
            {results.failed ? "Products couldn't be loaded. Try another search." : "No products found."}
          </p>
        )}
        {!isLoading && results.products.map((product) => (
          <button
            key={product._id}
            type="button"
            onClick={() => onSelect(product)}
            className="flex w-full cursor-pointer items-center gap-3 px-1 py-2 text-left text-sm hover:bg-brand-secondary/25"
          >
            <img src={product.thumbnail?.url} alt="" loading="lazy" className="h-12 w-9 shrink-0 bg-brand-secondary/30 object-cover" />
            <span className="min-w-0 flex-1 truncate">{product.name}</span>
            {!product.published && <span className="shrink-0 text-xs text-neutral-600">Draft</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
