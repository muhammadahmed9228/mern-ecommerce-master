// How many of a section's products to show so that every row is full on a wide
// screen. The section's "View More" link leads to the rest. How each layout
// looks, and how much of it fits a phone, is in src/storefront.css.
export const getShowcaseLayout = (available, prefersLead) => {
  if (available <= 2) return { layout: "few", count: available };
  if (available === 5 || (prefersLead && available > 5)) return { layout: "lead", count: available >= 9 ? 9 : 5 };
  if (available >= 8) return { layout: "fours", count: 8 };
  if (available === 4) return { layout: "fours", count: 4 };
  return { layout: "threes", count: available === 3 ? 3 : 6 };
};
