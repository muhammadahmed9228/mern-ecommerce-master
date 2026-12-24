import assert from "node:assert/strict";
import test from "node:test";
import { Resend } from "resend";
import { createProduct, createUser, getStock, placeOrder, Product, send, toLine, useDatabase } from "./helpers.js";

const { Order } = await import("../../src/modules/orders/order.model.js");
const { Coupon } = await import("../../src/modules/coupons/coupon.model.js");
const { BundleRule } = await import("../../src/modules/bundles/bundleRule.model.js");

useDatabase("order-accuracy");

const sizeOf = (product) => product.variants[0].sizes[0];

test("an order goes through only at the total the customer saw", async () => {
    const product = await createProduct();
    const line = toLine(product, 2);
    const shown = 2250; // 2 x 1000 and 250 for delivery

    await Product.updateOne({ _id: product._id }, { basePrice: 1200, discount: 10 });
    const refused = await placeOrder([line], { expectedTotal: shown });
    assert.equal(refused.status, 409);
    assert.match(refused.body.message, /Rs\. 2,410/);
    const [{ total, cartAmount, items }] = refused.body.errors;
    assert.deepEqual([total, cartAmount], [2410, 2160]);
    assert.deepEqual(items, [{ productId: String(product._id), sku: line.sku, basePrice: 1200, priceVariation: 0, discount: 10 }]);
    assert.equal(await getStock(product), 10);
    assert.equal(await Order.countDocuments(), 0);

    assert.equal((await placeOrder([line], { expectedTotal: "2410" })).status, 400);
    const accepted = await placeOrder([line], { expectedTotal: total });
    assert.equal(accepted.status, 201);
    assert.equal(accepted.body.data.pricing.total, total);
});

test("a coupon or bundle that changed is caught too, with the new offer in the answer", async () => {
    const products = await Promise.all([createProduct(), createProduct()]);
    const rule = await BundleRule.create({ title: "Pair", slug: "pair", minItems: 2, discountType: "percent", discountValue: 20, eligibleProductIds: products.map(({ _id }) => _id) });
    await Coupon.create({ code: "TENOFF", discountType: "percentage", discountValue: 10, expiryDate: new Date(Date.now() + 1e8), isActive: true });
    const lines = products.map((product) => toLine(product, 1, { bundle: { ruleId: String(rule._id), groupId: "g1" } }));
    const order = (expectedTotal) => placeOrder(lines, { couponCode: "tenoff", expectedTotal });

    await BundleRule.updateOne({ _id: rule._id }, { discountValue: 10 });
    const refused = await order(1690); // 1600 after the old bundle price, 10% off, 250 delivery
    assert.equal(refused.status, 409);
    assert.deepEqual(refused.body.errors[0].items[0].bundle, { groupId: "g1", discountType: "percent", discountValue: 10 });
    assert.equal((await order(refused.body.errors[0].total)).status, 201);
});

test("if the order can't be saved, no stock is taken", async (t) => {
    const products = await Promise.all([createProduct(), createProduct()]);
    t.mock.method(console, "error", () => {});
    t.mock.method(Order, "create", async () => { throw new Error("disk full"); });
    assert.equal((await placeOrder(products.map((product) => toLine(product, 3)))).status, 500);
    for (const product of products) {
        const { soldCount, variants } = await Product.findById(product._id);
        assert.deepEqual([soldCount, variants[0].sizes[0].stock], [0, 10]);
    }
});

test("several customers can't buy the same last units, and part of an order is never kept", async () => {
    const [scarce, plenty] = [await createProduct({ stock: 3 }), await createProduct({ stock: 50 })];
    const responses = await Promise.all(Array.from({ length: 6 }, () => placeOrder([toLine(plenty), toLine(scarce)])));
    assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 201, 201, 400, 400, 400]);
    assert.equal(await getStock(scarce), 0);
    assert.equal(await getStock(plenty), 47);
});

test("the same request sent twice at once gives one order to both", async () => {
    const product = await createProduct({ stock: 1 });
    const responses = await Promise.all([1, 2].map(() => placeOrder([toLine(product)], { idempotencyKey: "double-click" })));
    assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 201]);
    assert.equal(responses[0].body.data.orderNumber, responses[1].body.data.orderNumber);
});

test("bad details are refused before any stock is taken", async () => {
    const product = await createProduct();
    const line = toLine(product);
    const address = { address: "1 Road", city: "Lahore" };
    for (const change of [
        { paymentMethod: "CARD" }, { couponCode: { $ne: "" } }, { idempotencyKey: 5 }, { expectedTotal: -1 },
        { customerInfo: { name: "Sam", email: "sam@example.com", phone: "call me" } },
        { customerInfo: { name: { a: 1 }, email: "sam@example.com", phone: "03001234567" } },
        { shippingInfo: { ...address, address: "x".repeat(301) } }, { shippingInfo: { ...address, notes: "x".repeat(501) } },
        { shippingInfo: undefined }, { billingInfo: { address: "1 Road" } }
    ]) {
        assert.equal((await placeOrder([line], change)).status, 400, JSON.stringify(change).slice(0, 80));
    }
    for (const change of [{ productId: { $ne: null } }, { sku: "" }, { color: 1 }]) {
        assert.equal((await placeOrder([{ ...line, ...change }])).status, 400, JSON.stringify(change));
    }
    assert.equal(await getStock(product), 10);
});

