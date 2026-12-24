// Resolves a theme variable from index.css to #rrggbb, for places that need a
// literal value, such as <input type="color">.
export const getThemeColor = (variable, fallback = "#000000") => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  // The CSS minifier may shorten #ffffff to #fff
  if (/^#[0-9a-f]{3}$/i.test(value)) return value.replace(/[0-9a-f]/gi, "$&$&");
  return fallback;
};
