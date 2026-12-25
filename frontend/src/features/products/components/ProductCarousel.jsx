import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import ArrowButton from "../../../components/ArrowButton";
import { useThemeLayout } from "../../settings/hooks/useThemePreset";
import { prefersReducedMotion } from "../../../utils/reveal";
import ProductCard from "./ProductCard";

export default function ProductCarousel({
  products = [],
  autoScrollInterval = 4000,
  transitionDuration = 600,
  ...cardProps
}) {
  const { productsPerView, productsAdvance } = useThemeLayout();
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const itemsPerView = isMobile ? productsPerView.mobile : productsPerView.desktop;
  const [withTransition, setWithTransition] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isTouching, setIsTouching] = useState(false);

  const isJumpingRef = useRef(false);
  const timerRef = useRef(null);
  const touchStartX = useRef(null);
  const trackRef = useRef(null);

  // How many fit depends on the screen and the design preset (config/theme.js)
  useEffect(() => {
    const updateIsMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", updateIsMobile);
    return () => window.removeEventListener("resize", updateIsMobile);
  }, []);

  // ONLY overflow if actual products length strictly exceeds items visible on screen
  const isOverflowing = Array.isArray(products) && products.length > itemsPerView;

  // Tripled list ONLY created when items overflow for infinite looping buffer
  const displayItems = useMemo(() => {
    if (!isOverflowing) return products;
    return [...products, ...products, ...products];
  }, [products, isOverflowing]);

  // Start at the beginning of the middle set (Set 2) only when overflowing
  const [currentIndex, setCurrentIndex] = useState(() =>
    isOverflowing ? products.length : 0,
  );

  // Reset index if product list or overflow status changes
  const startIndex = isOverflowing ? products.length : 0;
  const [lastStartIndex, setLastStartIndex] = useState(startIndex);
  if (startIndex !== lastStartIndex) {
    setLastStartIndex(startIndex);
    setWithTransition(false);
    setCurrentIndex(startIndex);
  }

  const handleNext = useCallback(() => {
    if (isJumpingRef.current || !isOverflowing) return;
    setWithTransition(true);
    setCurrentIndex((prev) => prev + 1);
  }, [isOverflowing]);

  const handlePrev = useCallback(() => {
    if (isJumpingRef.current || !isOverflowing) return;
    setWithTransition(true);
    setCurrentIndex((prev) => prev - 1);
  }, [isOverflowing]);

  // Auto-scroll every 4 seconds ONLY when overflowing (continuous right-to-left shift)
  useEffect(() => {
    if (!productsAdvance || !isOverflowing || isHovered || isTouching || prefersReducedMotion()) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      handleNext();
    }, autoScrollInterval);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [productsAdvance, isOverflowing, isHovered, isTouching, currentIndex, autoScrollInterval, handleNext]);

  // Handle seamless infinite loop wrap-around when reaching ends of buffer
  const handleTransitionEnd = (e) => {
    if (e.target !== trackRef.current || !isOverflowing) return;

    if (currentIndex >= 2 * products.length) {
      // Passed Set 3 -> instantly reset to matching item in Set 2
      isJumpingRef.current = true;
      setWithTransition(false);
      const targetIndex = currentIndex - products.length;
      setCurrentIndex(targetIndex);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          isJumpingRef.current = false;
        });
      });
    } else if (currentIndex < products.length) {
      // Reached Set 1 -> instantly reset to matching item in Set 2
      isJumpingRef.current = true;
      setWithTransition(false);
      const targetIndex = currentIndex + products.length;
      setCurrentIndex(targetIndex);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          isJumpingRef.current = false;
        });
      });
    }
  };

  const handleTouchStart = (e) => {
    if (!isOverflowing) return;
    setIsTouching(true);
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (!isOverflowing) return;
    if (touchStartX.current !== null) {
      const touchEndX = e.changedTouches[0].clientX;
      const diff = touchEndX - touchStartX.current;
      if (Math.abs(diff) > 40) {
        if (diff < 0) {
          handleNext();
        } else {
          handlePrev();
        }
      }
    }
    touchStartX.current = null;
    setIsTouching(false);
  };

  if (!products || products.length === 0) {
    return (
      <div className="py-8 text-center text-neutral-500">
        Coming soon...
      </div>
    );
  }

  // 1. NON-OVERFLOWING: Do NOT duplicate items, loop, or auto-scroll if all products fit on screen (e.g. 1-3 items)
  if (!isOverflowing) {
    return (
      <div className="product-grid">
        {products.map((product) => <ProductCard key={product._id} product={product} {...cardProps} />)}
      </div>
    );
  }

  // 2. OVERFLOWING: Automated infinite-loop carousel with chevrons and auto-scroll
  const offsetPercent = currentIndex * (100 / itemsPerView);

  return (
    <div
      className="carousel"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        ref={trackRef}
        onTransitionEnd={handleTransitionEnd}
        className="carousel__track"
        style={{
          transform: `translate3d(-${offsetPercent}%, 0, 0)`,
          transition: withTransition
            ? `transform ${transitionDuration}ms cubic-bezier(0.25, 1, 0.5, 1)`
            : "none",
        }}
      >
        {displayItems.map((product, idx) => (
          <div key={`${product._id}-${idx}`} className="carousel__item" style={{ width: `${100 / itemsPerView}%` }}>
            <ProductCard product={product} {...cardProps} />
          </div>
        ))}
      </div>

      <ArrowButton direction="previous" label="Previous products" onClick={handlePrev} />
      <ArrowButton direction="next" label="Next products" onClick={handleNext} />
    </div>
  );
}
