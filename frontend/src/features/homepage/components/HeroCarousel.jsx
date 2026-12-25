import { useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { storeConfig } from "../../../config/storeConfig";
import { getImageAttributes } from "../../../utils/image";
import { prefersReducedMotion } from "../../../utils/reveal";
import { useThemeLayout } from "../../settings/hooks/useThemePreset";

const SLIDE_INTERVAL_MS = 6000;

// One structure for every design preset; src/storefront.css decides whether the
// text sits beside, below or on the picture.
export default function HeroCarousel({ slides }) {
  const { heroImageSizes } = useThemeLayout();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hasChanged, setHasChanged] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  // The slides overlap, so the browser would fetch every picture at once and
  // slow down the only one that shows. The others wait for it.
  const [isFirstLoaded, setIsFirstLoaded] = useState(false);
  const touchStartX = useRef(null);
  const slideCount = slides?.length || 0;

  const showSlide = (index) => {
    setCurrentIndex((index + slideCount) % slideCount);
    setHasChanged(true);
  };

  useEffect(() => {
    if (slideCount <= 1 || isPaused || prefersReducedMotion()) return undefined;
    const interval = setInterval(() => {
      setCurrentIndex((index) => (index + 1) % slideCount);
      setHasChanged(true);
    }, SLIDE_INTERVAL_MS);
    // Starts over when a slide is picked by hand, so it gets its full time
    return () => clearInterval(interval);
  }, [slideCount, isPaused, currentIndex]);

  const handleTouchStart = (event) => {
    touchStartX.current = event.touches[0].clientX;
  };

  const handleTouchEnd = (event) => {
    if (touchStartX.current === null || slideCount < 2) return;

    const distance = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(distance) > 45) showSlide(currentIndex + (distance < 0 ? 1 : -1));
    touchStartX.current = null;
  };

  if (slideCount === 0) return null;

  return (
    <section
      aria-label="Highlights"
      className="hero"
      data-changed={hasChanged}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="hero__slides">
        {slides.map((slide, index) => (
          <div key={slide._id} className="hero__slide" data-active={index === currentIndex} inert={index !== currentIndex}>
            <div className="hero__media">
              {index === 0 ? (
                <img {...getImageAttributes(slide.image.url, heroImageSizes)} alt={slide.heading} fetchPriority="high" onLoad={() => setIsFirstLoaded(true)} onError={() => setIsFirstLoaded(true)} />
              ) : (
                isFirstLoaded && <img {...getImageAttributes(slide.image.url, heroImageSizes)} alt={slide.heading} fetchPriority="low" />
              )}
            </div>
            <div className="hero__content">
              <p className="hero__eyebrow">{storeConfig.name} / New season</p>
              <h2 className="display-title">{slide.heading}</h2>
              <div className="hero__foot">
                {slide.subtitle && <p className="hero__text">{slide.subtitle}</p>}
                {slide.buttonText && <Link to={slide.buttonUrl} className="button">{slide.buttonText}</Link>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {slideCount > 1 && (
        <div className="hero__nav">
          {slides.map((slide, index) => (
            <button
              key={slide._id}
              type="button"
              onClick={() => showSlide(index)}
              aria-label={`Go to slide ${index + 1}: ${slide.heading}`}
              aria-current={index === currentIndex}
            >
              <span className="hero__nav-label">{slide.heading}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
