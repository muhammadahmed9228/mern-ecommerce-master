import { sendBackInStockEmail } from "../../services/email.service.js";
import { Product } from "../products/product.model.js";
import { isFeatureEnabled } from "../settings/settings.service.js";
import { StockAlert } from "./stockAlert.model.js";

const notifyProduct = async (productId) => {
    const alerts = await StockAlert.find({ productId, notified: false }).sort({ createdAt: 1 }).lean();
    if (!alerts.length) return;
    const product = await Product.findOne({ _id: productId, published: true, isDeleted: { $ne: true } }).lean();
    if (!product) return;

    const inStock = new Map(product.variants.flatMap((variant) => variant.sizes
        .filter((size) => size.stock > 0)
        .map((size) => [size.sku, { color: variant.colorName, size: size.size }])));

    for (const { _id, variantKey, email } of alerts) {
        if (!inStock.has(variantKey)) continue;
        // Claimed before sending, so two updates at once can't email twice
        const claimed = await StockAlert.updateOne({ _id, notified: false }, { $set: { notified: true, notifiedAt: new Date() } });
        if (claimed.modifiedCount !== 1) continue;

        if (!(await sendBackInStockEmail(email, product, inStock.get(variantKey)))) {
            // Try again at the next stock change. If the customer has asked
            // again meanwhile, that newer alert is the one that stays.
            await StockAlert.updateOne({ _id }, { $set: { notified: false, notifiedAt: null } }).catch(() => {});
        }
    }
};

// Call after anything that can raise stock or publish a product. Alerts can
// only be created while a size is sold out, so a pending alert for a size with
// stock means it has just come back. Runs in the background and never throws.
export const notifyBackInStock = async (productIds) => {
    try {
        if (!(await isFeatureEnabled("stockAlerts"))) return;
        for (const id of new Set([productIds].flat().map(String))) await notifyProduct(id);
    } catch (error) {
        console.error("Back-in-stock alerts failed:", error);
    }
};
