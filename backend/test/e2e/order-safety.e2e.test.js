import assert from "node:assert/strict";
import test from "node:test";
import request from "supertest";
import { Order } from "../../src/modules/orders/order.model.js";
import { app, createProduct, createUser, getStock, placeOrder, Product, send, toLine, useDatabase } from "./helpers.js";

useDatabase("order-safety");

test("drafts and deleted products can't be ordered", async () => {
    for (const hidden of [{ published: false }, { isDeleted: true }]) {
        const product = await createProduct(hidden);
        const response = await placeOrder([toLine(product)]);
        assert.equal(response.status, 404);
        assert.equal(await getStock(product), 10);
    }
    assert.equal(await Order.countDocuments(), 0);
});

test("only admins can open a draft, and nobody a deleted product", async () => {
    const [admin, customer] = [await createUser("admin"), await createUser()];
    const live = await createProduct();
    const draft = await createProduct({ published: false });
    const deleted = await createProduct({ isDeleted: true });
    const status = async (path, user) => (await send("get", path, { user })).status;

    assert.equal(await status(`/products/${live._id}`), 200);
    assert.equal(await status(`/products/${draft._id}`), 404);
    assert.equal(await status(`/products/${deleted._id}`), 404);
    assert.equal(await status(`/products/admin/${draft._id}`), 401);
    assert.equal(await status(`/products/admin/${draft._id}`, customer), 403);
    assert.equal(await status(`/products/admin/${draft._id}`, admin), 200);
    assert.equal(await status(`/products/admin/${deleted._id}`, admin), 404);
});

test("the size on an order comes from the SKU, not from the customer", async () => {
    const product = await createProduct();
    const response = await placeOrder([toLine(product, 1, { size: "<b>XL</b>" })]);
    assert.equal(response.status, 201);
    assert.equal(response.body.data.items[0].size, "M");
});

test("the name's length and the email address are checked", async () => {
    const line = toLine(await createProduct());
    const order = async (customer) => (await placeOrder([line], {
        customerInfo: { name: "Sam Lee", email: "sam@example.com", phone: "03001234567", ...customer }
    })).status;
    assert.equal(await order({ name: "x".repeat(101) }), 400);
    assert.equal(await order({ email: "03001234567" }), 400);
    assert.equal(await order({ email: "a@example.com,b@example.com" }), 400);
    assert.equal(await order({}), 201);
});

test("customers never receive the store's internal notes", async () => {
    const [admin, customer] = [await createUser("admin"), await createUser()];
    const product = await createProduct();
    const body = (await placeOrder([toLine(product)], { idempotencyKey: "key-1" })).body.data;
    await Order.updateOne({ _id: body._id }, { $set: { userRef: customer._id, "fulfillment.internalNotes": "secret note", "fulfillment.courier": "TCS" } });

    const mine = await send("get", "/orders/my-orders", { user: customer });
    const one = await send("get", `/orders/${body._id}`, { user: customer });
    const retried = await placeOrder([toLine(product)], { idempotencyKey: "key-1" });
    for (const response of [mine, one, retried]) {
        assert.equal(response.status, 200);
        assert.doesNotMatch(response.text, /secret note|internalNotes|idempotencyKey/);
        assert.match(response.text, /TCS/);
    }
    const asAdmin = await send("get", `/orders/${body._id}`, { user: admin });
    assert.equal(asAdmin.body.data.fulfillment.internalNotes, "secret note");
});

test("one network can place 30 orders in 15 minutes", async () => {
    for (let i = 0; i < 30; i += 1) assert.equal((await placeOrder([])).status, 400);
    assert.equal((await placeOrder([])).status, 429);
});

test("errors have a fitting status and never show internal details", async (t) => {
    const admin = await createUser("admin");
    const product = await createProduct();
    const other = await createProduct();

    const invalidId = await send("get", "/products/not-an-id");
    assert.deepEqual([invalidId.status, invalidId.body.message], [400, "Invalid id"]);

    const duplicate = await send("patch", `/products/${product._id}`, { user: admin, body: { slug: other.slug } });
    assert.deepEqual([duplicate.status, duplicate.body.message], [409, "This slug is already in use"]);

    const origin = await request(app).get("/api/v1/products").set("Origin", "https://evil.example");
    assert.equal(origin.status, 403);

    const upload = (name, size) => send("post", "/uploads/images", {
        user: admin, prepare: (call) => call.attach("image", Buffer.alloc(size), name)
    });
    assert.equal((await upload("a.txt", 10)).status, 400);
    assert.equal((await upload("a.png", 6 * 1024 * 1024)).status, 400);

    t.mock.method(console, "error", () => {});
    t.mock.method(Product, "findOne", () => { throw new Error("connect ECONNREFUSED db.internal:27017"); });
    process.env.NODE_ENV = "production";
    try {
        const failure = await request(app).get(`/api/v1/products/${product._id}`).set("Origin", "http://localhost");
        assert.equal(failure.status, 500);
        assert.doesNotMatch(failure.text, /ECONNREFUSED|db\.internal|stack/);
    } finally {
        process.env.NODE_ENV = "development";
    }
});
