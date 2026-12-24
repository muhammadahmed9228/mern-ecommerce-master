import { sendCartRecoveryEmail } from "../../services/email.service.js";
import { isObjectIdString } from "../../utils/validate.js";
import { BundleRule } from "../bundles/bundleRule.model.js";
import { Order } from "../orders/order.model.js";
import { Product } from "../products/product.model.js";
import { isFeatureEnabled } from "../settings/settings.service.js";
import { MAX_MEASUREMENT_LENGTH, pickMeasurements } from "../../utils/measurements.js";
import { AbandonedCart } from "./abandonedCart.model.js";
import { ReminderOptOut } from "./reminderOptOut.model.js";

const HOUR = 60 * 60 * 1000;
const REMIND_AFTER = HOUR;
// Older carts are left alone, so turning the feature on, or fixing a broken
// email setup, never sends reminders about carts from long ago.
const REMIND_UNTIL = 72 * HOUR;
const REMINDER_COOLDOWN = 7 * 24 * HOUR; // Per email address
// Waits after each failed email. After the last one the address gets no more.
const RETRY_AFTER = [HOUR, 6 * HOUR];
const MAX_ATTEMPTS = RETRY_AFTER.length + 1;
const NEVER = 90 * 24 * HOUR; // By then the cart is deleted
const BATCH_SIZE = 100;

// Digits and a leading +, so the same number typed with spaces still matches
export const normalizePhone = (phone) => String(phone ?? "").replace(/[^\d+]/g, "");

// Turns saved or submitted lines into cart items, using only the database for
// names, prices and stock. Lines that can't be bought any more are left out.
export const buildCartItems = async (lines) => {
    const products = await Product.find({
        _id: { $in: lines.map((line) => line.productId).filter((id) => isObjectIdString(String(id))).map(String) },
        published: true,
        isDeleted: { $ne: true }
    }).lean();
    const productsById = new Map(products.map((product) => [String(product._id), product]));

    const incompleteGroups = new Set();
    const items = lines.map((line) => {
        const { sku, color, size, quantity, bundle } = line;
        const product = productsById.get(String(line.productId));
        const variant = product?.variants.find((option) => option.colorName === color);
        const isCustom = size === "CUSTOM";
        const option = isCustom ? null : variant?.sizes.find((entry) => entry.sku === sku && entry.stock > 0);
        const available = Boolean(variant) && (isCustom ? product.customSizing?.enabled : option);
        if (!available || (option && option.stock < quantity)) incompleteGroups.add(bundle?.groupId);
        if (!available) return null;
        return {
            productId: String(product._id),
            name: product.name,
            variantId: String(variant._id),
            color,
            size: isCustom ? "CUSTOM" : option.size,
            sku: String(sku),
            stock: option?.stock ?? null,
            quantity: option ? Math.min(quantity, option.stock) : quantity,
            basePrice: product.basePrice,
            priceVariation: isCustom ? product.customSizing.surcharge || 0 : 0,
            discount: product.discount || 0,
            image: variant.images?.[0]?.url || product.thumbnail?.url,
            customMeasurements: isCustom
                ? pickMeasurements(product, line.customMeasurements).map(({ name, value }) => ({ name, value: value.slice(0, MAX_MEASUREMENT_LENGTH) }))
                : null,
            bundle: bundle?.groupId ? { ruleId: String(bundle.ruleId), groupId: String(bundle.groupId) } : undefined
        };
    }).filter(Boolean);

    return items.map((item) => (incompleteGroups.has(item.bundle?.groupId) ? { ...item, bundle: undefined } : item));
};

// A bundle comes back only if its offer still runs; otherwise its products
// return as single items at their normal price.
const restoreBundles = async (items) => {
    const ruleIds = [...new Set(items.map((item) => item.bundle?.ruleId).filter(isObjectIdString))];
    const rules = ruleIds.length && await isFeatureEnabled("bundleBuilder")
        ? await BundleRule.find({ _id: { $in: ruleIds }, isActive: true }).lean()
        : [];
    const rulesById = new Map(rules.map((rule) => [String(rule._id), rule]));
    return items.map((item) => {
        const rule = rulesById.get(item.bundle?.ruleId);
        return {
            ...item,
            bundle: rule && {
                ...item.bundle,
                title: rule.title,
                discountType: rule.discountType,
                discountValue: rule.discountValue
            }
        };
    });
};