test("the photo on an order is always one of the product's own", async () => {
    const product = await createProduct();
    const order = await placeOrder([toLine(product, 1, { image: "https://evil.example/x.png" })]);
    assert.equal(order.body.data.items[0].image, product.thumbnail.url);
});

test("the bank transfer discount comes from the settings and is saved on the order", async () => {
    const admin = await createUser("admin");
    const line = toLine(await createProduct());
    const total = async (paymentMethod) => (await placeOrder([line], { paymentMethod })).body.data.pricing;

    assert.deepEqual([(await total("BANK_TRANSFER")).total, (await total("COD")).total], [1150, 1250]);
    assert.equal((await send("patch", "/settings", { user: admin, body: { bankTransferDiscount: -1 } })).status, 400);
    const saved = await send("patch", "/settings", { user: admin, body: { bankTransferDiscount: 40 } });
    assert.equal(saved.body.data.bankTransferDiscount, 40);
    const pricing = await total("BANK_TRANSFER");
    assert.deepEqual([pricing.total, pricing.bankTransferDiscount, pricing.discount], [1210, 40, 40]);
});

test("measurement names with a dot are kept, and missing ones stop the order", async () => {
    const product = await createProduct({ customSizing: { enabled: true, surcharge: 0, requiredMeasurements: ["Sleeve (approx.)", "Chest"] } });
    const order = (customMeasurements) => placeOrder([toLine(product, 1, { size: "CUSTOM", sku: "CUSTOM-OAK", customMeasurements })]);

    const measurements = [{ name: "Sleeve (approx.)", value: "24" }, { name: "Chest", value: "40" }];
    const placed = await order([...measurements, { name: "Extra", value: "1" }, null]);
    assert.equal(placed.status, 201);
    assert.deepEqual((await Order.findById(placed.body.data._id).lean()).items[0].customMeasurements, measurements);

    assert.equal((await order(measurements.slice(1))).status, 400);
    assert.equal((await order([measurements[0], { name: "Chest", value: "x".repeat(41) }])).status, 400);
    assert.equal((await order({ Chest: "40" })).status, 400);
});

test("orders from before measurements were a list can still be read and updated", async () => {
    const admin = await createUser("admin");
    const { _id } = (await placeOrder([toLine(await createProduct())])).body.data;
    await Order.collection.updateOne({ orderNumber: { $exists: true } }, { $set: { "items.0.customMeasurements": { Chest: "40" } } });
    const updated = await send("patch", `/orders/${_id}/status`, { user: admin, body: { status: "Confirmed" } });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.body.data.items[0].customMeasurements, { Chest: "40" });
});

test("a cart of 100 lines and a product with many photos fit in a request", async () => {
    const product = await createProduct({ stock: 1000 });
    const lines = Array.from({ length: 100 }, () => toLine(product, 1, { image: `https://example.com/${"x".repeat(200)}` }));
    assert.equal((await placeOrder(lines)).status, 201);
    const description = "x".repeat(30000);
    const admin = await createUser("admin");
    assert.equal((await send("patch", `/products/${product._id}`, { user: admin, body: { description } })).status, 200);
    assert.equal((await send("patch", "/settings", { user: admin, body: { storeName: description } })).status, 413);
});

test("an order can be cancelled after its color or size was renamed", async () => {
    const admin = await createUser("admin");
    const [recolored, resized] = await Promise.all([createProduct({ name: "Chair" }), createProduct({ name: "Mug" })]);
    const { _id } = (await placeOrder([toLine(recolored, 2), toLine(resized, 2)])).body.data;
    await Product.updateOne({ _id: recolored._id }, { "variants.0.colorName": "Dark oak" });
    await Product.updateOne({ _id: resized._id }, { "variants.0.sizes.0.sku": "NEW-SKU" });

    const response = await send("patch", `/orders/${_id}/status`, { user: admin, body: { status: "Cancelled" } });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data.stockNotReturned, ["Mug (Oak, M)"]);
    assert.deepEqual([await getStock(recolored), await getStock(resized)], [10, 8]);
    assert.equal((await Product.findById(resized._id)).soldCount, 0);
});

test("only cancelled orders can be deleted", async () => {
    const admin = await createUser("admin");
    const product = await createProduct();
    const { _id } = (await placeOrder([toLine(product)])).body.data;
    const remove = async () => (await send("delete", `/orders/${_id}`, { user: admin })).status;
    assert.equal(await remove(), 409);
    assert.ok(await Order.exists({ _id }));
    await send("patch", `/orders/${_id}/status`, { user: admin, body: { status: "Cancelled" } });
    assert.equal(await remove(), 200);
    assert.equal(await getStock(product), 10);
    assert.equal(await remove(), 404);
});

