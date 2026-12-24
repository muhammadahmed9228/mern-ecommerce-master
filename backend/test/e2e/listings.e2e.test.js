import assert from "node:assert/strict";
import test from "node:test";
import { createProduct, createUser, placeOrder, Product, send, toLine, useDatabase } from "./helpers.js";

const { BundleRule } = await import("../../src/modules/bundles/bundleRule.model.js");
const { Collection } = await import("../../src/modules/collections/collection.model.js");
const { HomeSection } = await import("../../src/modules/homepage/section.model.js");
const { fillFinalPrices, LIVE_PRODUCT } = await import("../../src/modules/products/product.model.js");

useDatabase("listings-e2e");

test("homepage sections follow their criteria and hold only what a card needs", async () => {
    const collection = await Collection.create({ name: "Dining", slug: "dining", image: { url: "https://example.com/c.jpg", fileId: "f" } });
    await createProduct({ name: "Popular", soldCount: 9 });
    await createProduct({ name: "Featured", isFeatured: true });
    await createProduct({ name: "Plate", collectionRef: collection._id });
    await createProduct({ name: "Draft", published: false, soldCount: 99 });
    await Product.collection.updateOne({ name: "Popular" }, { $unset: { isDeleted: "" } }); // As in older data
    await HomeSection.create(["newest", "bestselling", "featured", "collection"].map((criteria, displayOrder) => ({
        title: criteria, criteria, displayOrder, collectionRef: criteria === "collection" ? collection._id : null
    })));

    const { sections } = (await send("get", "/home-sections/with-products")).body.data;
    const names = sections.map(({ products }) => products.map(({ name }) => name));
    assert.deepEqual([names[0].sort(), names[1][0], names[2], names[3]], [["Featured", "Plate", "Popular"], "Popular", ["Featured"], ["Plate"]]);
    const [plate] = sections[3].products;
    assert.equal(plate.collectionRef.slug, "dining");
    assert.equal(plate.description, undefined);
    assert.equal(plate.variants[0].sizes[0].stock, 10);
});

test("shoppers get card fields, the build and admins everything", async () => {
    await createProduct();
    const first = async (path, user) => (await send("get", path, { user })).body.data;
    const list = await first("/products");
    assert.equal(list.products[0].description, undefined);
    assert.equal(list.collectionCounts, undefined);
    assert.equal((await first("/products?fields=full")).products[0].description, "Test");
    const forAdmin = await first("/products", await createUser("admin"));
    assert.equal(forAdmin.products[0].description, "Test");
    assert.equal(forAdmin.collectionCounts.Total, 1);
});

test("product lists are read from an index in the right order, without sorting in memory", async () => {
    await createProduct();
    for (const sort of [{ createdAt: -1 }, { soldCount: -1, createdAt: -1 }, { finalPrice: 1, _id: 1 }, { finalPrice: -1, _id: -1 }]) {
        const { queryPlanner } = await Product.find(LIVE_PRODUCT).sort(sort).limit(12).explain("queryPlanner");
        const plan = JSON.stringify(queryPlanner.winningPlan);
        assert.match(plan, /IXSCAN/);
        assert.doesNotMatch(plan, /"stage":"SORT"|COLLSCAN/);
    }
});

test("sorting by price uses what the customer pays", async () => {
    const admin = await createUser("admin");
    const sale = await createProduct({ name: "Sale", basePrice: 2000, discount: 60, finalPrice: 1 });
    assert.equal(sale.finalPrice, 800);
    const middle = await createProduct({ name: "Middle", basePrice: 900 });
    await createProduct({ name: "High", basePrice: 1000 });
    const list = async (sort) => (await send("get", `/products?sort=${sort}`)).body.data.products.map(({ name }) => name);
    assert.deepEqual(await list("price_asc"), ["Sale", "Middle", "High"]);
    assert.deepEqual(await list("price_desc"), ["High", "Middle", "Sale"]);

    // Changing only one of the two values, and never the result itself
    const patch = (product, body) => send("patch", `/products/${product._id}`, { user: admin, body });
    assert.equal((await patch(sale, { discount: 0, finalPrice: 5 })).body.data.finalPrice, 2000);
    assert.equal((await patch(middle, { basePrice: 1500 })).body.data.finalPrice, 1500);
    assert.equal((await patch(middle, { name: "Mid" })).body.data.finalPrice, 1500);
    assert.equal((await patch(middle, { basePrice: "x" })).status, 400);
    assert.deepEqual(await list("price_asc"), ["High", "Mid", "Sale"]);

    await Product.collection.updateMany({}, { $unset: { finalPrice: "" } });
    await Product.collection.updateOne({ name: "High" }, { $set: { discount: 33 } });
    await fillFinalPrices();
    assert.deepEqual((await Product.find().sort({ finalPrice: 1 })).map(({ finalPrice }) => finalPrice), [670, 1500, 2000]);
});

test("a bundle's products come in pages that don't overlap", async () => {
    const products = await Promise.all(Array.from({ length: 30 }, () => createProduct()));
    const rule = await BundleRule.create({
        title: "Pair", slug: "pair", minItems: 2, discountType: "percent", discountValue: 20, eligibleProductIds: products.map(({ _id }) => _id)
    });
    const [bundle] = (await send("get", "/bundles")).body.data.bundles;
    assert.deepEqual([bundle.products.length, bundle.productPages], [24, 2]);
    const second = (await send("get", `/bundles/${rule._id}/products?page=2`)).body.data;
    assert.equal(second.products.length, 6);
    assert.equal(new Set([...bundle.products, ...second.products].map(({ _id }) => _id)).size, 30);

    await BundleRule.updateOne({ _id: rule._id }, { isActive: false });
    assert.equal((await send("get", `/bundles/${rule._id}/products`)).status, 404);
});

test("the dashboard adds up orders by status", async () => {
    const admin = await createUser("admin");
    await createUser();
    const line = toLine(await createProduct());
    const empty = (await send("get", "/admin/dashboard", { user: admin })).body.data;
    assert.equal((await createProduct({ isDeleted: true })).isDeleted, true);
    assert.equal((await send("get", "/admin/dashboard", { user: admin })).body.data.stats.products, 1);
    assert.deepEqual(empty, { stats: { revenue: 0, customers: 1, products: 1, orders: { total: 0, pending: 0, processing: 0, delivered: 0, cancelled: 0 } }, recentOrders: [] });

    const ids = [];
    for (let i = 0; i < 4; i += 1) ids.push((await placeOrder([line], { customerInfo: { name: `Sam ${i}`, email: "sam@example.com", phone: "03001234567" } })).body.data._id);
    for (const [index, status] of ["Delivered", "Delivered", "Cancelled"].entries()) await send("patch", `/orders/${ids[index]}/status`, { user: admin, body: { status } });
    const { stats, recentOrders } = (await send("get", "/admin/dashboard", { user: admin })).body.data;
    assert.equal(stats.revenue, 2500);
    assert.deepEqual(stats.orders, { total: 4, pending: 1, processing: 0, delivered: 2, cancelled: 1 });
    assert.deepEqual([recentOrders.length, recentOrders[0].customerInfo.name], [4, "Sam 3"]);
});
