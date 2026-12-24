import { calculateItemPrice, getBundleDiscount, roundMoney } from "../cart/cartPricing.js";

// Every size a customer can pick for a product
export const getOptions = (product) =>
  product.variants.flatMap((variant) =>
    variant.sizes
      .filter((size) => size.stock > 0)
      .map((size) => ({
        sku: size.sku,
        size: size.size,
        stock: size.stock,
        variantId: variant._id,
        color: variant.colorName,
        image: variant.images?.[0]?.url || product.thumbnail?.url,
      })),
  );

export const describeOffer = ({ minItems, discountType, discountValue }, formatPrice) =>
  discountType === "percent"
    ? `Choose ${minItems} or more items and save ${discountValue}%`
    : `Choose any ${minItems} items for ${formatPrice(discountValue)}`;

// `picks` holds one { product, option } per unit. A fixed price covers an exact
// number of items; a percentage allows more.
export const getProgress = (bundle, picks, maxItems) => {
  const total = roundMoney(picks.reduce((sum, { product }) => sum + calculateItemPrice(product), 0));
  const missing = Math.max(0, bundle.minItems - picks.length);
  const discount = missing ? 0 : getBundleDiscount(bundle, total);
  return {
    total,
    missing,
    discount,
    price: total - discount,
    isFull: picks.length >= (bundle.discountType === "fixedPrice" ? bundle.minItems : maxItems),
  };
};

// Cart lines for the finished bundle, with repeated picks as one quantity
export const toBundleItems = (bundle, picks, groupId) => {
  const lines = new Map();
  for (const { product, option } of picks) {
    const line = lines.get(option.sku);
    if (line) {
      line.quantity += 1;
      continue;
    }
    lines.set(option.sku, {
      ...option,
      productId: product._id,
      name: product.name,
      quantity: 1,
      basePrice: product.basePrice,
      priceVariation: 0,
      discount: product.discount,
      customMeasurements: null,
      bundle: {
        groupId,
        ruleId: bundle._id,
        title: bundle.title,
        discountType: bundle.discountType,
        discountValue: bundle.discountValue,
      },
    });
  }
  return [...lines.values()];
};