test("saving a product keeps units sold meanwhile, unless the admin typed a new number", async () => {
    const admin = await createUser("admin");
    const product = await createProduct();
    const [variant] = JSON.parse(JSON.stringify(product.variants));
    const save = (stock, expectedStock, extra = []) => send("patch", `/products/${product._id}`, {
        user: admin,
        body: { name: "Renamed", variants: [{ ...variant, sizes: [{ ...variant.sizes[0], stock, expectedStock }, ...extra] }] }
    });
    await placeOrder([toLine(product, 3)]);

    assert.equal((await save(10, 10)).status, 200); // Loaded 10, not touched
    assert.equal(await getStock(product), 7);
    assert.equal((await save(10, undefined)).status, 200); // A client that doesn't say what it loaded
    assert.equal(await getStock(product), 7);

    const conflict = await save(20, 10);
    assert.equal(conflict.status, 409);
    assert.deepEqual(conflict.body.errors, [{ sizeId: String(sizeOf(product)._id), stock: 7 }]);
    assert.equal(await getStock(product), 7);

    const saved = await save(20, 7, [{ size: "L", sku: "", stock: 4 }]);
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.data.variants[0].sizes.map(({ stock }) => stock), [20, 4]);
});

test("saving a product while orders come in loses none of them", async () => {
    const admin = await createUser("admin");
    const product = await createProduct({ stock: 30 });
    const variants = JSON.parse(JSON.stringify(product.variants));
    const results = await Promise.all([
        ...Array.from({ length: 5 }, () => placeOrder([toLine(product)])),
        ...Array.from({ length: 5 }, () => send("patch", `/products/${product._id}`, { user: admin, body: { variants } }))
    ]);
    assert.deepEqual([...new Set(results.map(({ status }) => status))].sort(), [200, 201]);
    assert.equal(await getStock(product), 25);
});

test("unit prices are rounded, so the lines add up to the subtotal and the total", async () => {
    const product = await createProduct({ basePrice: 999, discount: 33 }); // 669.33 instead of 669.3299999
    const { items, pricing } = (await placeOrder([toLine(product, 3)], { expectedTotal: 2257.99 })).body.data;
    assert.equal(items[0].unitPrice, 669.33);
    assert.deepEqual([pricing.subtotal, pricing.total], [2007.99, 2257.99]);
});

test("the status email is sent only when the status changes", async (t) => {
    const admin = await createUser("admin");
    const { _id } = (await placeOrder([toLine(await createProduct())])).body.data;
    const savedKey = process.env.RESEND_API_KEY;
    Object.assign(process.env, { EMAIL_TEST_MODE: "false", RESEND_API_KEY: "re_test" });
    t.after(() => {
        process.env.EMAIL_TEST_MODE = "true";
        if (savedKey === undefined) delete process.env.RESEND_API_KEY;
        else process.env.RESEND_API_KEY = savedKey;
    });
    const log = t.mock.method(console, "log", () => {});
    const emails = t.mock.method(Object.getPrototypeOf(new Resend("re_test").emails), "send", async () => ({ data: { id: "1" }, error: null }));
    const setStatus = async (status) => {
        assert.equal((await send("patch", `/orders/${_id}/status`, { user: admin, body: { status } })).status, 200);
        return emails.mock.callCount();
    };
    assert.equal(await setStatus("Pending"), 0);
    assert.equal(await setStatus("Shipped"), 1);
    assert.equal(await setStatus("Shipped"), 1);
    assert.equal(await setStatus("Cancelled"), 2);
    assert.equal(await setStatus("Cancelled"), 2);
    assert.match(log.mock.calls[0].arguments[0], /s\*\*\*@example\.com/);
});

test("coupons and order filters use the store's day", async (t) => {
    process.env.STORE_TIMEZONE = "America/New_York";
    t.after(() => { delete process.env.STORE_TIMEZONE; });
    const admin = await createUser("admin");
    const coupon = { code: "NEWYORK", discountType: "fixed", discountValue: 5, expiryDate: "2099-12-25" };
    assert.equal((await send("post", "/coupons", { user: admin, body: coupon })).status, 201);
    const [saved] = (await send("get", "/coupons", { user: admin })).body.data;
    assert.deepEqual([saved.expiryDate, saved.expiryDay], ["2099-12-26T04:59:59.999Z", "2099-12-25"]);

    const { _id } = (await placeOrder([toLine(await createProduct())])).body.data;
    await Order.collection.updateOne({}, { $set: { createdAt: new Date("2026-11-02T04:30:00Z") } }); // 1 November, 23:30
    const find = async (day) => (await send("get", `/orders?dateRange=custom&dateFrom=${day}&dateTo=${day}`, { user: admin })).body.data.orders.map((order) => order._id);
    assert.deepEqual([await find("2026-11-01"), await find("2026-11-02")], [[_id], []]);
});
