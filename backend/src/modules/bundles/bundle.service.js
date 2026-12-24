import { ApiError } from "../../utils/ApiError.js";
import { roundMoney } from "../../utils/money.js";
import { isObjectIdString } from "../../utils/validate.js";
import { resolveCategoryIds } from "../categories/category.service.js";
import { assertFeatureEnabled } from "../settings/settings.service.js";
import { BundleRule } from "./bundleRule.model.js";

export const MAX_BUNDLE_ITEMS = 20;

// The storefront shows the same sum (frontend/src/features/cart/cartPricing.js)
export const getBundleDiscount = ({ discountType, discountValue }, itemsTotal) => roundMoney(
    discountType === "percent"
        ? itemsTotal * (discountValue / 100)
        : Math.max(0, itemsTotal - discountValue)
);

export const getEligibilityFilter = async (rule) => ({
    $or: [
        { _id: { $in: rule.eligibleProductIds } },
        { collectionRef: { $in: rule.eligibleCollectionIds } },
        { category: { $in: await resolveCategoryIds(rule.eligibleCategoryIds) } }
    ]
});

const createEligibilityCheck = async (rule) => {
    const toSet = (ids) => new Set(ids.map(String));
    const products = toSet(rule.eligibleProductIds);
    const collections = toSet(rule.eligibleCollectionIds);
    const categories = toSet(await resolveCategoryIds(rule.eligibleCategoryIds));
    return (product) =>
        products.has(String(product._id)) ||
        collections.has(String(product.collectionRef)) ||
        categories.has(String(product.category));
};

// Prices the bundles in an order. `lines` are { item, product, bundle }, where
// `item` already has its server-side unitPrice and `bundle` is the customer's
// untrusted { ruleId, groupId }. Marks the bundled items, adds the `rule` to their
// lines and returns the discount. A bundle that no longer qualifies stops the order, so nobody is
// charged a price they weren't shown.
export const applyBundles = async (lines) => {
    const groups = Map.groupBy(lines.filter((line) => line.bundle), ({ bundle }) => bundle.groupId);
    if (!groups.size) return 0;
    await assertFeatureEnabled("bundleBuilder");

    let discount = 0;
    for (const [groupId, group] of groups) {
        const { ruleId } = group[0].bundle;
        if (typeof groupId !== "string" || !groupId || groupId.length > 64 || !isObjectIdString(ruleId) ||
            group.some((line) => line.bundle.ruleId !== ruleId)) {
            throw new ApiError(400, "Your cart has an invalid bundle. Please remove it and build it again.");
        }

        const rule = await BundleRule.findOne({ _id: ruleId, isActive: true }).lean();
        if (!rule) throw new ApiError(400, "A bundle in your cart is no longer available. Please remove it to continue.");

        const count = group.reduce((total, { item }) => total + item.quantity, 0);
        const hasRightCount = rule.discountType === "fixedPrice"
            ? count === rule.minItems
            : count >= rule.minItems && count <= MAX_BUNDLE_ITEMS;
        const isEligible = await createEligibilityCheck(rule);
        if (!hasRightCount || group.some(({ item, product }) => item.size === "CUSTOM" || !isEligible(product))) {
            throw new ApiError(400, `Your "${rule.title}" bundle no longer matches the offer. Please remove it and build it again.`);
        }

        discount += getBundleDiscount(rule, roundMoney(group.reduce((total, { item }) => total + item.unitPrice * item.quantity, 0)));
        for (const line of group) {
            line.rule = rule;
            line.item.bundle = { ruleId: rule._id, groupId, title: rule.title };
        }
    }
    return roundMoney(discount);
};
