import { Product } from "../products/product.model.js";

// Takes an order line out of stock. The filter only matches while enough is
// left, so concurrent checkouts can't take the same units.
export const takeStock = async (item, session) => {
    if (item.size === "CUSTOM") {
        await Product.updateOne({ _id: item.productId }, { $inc: { soldCount: item.quantity } }, { session });
        return true;
    }
    const result = await Product.updateOne(
        {
            _id: item.productId,
            variants: {
                $elemMatch: {
                    colorName: item.color,
                    sizes: { $elemMatch: { sku: item.sku, stock: { $gte: item.quantity } } }
                }
            }
        },
        {
            $inc: {
                "variants.$[v].sizes.$[s].stock": -item.quantity,
                soldCount: item.quantity
            }
        },
        { session, arrayFilters: [{ "v.colorName": item.color }, { "s.sku": item.sku }] }
    );
    return result.modifiedCount === 1;
};

// Puts a cancelled line back into stock. Matches on the SKU alone, so it still
// works after a color was renamed. False if the SKU no longer exists.
export const returnStock = async (item, session) => {
    if (item.size !== "CUSTOM") {
        const { matchedCount } = await Product.updateOne(
            { _id: item.productId, "variants.sizes.sku": item.sku },
            { $inc: { "variants.$[].sizes.$[s].stock": item.quantity, soldCount: -item.quantity } },
            { session, arrayFilters: [{ "s.sku": item.sku }] }
        );
        if (matchedCount) return true;
    }
    await Product.updateOne({ _id: item.productId }, { $inc: { soldCount: -item.quantity } }, { session });
    return item.size === "CUSTOM";
};
