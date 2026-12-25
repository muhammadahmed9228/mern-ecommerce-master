import { useEffect, useRef, useState } from "react";
import useFeature from "../../settings/hooks/useFeature";
import { getLookbooksApi } from "../api/lookbooksApi";
import HotspotPopover from "./HotspotPopover";
import { revealOnScroll } from "../../../utils/reveal";

function LookbookImage({ lookbook }) {
  const [openId, setOpenId] = useState(null);
  // Holds a photo-sized space until the picture arrives, so the page doesn't jump
  const [isLoaded, setIsLoaded] = useState(false);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!openId) return undefined;

    const handlePointerDown = (event) => {
      if (!event.target.closest("[data-hotspot]")) setOpenId(null);
    };
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setOpenId(null);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openId]);

  return (
    // Shrinks to fit the image, so the pin percentages are always relative to it
    <div className="relative mx-auto w-fit">
      <img
        src={lookbook.imageUrl}
        alt={lookbook.title}
        loading="lazy"
        className="lookbook__image"
        data-loaded={isLoaded}
        onLoad={() => setIsLoaded(true)}
      />
      {lookbook.hotspots.map((hotspot) => {
        const isOpen = hotspot._id === openId;
        return (
          <div key={hotspot._id} data-hotspot>
            <button
              type="button"
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setOpenId(isOpen ? null : hotspot._id);
              }}
              aria-expanded={isOpen}
              aria-label={`View ${hotspot.product.name}`}
              style={{ left: `${hotspot.xPercent}%`, top: `${hotspot.yPercent}%` }}
              className="group absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white"
            >
              {!isOpen && <span className="absolute h-5 w-5 animate-ping rounded-full bg-white/70 [animation-duration:2s] motion-reduce:hidden" />}
              <span className={`relative flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-[0_1px_6px_rgb(0_0_0/0.35)] transition-transform group-hover:scale-125 motion-reduce:transition-none ${isOpen ? "scale-125" : ""}`}>
                <span className="h-2 w-2 rounded-full bg-brand-dark" />
              </span>
            </button>
            {isOpen && <HotspotPopover hotspot={hotspot} onClose={() => setOpenId(null)} />}
          </div>
        );
      })}
    </div>
  );
}

function LookbookContent({ className }) {
  const [lookbooks, setLookbooks] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let active = true;
    getLookbooksApi()
      .then(({ data }) => {
        if (active) setLookbooks(data.lookbooks);
      })
      .catch(() => {
        // Optional content: leave the section out
      });
    return () => {
      active = false;
    };
  }, []);

  if (lookbooks.length === 0) return null;
  const current = lookbooks.find((lookbook) => lookbook._id === selectedId) || lookbooks[0];

  return (
    <section aria-label="Shop the look" className={`lookbook ${className}`} ref={revealOnScroll}>
      <div className="section-head">
        <h2 className="section-title">{current.title}</h2>
        {lookbooks.length > 1 && (
          <div role="group" aria-label="Choose a look" className="lookbook__tabs no-scrollbar">
            {lookbooks.map((lookbook) => (
              <button
                key={lookbook._id}
                type="button"
                onClick={() => setSelectedId(lookbook._id)}
                aria-pressed={lookbook === current}
                className="lookbook__tab"
              >
                {lookbook.title}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="lookbook__stage">
        <LookbookImage key={current._id} lookbook={current} />
      </div>
    </section>
  );
}

export default function LookbookSection({ className = "" }) {
  return useFeature("shoppableLookbook") ? <LookbookContent className={className} /> : null;
}
