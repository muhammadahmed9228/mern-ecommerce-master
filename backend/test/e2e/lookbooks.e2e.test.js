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
process.env.STORE_PLAN = "pro";

const { app } = await import("../../src/app.js");
const { imagekit } = await import("../../src/config/imagekit.js");
const { User } = await import("../../src/modules/auth/user.model.js");
const { Product } = await import("../../src/modules/products/product.model.js");
const { Lookbook } = await import("../../src/modules/lookbooks/lookbook.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

const IMAGE = "https://example.com/look.jpg";
let mongo;
let admin;
let customer;
let product;
let deletedFiles;

test.before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { dbName: "lookbooks-e2e" });
});

test.after(async () => {
    process.env.STORE_PLAN = "standard";
    await mongoose.disconnect();
    await mongo?.stop();
});

test.beforeEach(async (t) => {
    process.env.STORE_PLAN = "pro";
    deletedFiles = [];
    t.mock.method(imagekit, "deleteFile", async (fileId) => deletedFiles.push(fileId));
    await Promise.all([User.deleteMany({}), Product.deleteMany({}), Lookbook.deleteMany({})]);
    await updateStoreSettings({ features: { shoppableLookbook: true } });
    [admin, customer, product] = await Promise.all([
        User.create({ name: "Admin", email: "a@example.com", password: "admin-pass", role: "admin" }),
        User.create({ name: "Customer", email: "c@example.com", password: "customer-pass" }),
        createProduct()
    ]);
});

const createProduct = (overrides = {}) => Product.create({
    name: "Chair",
    slug: crypto.randomUUID(),
    description: "Test",
    basePrice: 1000,
    published: true,
    thumbnail: { url: "https://example.com/p.jpg", fileId: "f" },
    variants: [{ colorName: "Oak", colorCode: "#aa8855", images: [], sizes: [{ size: "S", sku: crypto.randomUUID(), stock: 1 }] }],
    ...overrides
});

const send = async (method, path = "", body, user = admin) => {
    const csrf = await request(app).get("/api/v1/auth/csrf-token");
    const cookie = csrf.headers["set-cookie"].find((value) => value.startsWith("csrfToken=")).split(";", 1)[0];
    const call = request(app)[method](`/api/v1/lookbooks${path}`).set("Cookie", cookie).set("X-CSRF-Token", csrf.body.data.csrfToken);
    if (user) call.set("Authorization", `Bearer ${user.generateAccessToken()}`);
    return body === undefined ? call : call.send(body);
};
const pin = (target = product, xPercent = 25.5, yPercent = 60) => ({ productId: String(target._id), xPercent, yPercent });
const look = (overrides = {}) => ({ title: "Autumn", imageUrl: IMAGE, imageFileId: "file-1", hotspots: [pin()], ...overrides });
const publicLookbooks = async () => (await send("get", "", undefined, null)).body.data.lookbooks;

test("every endpoint returns 403 while the feature is off or above the plan", async () => {
    const { _id } = (await send("post", "", look())).body.data;
    const expectBlocked = async () => {
        assert.equal((await send("get", "", undefined, null)).status, 403);
        assert.equal((await send("get", "/admin")).status, 403);
        assert.equal((await send("post", "", look())).status, 403);
        assert.equal((await send("patch", `/${_id}`, { title: "x" })).status, 403);
        assert.equal((await send("delete", `/${_id}`)).status, 403);
    };

    await updateStoreSettings({ features: { shoppableLookbook: false } });
    await expectBlocked();
    await updateStoreSettings({ features: { shoppableLookbook: true } });
    process.env.STORE_PLAN = "standard";
    await expectBlocked();
    assert.equal(await Lookbook.countDocuments(), 1);
});

test("only admins can manage lookbooks", async () => {
    for (const [user, status] of [[null, 401], [customer, 403]]) {
        assert.equal((await send("get", "/admin", undefined, user)).status, status);
        assert.equal((await send("post", "", look(), user)).status, status);
    }
});

test("the storefront gets active lookbooks in order, with product details", async () => {
    await send("post", "", look({ title: "Second", sortOrder: 2 }));
    await send("post", "", look({ title: "First", sortOrder: 1 }));
    await send("post", "", look({ title: "Hidden", isActive: false }));

    const lookbooks = await publicLookbooks();
    assert.deepEqual(lookbooks.map((lookbook) => lookbook.title), ["First", "Second"]);
    assert.equal(lookbooks[0].imageFileId, undefined);

    const [hotspot] = lookbooks[0].hotspots;
    assert.deepEqual([hotspot.xPercent, hotspot.yPercent], [25.5, 60]);
    assert.equal(hotspot.product.basePrice, 1000);
    assert.equal(hotspot.product.variants[0].sizes[0].stock, 1);
    assert.equal((await send("get", "/admin")).body.data.lookbooks.length, 3);
});

test("pins for unavailable products are hidden, but stay editable", async () => {
    const { _id } = (await send("post", "", look())).body.data;
    await Product.updateOne({ _id: product._id }, { published: false, isDeleted: true });

    assert.deepEqual((await publicLookbooks())[0].hotspots, []);
    const updated = await send("patch", `/${_id}`, { hotspots: [pin(product, 10, 10)] });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.hotspots[0].product.isDeleted, true);
    assert.equal((await send("post", "", look())).status, 400);
});

test("invalid lookbooks are rejected", async () => {
    const invalid = [
        { title: " " }, { title: { $ne: null } }, { imageUrl: "" }, { imageUrl: "javascript:alert(1)" },
        { isActive: "yes" }, { sortOrder: 1.5 }, { hotspots: "x" }, { hotspots: [null] },
        { hotspots: [pin(product, 101)] }, { hotspots: [pin(product, 5, -1)] }, { hotspots: [pin(product, "5")] },
        { hotspots: [{ ...pin(), productId: "nope" }] },
        { hotspots: [pin({ _id: new mongoose.Types.ObjectId() })] },
        { hotspots: Array.from({ length: 21 }, () => pin()) }
    ];
    for (const overrides of invalid) {
        assert.equal((await send("post", "", look(overrides))).status, 400, JSON.stringify(overrides));
    }
    assert.equal((await send("patch", "/nope", { title: "x" })).status, 404);
});

test("replacing or deleting an image cleans up its file", async () => {
    const { _id } = (await send("post", "", look())).body.data;

    await send("patch", `/${_id}`, { title: "Renamed", imageFileId: "ignored" });
    assert.deepEqual(deletedFiles, []);

    await send("patch", `/${_id}`, { imageUrl: "https://example.com/new.jpg", imageFileId: "file-2" });
    assert.deepEqual(deletedFiles, ["file-1"]);

    assert.equal((await send("delete", `/${_id}`)).status, 200);
    assert.deepEqual(deletedFiles, ["file-1", "file-2"]);
    assert.equal(await Lookbook.countDocuments(), 0);
});