export const restoreCart = async (cart) => {
    const items = await restoreBundles(await buildCartItems(cart.items));
    return { items, unavailableCount: cart.items.length - items.length };
};

// Never throws: a problem here must not affect the order.
export const markCartsRecovered = async ({ email, phone }) => {
    const matches = [{ email }];
    if (normalizePhone(phone)) matches.push({ phone: normalizePhone(phone) });
    try {
        await AbandonedCart.updateMany({ recovered: false, $or: matches }, { $set: { recovered: true } });
    } catch (error) {
        console.error("Marking carts as recovered failed:", error);
    }
};

const isDue = (now) => ({
    reminderSentAt: null,
    recovered: false,
    nextReminderAt: { $not: { $gt: now } } // Older carts don't have the field
});

// Every cart that is looked at is either emailed, closed or postponed. So the
// ones that can't be emailed never fill up the next batch.
const remind = async (cart, now) => {
    const { _id, email, updatedAt } = cart;
    const update = (filter, changes) => AbandonedCart.updateOne(filter, changes, { timestamps: false });
    const postpone = async (delay) => {
        await update({ _id }, { $set: { nextReminderAt: new Date(+now + delay) } });
        return false;
    };

    if (await ReminderOptOut.exists({ email })) return postpone(NEVER);
    // Covers a save that arrived just after its order was placed
    const hasOrdered = await Order.exists({ "customerInfo.email": email, createdAt: { $gte: new Date(updatedAt - HOUR) } });
    if (hasOrdered) {
        await update({ _id }, { $set: { recovered: true } });
        return false;
    }
    const reminded = await AbandonedCart.findOne({ email, reminderSentAt: { $gte: new Date(now - REMINDER_COOLDOWN) } })
        .sort({ reminderSentAt: -1 }).select("reminderSentAt").lean();
    if (reminded) return postpone(+reminded.reminderSentAt + REMINDER_COOLDOWN - now);
    if (await AbandonedCart.exists({ email, reminderAttempts: { $gte: MAX_ATTEMPTS } })) return postpone(NEVER);

    const items = await buildCartItems(cart.items);
    if (!items.length) return postpone(REMIND_AFTER); // It may be back in stock later

    // Claimed before sending, so two servers can't both email the customer
    const claimed = await update({ _id, ...isDue(now) }, { $set: { reminderSentAt: now } });
    if (claimed.modifiedCount !== 1) return false;
    if (await sendCartRecoveryEmail(email, items, cart.recoveryToken)) return true;

    // Not sent. Counts for all carts with this address.
    const attempts = (cart.reminderAttempts || 0) + 1;
    await update({ _id }, { $set: { reminderSentAt: null } });
    await AbandonedCart.updateMany(
        { email, reminderSentAt: null, recovered: false },
        { $set: { reminderAttempts: attempts, nextReminderAt: new Date(+now + (RETRY_AFTER[attempts - 1] ?? NEVER)) } },
        { timestamps: false }
    );
    return false;
};

// Emails everyone whose cart has been untouched for an hour. Returns how many
// reminders were sent. Run by jobs/abandonedCart.job.js.
export const sendCartReminders = async (now = new Date()) => {
    if (!(await isFeatureEnabled("abandonedCart"))) return 0;
    const carts = await AbandonedCart.find({
        email: { $ne: "" },
        ...isDue(now),
        updatedAt: { $lte: new Date(now - REMIND_AFTER), $gte: new Date(now - REMIND_UNTIL) }
    }).sort({ updatedAt: -1 }).limit(BATCH_SIZE).lean();

    let sent = 0;
    for (const cart of carts) {
        if (await remind(cart, now)) sent += 1;
    }
    return sent;
};
