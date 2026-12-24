import { Product } from "../products/product.model.js";

export const MAX_GIFTS_PER_ORDER = 10;

// One gift each time the amount is reached, up to the limit. The storefront
// uses the same rule (frontend/src/features/cart/freeGift.js).
export const getGiftQuantity = (rule, cartAmount) =>
    rule?.enabled && rule.giftProductId && rule.minCartAmount > 0
        ? Math.min(rule.maxQuantityPerOrder, Math.floor(cartAmount / rule.minCartAmount))
        : 0;

// The first size that has stock left. `reserved` maps SKUs to units the
// customer is already buying in the same order.
export const findGift = async (rule, reserved = new Map()) => {
    if (!rule?.enabled || !rule.giftProductId) return null;
    const product = await Product.findOne({ _id: rule.giftProductId, published: true, isDeleted: { $ne: true } }).lean();
    for (const variant of product?.variants || []) {
        for (const { size, sku, stock } of variant.sizes) {
            const available = stock - (reserved.get(sku) || 0);
            if (available > 0) {
                return {
                    productId: product._id,
                    name: product.name,
                    color: variant.colorName,
                    size,
                    sku,
                    image: variant.images?.[0]?.url || product.thumbnail.url,
                    available
                };
            }
        }
    }
    return null;
};

// The line to add to an order. A gift that has run out never blocks checkout.
export const getGiftLine = async (rule, cartAmount, paidItems) => {
    const wanted = getGiftQuantity(rule, cartAmount);
    if (wanted < 1) return null;

    const reserved = new Map();
    for (const { sku, quantity } of paidItems) reserved.set(sku, (reserved.get(sku) || 0) + quantity);
    const gift = await findGift(rule, reserved);
    if (!gift) return null;

    const { available, ...line } = gift;
    return { ...line, quantity: Math.min(wanted, available), unitPrice: 0, isGift: true };
};
