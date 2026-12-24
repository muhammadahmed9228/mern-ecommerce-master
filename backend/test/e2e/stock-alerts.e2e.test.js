import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { createProduct, createUser, placeOrder, Product, send, toLine, useDatabase } from "./helpers.js";

const { StockAlert } = await import("../../src/modules/stockAlerts/stockAlert.model.js");
const { notifyBackInStock } = await import("../../src/modules/stockAlerts/stockAlert.service.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("stock-alerts-e2e");

let admin;
let product;
let emails;
let isResendUp;
test.beforeEach(async (t) => {
    [admin, product] = await Promise.all([createUser("admin"), createProduct({ name: "Oak <Chair>", stock: 0 })]);
    // Real email code against a fake Resend API
    emails = [];
    isResendUp = true;
    process.env.EMAIL_TEST_MODE = "false";
    process.env.RESEND_API_KEY = "re_test";
    t.mock.method(globalThis, "fetch", async (url, options) => {
        if (!isResendUp) return Response.json({ name: "application_error", message: "down" }, { status: 500 });
        emails.push(JSON.parse(options.body));
        return Response.json({ id: "email-id" });
    });
});
test.afterEach(() => {
    process.env.EMAIL_TEST_MODE = "true";
});

const skuOf = (item) => item.variants[0].sizes[0].sku;
const subscribe = (overrides = {}) => send("post", "/stock-alerts", {
    body: { productId: String(product._id), variantKey: skuOf(product), email: "sam@example.com", ...overrides }
});
const setStock = (stock) => send("patch", `/products/${product._id}/stock`, {
    body: { variantId: String(product.variants[0]._id), sizeId: String(product.variants[0].sizes[0]._id), stock }, user: admin
});
// Emails go out after the response, so give them a moment
const settle = async (count) => {
    for (let i = 0; i < 100 && (await StockAlert.countDocuments({ notified: true })) < count; i += 1) await wait(20);
    await wait(100);
};

test("alerts return 403 while the feature is off, and none are sent", async () => {
    await subscribe();
    await updateStoreSettings({ features: { stockAlerts: false } });
    assert.equal((await subscribe({ email: "b@example.com" })).status, 403);
    await setStock(5);
    await wait(150);
    assert.equal(emails.length, 0);
    assert.equal(await StockAlert.countDocuments({ notified: false }), 1);
});

test("repeat requests are saved once per size and email", async () => {
    const responses = await Promise.all([subscribe(), subscribe({ email: "SAM@example.com " }), subscribe({ phone: "0300 1234567" })]);
    assert.deepEqual(responses.map((response) => response.status), [201, 201, 201]);
    await subscribe({ email: "b@example.com" });
    assert.equal(await StockAlert.countDocuments(), 2);
});

test("invalid requests and items in stock are refused", async () => {
    const available = await createProduct();
    const draft = await createProduct({ stock: 0, published: false });
    for (const [overrides, status] of [
        [{ email: "nope" }, 400], [{ email: { $ne: null } }, 400], [{ phone: "abc" }, 400], [{ productId: "x" }, 400], [{ variantKey: { $ne: 1 } }, 400],
        [{ variantKey: "unknown" }, 404], [{ productId: String(draft._id), variantKey: skuOf(draft) }, 404],
        [{ productId: String(available._id), variantKey: skuOf(available) }, 400]
    ]) {
        assert.equal((await subscribe(overrides)).status, status, JSON.stringify(overrides));
    }
});

test("subscribers are emailed once when stock returns", async () => {
    await subscribe();
    await subscribe({ email: "b@example.com" });
    await Promise.all([setStock(3), setStock(3)]);
    await settle(2);
    assert.deepEqual(emails.map((email) => email.to).flat().sort(), ["b@example.com", "sam@example.com"]);
    assert.match(emails[0].html, new RegExp(`http://localhost/products/${product._id}`));
    assert.match(emails[0].html, /Oak &lt;Chair&gt;/);
    assert.ok((await StockAlert.findOne()).notifiedAt);

    await setStock(0);
    await setStock(9);
    await settle(2);
    assert.equal(emails.length, 2);

    await setStock(0); // Asking again after being notified works
    assert.equal((await subscribe()).status, 201);
    await setStock(1);
    await settle(3);
    assert.equal(emails.length, 3);
});

test("only the size that came back triggers its alerts, from the product form too", async () => {
    const [variant] = product.toObject().variants;
    const sizes = [...variant.sizes, { size: "L", sku: "OTHER-L", stock: 0 }];
    await Product.updateOne({ _id: product._id }, { "variants.0.sizes": sizes });
    await subscribe();
    await subscribe({ variantKey: "OTHER-L", email: "large@example.com" });

    sizes[1] = { ...sizes[1], stock: 4, expectedStock: 0 };
    const updated = await send("patch", `/products/${product._id}`, { body: { variants: [{ ...variant, sizes }] }, user: admin });
    assert.equal(updated.status, 200, updated.body.message);
    await settle(1);
    assert.deepEqual(emails.map((email) => email.to).flat(), ["large@example.com"]);
});

test("a cancelled order's returned stock triggers alerts", async () => {
    await Product.updateOne({ _id: product._id }, { "variants.0.sizes.0.stock": 1 });
    process.env.EMAIL_TEST_MODE = "true";
    const order = await placeOrder([toLine(product)]);
    assert.equal(order.status, 201);
    process.env.EMAIL_TEST_MODE = "false";
    await subscribe({ email: "waiting@example.com" });
    await send("patch", `/orders/${order.body.data._id}/status`, { body: { status: "Cancelled" }, user: admin });
    await settle(1);
    assert.ok(emails.some((email) => [email.to].flat().includes("waiting@example.com") && /back in stock/.test(email.subject)));
});

test("alerts that couldn't be sent, or for a hidden product, stay pending", async () => {
    await subscribe();
    isResendUp = false;
    await Product.updateOne({ _id: product._id }, { "variants.0.sizes.0.stock": 1 });
    await notifyBackInStock(product._id);
    assert.equal(await StockAlert.countDocuments({ notified: false }), 1);

    isResendUp = true;
    await Product.updateOne({ _id: product._id }, { published: false });
    await notifyBackInStock(product._id);
    assert.equal(emails.length, 0);

    await send("patch", `/products/${product._id}/toggle-status`, { body: {}, user: admin });
    await settle(1);
    assert.equal(emails.length, 1);
});
