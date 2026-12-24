import assert from "node:assert/strict";
import test from "node:test";
import { createProduct, createUser, getStock, placeOrder, Product, send, toLine, useDatabase } from "./helpers.js";

const { BundleRule } = await import("../../src/modules/bundles/bundleRule.model.js");
const { Category } = await import("../../src/modules/categories/category.model.js");
const { Coupon } = await import("../../src/modules/coupons/coupon.model.js");
const { Order } = await import("../../src/modules/orders/order.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("promotions-e2e");

let products;
let admin;
test.beforeEach(async () => {
    await updateStoreSettings({ freeShippingThreshold: 0 });
    admin = await createUser("admin");
    products = await Promise.all([createProduct({ name: "A" }), createProduct({ name: "B", basePrice: 2000, discount: 10 }), createProduct({ name: "C" })]);
});

const createRule = (overrides = {}) => BundleRule.create({
    title: "Pick 2", slug: "pick-2", minItems: 2, discountType: "percent", discountValue: 20,
    eligibleProductIds: products.slice(0, 2).map((product) => product._id), ...overrides
});
const inBundle = (rule, groupId = "g1") => ({ bundle: { ruleId: String(rule._id), groupId, discountType: "percent", discountValue: 100 } });
const setGift = (product, overrides = {}) => updateStoreSettings({
    freeGiftRule: { enabled: true, minCartAmount: 2000, giftProductId: product._id, maxQuantityPerOrder: 1, ...overrides }
});
const gifts = (response) => response.body.data.items.filter((item) => item.isGift);

test("bundle endpoints return 403 while the feature is off, and orders with a bundle are refused", async () => {
    const rule = await createRule();
    await updateStoreSettings({ features: { bundleBuilder: false } });
    assert.equal((await send("get", "/bundles")).status, 403);
    assert.equal((await send("get", "/bundles/admin", { user: admin })).status, 403);
    assert.equal((await send("post", "/bundles", { body: {}, user: admin })).status, 403);
    assert.equal((await send("patch", `/bundles/${rule._id}`, { body: {}, user: admin })).status, 403);
    assert.equal((await send("delete", `/bundles/${rule._id}`, { user: admin })).status, 403);

    assert.equal((await placeOrder(products.slice(0, 2).map((product) => toLine(product, 1, inBundle(rule))))).status, 403);
    assert.equal((await placeOrder([toLine(products[0])])).status, 201);
});

test("admins manage bundle rules and invalid ones are rejected", async () => {
    const body = { title: "Any two", minItems: 2, discountType: "fixedPrice", discountValue: 1500, eligibleProductIds: [String(products[0]._id)] };
    assert.equal((await send("post", "/bundles", { body, user: await createUser() })).status, 403);

    const created = await send("post", "/bundles", { body, user: admin });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.slug, "any-two");
    assert.equal((await send("post", "/bundles", { body, user: admin })).status, 409);

    for (const change of [{ minItems: 1 }, { minItems: 2.5 }, { discountType: "half" }, { discountValue: 0 }, { discountType: "percent", discountValue: 101 }, { eligibleProductIds: [] }, { eligibleProductIds: ["x"] }]) {
        assert.equal((await send("post", "/bundles", { body: { ...body, slug: "other", ...change }, user: admin })).status, 400, JSON.stringify(change));
    }
    const path = `/bundles/${created.body.data._id}`;
    assert.equal((await send("patch", path, { body: { isActive: false }, user: admin })).body.data.isActive, false);
    assert.deepEqual((await send("get", "/bundles")).body.data.bundles, []);
    assert.equal((await send("delete", path, { user: admin })).status, 200);
});

test("bundles list products from every source, without sold out or hidden ones", async () => {
    const parent = await Category.create({ name: "Parent", slug: "parent" });
    const child = await Category.create({ name: "Child", slug: "child", parent: parent._id });
    await createProduct({ name: "In subcategory", category: child._id });
    await createProduct({ name: "Sold out", category: parent._id, stock: 0 });
    await createProduct({ name: "Draft", category: parent._id, published: false });
    await createRule({ eligibleCategoryIds: [parent._id] });

    const [bundle] = (await send("get", "/bundles")).body.data.bundles;
    assert.deepEqual(bundle.products.map((product) => product.name).sort(), ["A", "B", "In subcategory"]);
});

test("the server works out bundle discounts from its own prices and rules", async () => {
    const percent = await createRule();
    const tampered = { ...inBundle(percent), unitPrice: 1, price: 1 };
    const order = await placeOrder([toLine(products[0], 1, tampered), toLine(products[1], 1, tampered), toLine(products[2])]);
    assert.equal(order.status, 201, order.body.message);
    // A 1000 + B 1800 after its own discount = 2800, less 20%; C is not in the bundle
    assert.deepEqual(order.body.data.pricing, { subtotal: 3800, bankTransferDiscount: 0, discount: 560, bundleDiscount: 560, shippingCost: 250, total: 3490 });
    assert.deepEqual(order.body.data.items.map((item) => item.bundle?.title), ["Pick 2", "Pick 2", undefined]);

    const fixed = await createRule({ slug: "fixed", discountType: "fixedPrice", discountValue: 1500 });
    const two = await placeOrder(["g1", "g2"].map((group) => toLine(products[0], 2, inBundle(fixed, group))));
    assert.equal(two.body.data.pricing.bundleDiscount, 1000);
    const dearer = await createRule({ slug: "dearer", discountType: "fixedPrice", discountValue: 9000 });
    assert.equal((await placeOrder([toLine(products[0], 2, inBundle(dearer))])).body.data.pricing.total, 2250);
});

