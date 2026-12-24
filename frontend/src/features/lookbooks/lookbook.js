const clampPercent = (value) => Math.round(Math.min(100, Math.max(0, value)) * 100) / 100;

export const movePin = (pin, xPercent, yPercent) => ({
  ...pin,
  xPercent: clampPercent(xPercent),
  yPercent: clampPercent(yPercent),
});

// Where the pointer is on the image, as percentages of its size
export const getPointerPercent = (event, rect) => ({
  xPercent: clampPercent(((event.clientX - rect.left) / rect.width) * 100),
  yPercent: clampPercent(((event.clientY - rect.top) / rect.height) * 100),
});

export const isInStock = (variant) => Boolean(variant?.sizes?.some((size) => size.stock > 0));

// Opens on something the customer can buy. A size is chosen for them only
// when there is no choice to make.
export const getInitialSelection = (product) => {
  const variant = product.variants?.find(isInStock) || product.variants?.[0] || null;
  return { variant, size: getOnlySize(variant) };
};

export const getOnlySize = (variant) =>
  variant?.sizes?.length === 1 && variant.sizes[0].stock > 0 ? variant.sizes[0] : null;

// Same shape as the product page adds; the cart works out the price from it
export const toCartItem = (product, variant, size) => ({
  productId: product._id,
  name: product.name,
  variantId: variant._id,
  color: variant.colorName,
  size: size.size,
  sku: size.sku,
  stock: size.stock,
  quantity: 1,
  basePrice: product.basePrice,
  priceVariation: 0,
  discount: product.discount,
  image: variant.images?.[0]?.url || product.thumbnail?.url,
  customMeasurements: null,
});
