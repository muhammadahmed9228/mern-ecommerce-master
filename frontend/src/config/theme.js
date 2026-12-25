// The storefront's design presets. The preset is visual only: it never changes
// STORE_PLAN, the feature flags or what a store has access to.
// Colors, type, spacing and layout live in src/index.css and src/storefront.css.
// Also runs in Node (vite.config.js, scripts/prerender.mjs), so no browser APIs.
export const THEME_PRESETS = ["standard", "pro", "enterprise"];
export const DEFAULT_THEME = "standard";

const normalize = (value) => (typeof value === "string" ? value.trim().toLowerCase() : "");

export const isThemePreset = (value) => THEME_PRESETS.includes(normalize(value));

// The first valid preset, or "" if there is none. Mistyped names are skipped.
export const pickThemePreset = (...candidates) => normalize(candidates.find(isThemePreset));

// `configured` is storeConfig.themePreset; `plan` is the backend's STORE_PLAN,
// whose names match the presets.
export const resolveThemePreset = (configured, plan) => pickThemePreset(configured, plan) || DEFAULT_THEME;

// Every picture is about this wide on a phone. Screens with three pixels per
// point get the same file as those with two: nobody sees the difference.
const PHONE_HERO = "(min-resolution: 2.5dppx) 74vw, 115vw";

// Only what CSS can't decide by itself: how many items the sliders move
// through, which sections the homepage has, and what the browser has to know
// about the hero before the CSS is there. index.html gets a copy of
// heroImageSizes. The hero's pictures fill a box, so they can be wider than it.
const LAYOUTS = {
  standard: {
    heroImageSizes: `(min-width: 80rem) 58rem, (min-width: 48rem) 72vw, ${PHONE_HERO}`,
    productsPerView: { mobile: 2, desktop: 4 }, // Null: a grid instead of a slider
    productsAdvance: true, // The slider moves on by itself
    hasSecondImage: false, // Homepage cards show another picture on hover
    collectionsPerView: { mobile: 2, desktop: 3 },
    showsNextCollection: true, // The edge of the next one peeks in
    hasFeaturedOffers: false, // A section of their own after the collections, with the gift's picture
    hasBrandStory: false,
  },
  pro: {
    heroImageSizes: `(min-width: 48rem) 82vw, ${PHONE_HERO}`,
    productsPerView: null,
    productsAdvance: false,
    hasSecondImage: true,
    collectionsPerView: { mobile: 1, desktop: 3 },
    showsNextCollection: true,
    hasFeaturedOffers: true,
    hasBrandStory: true,
  },
  enterprise: {
    heroImageSizes: `(min-width: 48rem) 100vw, ${PHONE_HERO}`,
    productsPerView: { mobile: 2, desktop: 3 },
    productsAdvance: false,
    hasSecondImage: true,
    collectionsPerView: { mobile: 4, desktop: 4 }, // A mosaic
    showsNextCollection: false,
    hasFeaturedOffers: true,
    hasBrandStory: true,
  },
};

export const getThemeLayout = (preset) => LAYOUTS[resolveThemePreset(preset)];