test("bundles that don't match the offer stop the order and take no stock", async () => {
    const percent = await createRule();
    const fixed = await createRule({ slug: "fixed", discountType: "fixedPrice", discountValue: 100 });
    const inactive = await createRule({ slug: "inactive", isActive: false });
    const refused = {
        "too few items": [toLine(products[0], 1, inBundle(percent))],
        "one group too small": [toLine(products[0], 2, inBundle(percent)), toLine(products[1], 1, inBundle(percent, "g2"))],
        "ineligible product": [toLine(products[0], 1, inBundle(percent)), toLine(products[2], 1, inBundle(percent))],
        "too many for a fixed price": [toLine(products[0], 5, inBundle(fixed))],
        "mixed rules": [toLine(products[0], 1, inBundle(percent)), toLine(products[1], 1, inBundle(fixed))],
        "inactive rule": [toLine(products[0], 2, inBundle(inactive))],
        "bad rule id": [toLine(products[0], 2, { bundle: { ruleId: "x", groupId: "g" } })],
        "no group": [toLine(products[0], 2, { bundle: { ruleId: String(percent._id) } })]
    };
    for (const [reason, items] of Object.entries(refused)) {
        assert.equal((await placeOrder(items)).status, 400, reason);
    }
    assert.equal(await Order.countDocuments(), 0);
    assert.equal(await getStock(products[0]), 10);
});

test("coupons and free delivery use the amount left after the bundle", async () => {
    await updateStoreSettings({ freeShippingThreshold: 2800 });
    await Coupon.create({ code: "TEN", discountType: "percentage", discountValue: 10, expiryDate: new Date(Date.now() + 86400000), isActive: true });
    const rule = await createRule();
    const { pricing } = (await placeOrder(products.slice(0, 2).map((product) => toLine(product, 1, inBundle(rule))), { couponCode: "TEN" })).body.data;
    // 2800 - 560 = 2240, less 10% = 2016, plus delivery
    assert.deepEqual([pricing.bundleDiscount, pricing.discount, pricing.shippingCost, pricing.total], [560, 784, 250, 2266]);
});

test("quantities that would lower the total are refused", async () => {
    for (const quantity of [-1, 0, 0.5, "1", null]) {
        assert.equal((await placeOrder([toLine(products[0], 5), toLine(products[1], quantity)])).status, 400, String(quantity));
    }
});

test("the free gift is added by the server at the threshold, always at price 0", async () => {
    const gift = await createProduct({ name: "Gift", basePrice: 900 });
    await setGift(gift);

    assert.equal(gifts(await placeOrder([toLine(products[0])])).length, 0);
    const reached = await placeOrder([toLine(products[0], 2)]);
    assert.deepEqual(gifts(reached).map((item) => [item.name, item.quantity, item.unitPrice]), [["Gift", 1, 0]]);
    assert.equal(reached.body.data.pricing.subtotal, 2000);
    assert.equal(await getStock(gift), 9);

    // Claiming to be a gift changes nothing: the item is charged in full
    const claimed = await placeOrder([toLine(gift, 1, { isGift: true, unitPrice: 0, price: 0 })]);
    assert.equal(claimed.body.data.pricing.subtotal, 900);
    assert.equal(gifts(claimed).length, 0);
});

test("gifts respect the limit and the remaining stock, and never block an order", async () => {
    const gift = await createProduct({ name: "Gift", stock: 3 });
    await setGift(gift, { maxQuantityPerOrder: 2 });
    assert.equal(gifts(await placeOrder([toLine(products[0], 7)]))[0].quantity, 2);
    // One left, and this customer is buying it
    const last = await placeOrder([toLine(products[0], 3), toLine(gift)]);
    assert.equal(last.status, 201);
    assert.equal(gifts(last).length, 0);
    assert.equal(await getStock(gift), 0);
});

test("the gift follows the amount after bundle savings, and cancelling returns it to stock", async () => {
    const gift = await createProduct({ name: "Gift" });
    const rule = await createRule();
    await setGift(gift, { minCartAmount: 2800 });
    assert.equal(gifts(await placeOrder(products.slice(0, 2).map((product) => toLine(product, 1, inBundle(rule))))).length, 0);

    const order = await placeOrder([toLine(products[0], 3)]);
    assert.equal(await getStock(gift), 9);
    assert.equal((await send("patch", `/orders/${order.body.data._id}/status`, { body: { status: "Cancelled" }, user: admin })).status, 200);
    assert.equal(await getStock(gift), 10);
});

test("the gift rule is validated and only advertised while it can be given", async () => {
    const gift = await createProduct({ name: "Gift", stock: 1 });
    const patch = (freeGiftRule) => send("patch", "/settings", { body: { freeGiftRule }, user: admin });
    const valid = { enabled: true, minCartAmount: 500, giftProductId: String(gift._id), maxQuantityPerOrder: 1 };
    for (const change of [{ enabled: "yes" }, { minCartAmount: 0 }, { minCartAmount: "5" }, { giftProductId: null }, { giftProductId: "x" }, { maxQuantityPerOrder: 0 }, { maxQuantityPerOrder: 11 }]) {
        assert.equal((await patch({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    assert.equal((await patch(valid)).body.data.freeGift.product.name, "Gift");

    const settings = (await send("get", "/settings")).body.data;
    assert.equal(settings.freeGift.minCartAmount, 500);
    assert.equal(settings.freeGiftRule, undefined);
    await Product.updateOne({ _id: gift._id }, { "variants.0.sizes.0.stock": 0 });
    assert.equal((await send("get", "/settings")).body.data.freeGift, null);
});
