import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { storeConfig } from "../config/storeConfig";
import { getAdminCollectionsApi, getAdminProductsApi } from "../features/admin/api/adminApi";
import { getPublicCollectionsApi, searchProductsApi } from "../features/products/api/productsApi";
import useCurrency from "../features/currency/hooks/useCurrency";
import { trackSearch } from "../utils/analytics";
import { formatPrice as formatBasePrice } from "../utils/formatPrice";

const DEBOUNCE_MS = 300;
const MAX_TRENDING = 5;

const findProducts = async (isAdmin, query) => {
  if (!isAdmin) return (await searchProductsApi(query)).data.products;

  // Admins also need drafts, which the public search leaves out
  const { data } = await getAdminProductsApi({ search: query, limit: 6 });
  return (data.products || data || []).map((product) => ({
    _id: product._id,
    title: product.name,
    price: product.basePrice * (1 - (product.discount || 0) / 100),
    compareAtPrice: product.discount > 0 ? product.basePrice : null,
    discount: product.discount || 0,
    thumbnail: product.thumbnail?.url,
    collection: product.collectionRef,
  }));
};

function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Searching" className="animate-pulse space-y-4 p-4">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <div className="h-16 w-12 bg-brand-secondary/40" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-3/5 bg-brand-secondary/40" />
            <div className="h-3 w-1/4 bg-brand-secondary/40" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProductResult({ product, to, formatPrice, onClick }) {
  return (
    <Link to={to} onClick={onClick} className="flex items-center gap-4 px-4 py-2.5 transition-colors hover:bg-brand-secondary/25 focus-visible:bg-brand-secondary/25 focus-visible:outline-none">
      {product.thumbnail ? (
        <img src={product.thumbnail} alt="" loading="lazy" className="h-16 w-12 shrink-0 bg-brand-secondary/30 object-cover" />
      ) : (
        <div className="h-16 w-12 shrink-0 bg-brand-secondary/30" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-brand-dark">{product.title}</p>
        {product.collection?.name && <p className="truncate text-xs text-neutral-500">{product.collection.name}</p>}
        <p className="mt-0.5 flex items-baseline gap-2 text-sm tabular-nums">
          <span className="text-brand-dark">{formatPrice(product.price)}</span>
          {product.compareAtPrice && <s className="text-xs text-neutral-500">{formatPrice(product.compareAtPrice)}</s>}
        </p>
      </div>
      {product.compareAtPrice && (
        <span className="shrink-0 bg-brand-dark px-2 py-1 text-[11px] font-semibold tabular-nums text-white">
          -{product.discount}%
        </span>
      )}
    </Link>
  );
}

export default function SearchBar({ isAdmin = false, onClose }) {
  const { formatPrice } = useCurrency();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  // `query` records what the results are for, so stale ones count as loading
  const [results, setResults] = useState({ query: "", products: [], failed: false });
  const [collections, setCollections] = useState([]);
  const navigate = useNavigate();
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const collectionsRequested = useRef(false);

  const term = query.trim();
  const isLoading = term !== "" && results.query !== term;

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useEffect(() => {
    if (!term) return undefined;

    let active = true; // Ignores responses that arrive after the text changed
    const timer = setTimeout(async () => {
      try {
        const products = await findProducts(isAdmin, term);
        if (active) setResults({ query: term, products, failed: false });
      } catch {
        if (active) setResults({ query: term, products: [], failed: true });
      }
    }, DEBOUNCE_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, isAdmin]);

  const handleFocus = () => {
    setIsOpen(true);
    if (collectionsRequested.current) return;
    collectionsRequested.current = true;
    (isAdmin ? getAdminCollectionsApi({ limit: 100 }) : getPublicCollectionsApi())
      .then(({ data }) => setCollections(data.collections || data || []))
      .catch(() => {
        collectionsRequested.current = false;
      });
  };

  // Runs when a search is submitted or one of its results is opened
  const finish = () => {
    if (term && !isAdmin) trackSearch(term);
    setIsOpen(false);
    setQuery("");
    onClose?.();
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Escape") return;
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleBlur = (event) => {
    // Tabbing out closes it; clicks are handled by the pointerdown listener
    if (event.relatedTarget && !wrapperRef.current.contains(event.relatedTarget)) setIsOpen(false);
  };

  const resultsPath = (text) =>
    `${isAdmin ? "/admin/products" : "/products"}?search=${encodeURIComponent(text)}`;
  const collectionPath = (collection) =>
    isAdmin ? "/admin/collections" : `/collections/${collection.slug}`;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!term) return;
    navigate(resultsPath(term));
    finish();
  };

  const matchedCollections = term
    ? collections.filter(({ name }) => name.toLowerCase().includes(term.toLowerCase())).slice(0, 3)
    : [];

  // Terms from storeConfig, or the store's leading collections if none are set
  const trending = isAdmin
    ? []
    : storeConfig.trendingSearches.length
      ? storeConfig.trendingSearches.map((label) => ({ label, to: resultsPath(label) }))
      : collections.map((collection) => ({ label: collection.name, to: collectionPath(collection) }));

  const showResults = isOpen && term !== "";
  const showTrending = isOpen && term === "" && trending.length > 0;
  const isEmpty = !isLoading && results.products.length === 0 && matchedCollections.length === 0;

  return (
    <div ref={wrapperRef} onKeyDown={handleKeyDown} onBlur={handleBlur} className="relative z-[120] w-full max-w-md flex-1">
      <form onSubmit={handleSubmit} role="search" className="flex w-full items-center">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setIsOpen(true);
            }}
            onFocus={handleFocus}
            placeholder={isAdmin ? "Admin search (Products, Collections)..." : "Search products, collections..."}
            aria-label={isAdmin ? "Search products and collections" : "Search the store"}
            className={`w-full rounded-l-md border border-brand-secondary bg-white/90 pl-4 ${query ? "pr-10" : "pr-4"} py-2 text-sm text-brand-text placeholder:text-neutral-500 focus:border-brand-primary focus:outline-none`}
            autoComplete="off"
          />
          {query !== "" && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search text"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center text-neutral-500 transition-colors hover:text-brand-dark"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        <button type="submit" className="shrink-0 cursor-pointer rounded-r-md bg-brand-primary px-4 py-2 text-sm text-white transition-colors hover:bg-brand-dark">
          Search
        </button>

        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close search bar" className="ml-2 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-brand-secondary bg-white text-brand-dark transition-colors hover:bg-brand-secondary/30 md:hidden">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </form>

      {(showResults || showTrending) && (
        <div className="absolute inset-x-0 top-full z-[130] mt-2 max-h-[70vh] overflow-y-auto border border-brand-secondary bg-white shadow-lg">
          {showTrending && (
            <div className="p-4">
              <p className="mb-3 text-sm text-neutral-600">Trending searches</p>
              <ul className="flex flex-wrap gap-2">
                {trending.slice(0, MAX_TRENDING).map(({ label, to }) => (
                  <li key={label}>
                    <Link to={to} onClick={finish} className="block border border-brand-secondary px-3 py-1.5 text-sm text-brand-dark transition-colors hover:border-brand-dark">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showResults && (
            <>
              {matchedCollections.length > 0 && (
                <ul className="border-b border-brand-secondary/60 py-2">
                  {matchedCollections.map((collection) => (
                    <li key={collection._id}>
                      <Link to={collectionPath(collection)} onClick={finish} className="flex items-baseline justify-between gap-4 px-4 py-2 text-sm text-brand-dark transition-colors hover:bg-brand-secondary/25">
                        <span className="truncate font-medium">{collection.name}</span>
                        <span className="shrink-0 text-xs text-neutral-500">Collection</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {isLoading && results.products.length === 0 ? (
                <ResultsSkeleton />
              ) : (
                results.products.length > 0 && (
                  <ul className={`py-2 transition-opacity ${isLoading ? "opacity-50" : ""}`}>
                    {results.products.map((product) => (
                      <li key={product._id}>
                        <ProductResult
                          product={product}
                          formatPrice={isAdmin ? formatBasePrice : formatPrice}
                          to={isAdmin ? `/admin/products/${product._id}/edit` : `/products/${product._id}`}
                          onClick={finish}
                        />
                      </li>
                    ))}
                  </ul>
                )
              )}

              {isEmpty && (
                <p className="px-4 py-6 text-sm text-neutral-600">
                  {results.failed
                    ? "Search isn't available right now. Please try again."
                    : `Nothing matches "${term}". Check the spelling or try a broader word.`}
                </p>
              )}

              {!isLoading && results.products.length > 0 && (
                <Link to={resultsPath(term)} onClick={finish} className="block border-t border-brand-secondary/60 px-4 py-3 text-sm font-medium text-brand-dark transition-colors hover:bg-brand-secondary/25">
                  View all results for "{term}"
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
