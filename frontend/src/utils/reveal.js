// Plays the preset's entrance animation when a section scrolls into view:
//   <section ref={revealOnScroll}>
// The section is never hidden while it waits. The class only starts a CSS
// animation, and presets without one (or visitors who prefer less motion)
// simply see the section.
let observer;
const seen = new WeakSet();

const handleEntries = (entries) => {
  for (const { target, isIntersecting } of entries) {
    const isFirstReport = !seen.has(target);
    seen.add(target);
    if (!isIntersecting) continue;
    observer.unobserve(target);
    // Already on screen when the page appeared: leave it alone
    if (!isFirstReport) target.classList.add("is-revealed");
  }
};

export const revealOnScroll = (element) => {
  if (!element || typeof IntersectionObserver === "undefined") return undefined;
  observer ??= new IntersectionObserver(handleEntries, { rootMargin: "0px 0px -8% 0px" });
  observer.observe(element);
  return () => observer.unobserve(element);
};

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
