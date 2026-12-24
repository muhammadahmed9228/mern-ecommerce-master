import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

process.env.NODE_ENV = "development";
process.env.EMAIL_TEST_MODE = "true";
process.env.CORS_ORIGIN = "http://localhost";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.ACCESS_TOKEN_EXPIRY ||= "15m";
process.env.STORE_PLAN = "standard";

const { app } = await import("../../src/app.js");
const { User, WISHLIST_LIMIT } = await import("../../src/modules/auth/user.model.js");
const { Product } = await import("../../src/modules/products/product.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

const BASE = "/api/v1/wishlist";
let mongo;
let customer;

test.before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { dbName: "wishlist-e2e" });
});

test.after(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

test.beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Product.deleteMany({})]);
    await updateStoreSettings({ features: { wishlist: true } });
    customer = await User.create({ name: "Customer", email: "c@example.com", password: "customer-pass" });
});

const createProduct = (overrides = {}) => Product.create({
    name: "Product",
    slug: crypto.randomUUID(),
    description: "Test",
    basePrice: 1000,
    published: true,
    thumbnail: { url: "https://example.com/p.jpg", fileId: "f" },
    variants: [{ colorName: "Black", colorCode: "#000000", images: [], sizes: [{ size: "S", sku: crypto.randomUUID(), stock: 1 }] }],
    ...overrides
});

const send = async (method, path = "", body, user = customer) => {
    const csrf = await request(app).get("/api/v1/auth/csrf-token");
    const cookie = csrf.headers["set-cookie"].find((value) => value.startsWith("csrfToken=")).split(";", 1)[0];
    const call = request(app)[method](`${BASE}${path}`).set("Cookie", cookie).set("X-CSRF-Token", csrf.body.data.csrfToken);
    if (user) call.set("Authorization", `Bearer ${user.generateAccessToken()}`);
    return body === undefined ? call : call.send(body);
};

test("every wishlist endpoint returns 403 while the feature is off", async () => {
    await updateStoreSettings({ features: { wishlist: false } });
    const id = String((await createProduct())._id);

    assert.equal((await send("get")).status, 403);
    assert.equal((await send("post", "", { productId: id })).status, 403);
    assert.equal((await send("post", "/merge", { productIds: [id] })).status, 403);
    assert.equal((await send("delete", `/${id}`)).status, 403);
    assert.equal((await send("get", "", undefined, null)).status, 403);
});

test("the wishlist requires sign-in", async () => {
    assert.equal((await send("get", "", undefined, null)).status, 401);
    assert.equal((await send("post", "/merge", { productIds: [] }, null)).status, 401);
});

test("products can be added once, listed newest first, and removed", async () => {
    const [first, second] = [await createProduct({ name: "First" }), await createProduct({ name: "Second" })];

    for (const product of [first, second, first]) {
        assert.equal((await send("post", "", { productId: String(product._id) })).status, 200);
    }
    const listed = (await send("get")).body.data.products;
    assert.deepEqual(listed.map((product) => product.name), ["Second", "First"]);
    assert.equal(listed[0].basePrice, 1000);

    const removed = await send("delete", `/${first._id}`);
    assert.deepEqual(removed.body.data.productIds, [String(second._id)]);
    assert.equal((await send("delete", `/${first._id}`)).status, 200);
});

test("invalid and unavailable products are rejected", async () => {
    const draft = await createProduct({ published: false });
    assert.equal((await send("post", "", { productId: "nope" })).status, 400);
    assert.equal((await send("post", "", { productId: { $ne: null } })).status, 400);
    assert.equal((await send("post", "", {})).status, 400);
    assert.equal((await send("post", "", { productId: String(draft._id) })).status, 404);
    assert.equal((await send("delete", "/nope")).status, 400);
});

test("merge combines guest items without duplicates and skips stale ids", async () => {
    const [saved, fresh, deleted] = await Promise.all([createProduct(), createProduct(), createProduct({ isDeleted: true })]);
    await send("post", "", { productId: String(saved._id) });

    const merged = await send("post", "/merge", {
        productIds: [saved, fresh, fresh, deleted].map((product) => String(product._id)).concat("garbage")
    });
    assert.equal(merged.status, 200);
    assert.deepEqual(merged.body.data.productIds, [String(saved._id), String(fresh._id)]);
    assert.equal((await send("post", "/merge", { productIds: "x" })).status, 400);
});

test("wishlists are private, limited in size, and hide unpublished products", async () => {
    const product = await createProduct();
    await send("post", "", { productId: String(product._id) });

    const other = await User.create({ name: "Other", email: "o@example.com", password: "customer-pass" });
    assert.deepEqual((await send("get", "", undefined, other)).body.data.products, []);

    await Product.updateOne({ _id: product._id }, { published: false });
    assert.deepEqual((await send("get")).body.data.products, []);

    await User.updateOne({ _id: other._id }, {
        wishlist: Array.from({ length: WISHLIST_LIMIT }, () => new mongoose.Types.ObjectId())
    });
    const extra = await createProduct();
    assert.equal((await send("post", "", { productId: String(extra._id) }, other)).status, 400);
    assert.equal((await User.findById(other._id)).wishlist, undefined);
});
