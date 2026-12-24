// The product form sends the stock it loaded along with the stock it shows, so
// the server can tell a new number from one that sales have overtaken.
export const withExpectedStock = (sizes) => sizes.map((size) => ({ ...size, expectedStock: size.stock }));

// `current` is the server's answer when stock changed meanwhile: [{ sizeId, stock }]
export const applyCurrentStock = (variants, current) => {
  const stockById = new Map(current.map(({ sizeId, stock }) => [sizeId, stock]));
  return variants.map((variant) => ({
    ...variant,
    sizes: variant.sizes.map((size) => (stockById.has(size._id)
      ? { ...size, stock: stockById.get(size._id), expectedStock: stockById.get(size._id) }
      : size)),
  }));
};
