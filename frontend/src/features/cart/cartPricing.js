import { toMeasurementList } from "./measurements.js";

export const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

// Rounded like on the server (getUnitPrice in backend/src/utils/money.js), so
// the total shown is the total charged
export const calculateItemPrice = (item = {}) => {
  const basePrice = Number(item.basePrice ?? 0);
  const priceVariation = Number(item.priceVariation ?? 0); // This is now the custom surcharge
  const discount = Number(item.discount ?? 0);
  const currentBasePrice = basePrice + priceVariation;

  return roundMoney(currentBasePrice * (1 - discount / 100));
};

export const normalizeCartItem = (item = {}) => {
  const normalized = { ...item };
  const unitPrice = calculateItemPrice(normalized);

  normalized.unitPrice = unitPrice;
  normalized.price = unitPrice;

  if (!normalized.quantity || Number(normalized.quantity) < 1) {
    normalized.quantity = 1;
  }

  if (normalized.stock !== undefined && normalized.stock !== null) {
    normalized.stock = Number(normalized.stock);
    if (normalized.stock > 0) {
      normalized.quantity = Math.min(normalized.quantity, normalized.stock);
    }
  }

  // NEW: Generate a strictly unique cart ID
  if (normalized.size === "CUSTOM" && normalized.customMeasurements) {
    // Encodes measurements so differing custom items don't merge
    const measureString = toMeasurementList(normalized.customMeasurements)
      .map(({ name, value }) => `${name}:${value}`).sort().join('|');
    normalized.cartItemId = `${normalized.sku}-${measureString}`;
  } else {
    normalized.cartItemId = normalized.sku; // Standard sizes use SKU as unique ID
  }
  // Bundled items never merge with single ones or with another bundle
  if (normalized.bundle) normalized.cartItemId += `::${normalized.bundle.groupId}`;

  return normalized;
};

// Same sum as the server (backend/src/modules/bundles/bundle.service.js),
// which checks the bundle again and has the final say.
export const getBundleDiscount = ({ discountType, discountValue }, itemsTotal) =>
  roundMoney(discountType === "percent" ? itemsTotal * (discountValue / 100) : Math.max(0, itemsTotal - discountValue));

export const getItemsTotal = (items) =>
  roundMoney(items.reduce((total, item) => total + calculateItemPrice(item) * item.quantity, 0));

// Splits the cart into single items and bundles, keeping the order they were added
export const groupCartItems = (items) => {
  const groups = new Map();
  for (const item of items) {
    const key = item.bundle?.groupId || item.cartItemId;
    if (!groups.has(key)) groups.set(key, { key, bundle: item.bundle || null, items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()];
};

// Takes over the prices and bundle offers the server worked out for an order
export const applyCurrentPrices = (items, currentPrices) => items.map((item) => {
  const current = currentPrices.find((line) =>
    line.productId === item.productId && line.sku === item.sku && line.bundle?.groupId === item.bundle?.groupId);
  if (!current) return item;
  const { basePrice, priceVariation, discount, bundle } = current;
  return normalizeCartItem({ ...item, basePrice, priceVariation, discount, ...(bundle && { bundle: { ...item.bundle, ...bundle } }) });
});

// cartAmount is what coupons, free delivery and the free gift are based on
export const getCartTotals = (items) => {
  const subtotal = getItemsTotal(items);
  const bundleDiscount = roundMoney(
    groupCartItems(items)
      .filter((group) => group.bundle)
      .reduce((total, group) => total + getBundleDiscount(group.bundle, getItemsTotal(group.items)), 0),
  );
  return { subtotal, bundleDiscount, cartAmount: roundMoney(subtotal - bundleDiscount) };
};
