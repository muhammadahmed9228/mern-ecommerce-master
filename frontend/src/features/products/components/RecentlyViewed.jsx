import { useRef, useState } from "react";
import useFeature from "../../settings/hooks/useFeature";
import { getRecentlyViewed } from "../recentlyViewed";
import ProductCard from "./ProductCard";

const ARROWS = [
  { direction: -1, label: "Scroll back", path: "m15 18-6-6 6-6" },
  { direction: 1, label: "Scroll forward", path: "m9 18 6-6-6-6" },
];

// Reads the list once on mount. Give it a `key` that changes with the page to
// refresh it on navigation.
export default function RecentlyViewed({ excludeId, className = "" }) {
  const enabled = useFeature("recentlyViewed");
  const [items] = useState(getRecentlyViewed);
  const trackRef = useRef(null);

  const products = items.filter((product) => product._id !== excludeId);
  if (!enabled || products.length === 0) return null;

  const scroll = (direction) =>
    trackRef.current?.scrollBy({ left: direction * trackRef.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section aria-label="Recently viewed products" className={className}>
      <div className="mb-6 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-medium text-brand-dark md:text-3xl">Recently Viewed</h2>
        {products.length > 4 && (
          <div className="hidden gap-2 md:flex">
            {ARROWS.map(({ direction, label, path }) => (
              <button
                key={label}
                type="button"
                onClick={() => scroll(direction)}
                aria-label={label}
                className="flex h-10 w-10 cursor-pointer items-center justify-center border border-brand-secondary text-brand-dark transition-colors hover:border-brand-dark"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                  <path d={path} />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>
      <ul ref={trackRef} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto md:gap-6">
        {products.map((product) => (
          <li key={product._id} className="w-[42%] shrink-0 snap-start sm:w-[30%] md:w-[calc((100%-4.5rem)/4)]">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
