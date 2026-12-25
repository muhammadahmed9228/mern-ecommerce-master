import { useRef, useState } from "react";
import useFeature from "../../settings/hooks/useFeature";
import { getRecentlyViewed } from "../recentlyViewed";
import ArrowButton from "../../../components/ArrowButton";
import ProductCard from "./ProductCard";

// Reads the list once on mount. Give it a `key` that changes with the page to
// refresh it on navigation.
export default function RecentlyViewed({ excludeId, className = "", ...cardProps }) {
  const enabled = useFeature("recentlyViewed");
  const [items] = useState(getRecentlyViewed);
  const trackRef = useRef(null);

  const products = items.filter((product) => product._id !== excludeId);
  if (!enabled || products.length === 0) return null;

  const scroll = (direction) =>
    trackRef.current?.scrollBy({ left: direction * trackRef.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section aria-label="Recently viewed products" className={className}>
      <div className="section-head">
        <h2 className="section-title">Recently Viewed</h2>
        {products.length > 4 && (
          <div className="hidden gap-2 md:flex">
            <ArrowButton direction="previous" label="Scroll back" onClick={() => scroll(-1)} />
            <ArrowButton direction="next" label="Scroll forward" onClick={() => scroll(1)} />
          </div>
        )}
      </div>
      <ul ref={trackRef} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto md:gap-6">
        {products.map((product) => (
          <li key={product._id} className="w-[42%] shrink-0 snap-start sm:w-[30%] md:w-[calc((100%-4.5rem)/4)]">
            <ProductCard product={product} {...cardProps} />
          </li>
        ))}
      </ul>
    </section>
  );
}
