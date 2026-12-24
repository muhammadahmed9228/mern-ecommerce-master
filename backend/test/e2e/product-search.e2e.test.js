import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

process.env.NODE_ENV = "development";
process.env.CORS_ORIGIN = "http://localhost";

const { app } = await import("../../src/app.js");
const { Product } = await import("../../src/modules/products/product.model.js");
const { Collection } = await import("../../src/modules/collections/collection.model.js");

let mongo;

test.before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { dbName: "search-e2e" });
    const summer = await Collection.create({ name: "Summer", slug: "summer" });
    const make = (name, extra = {}) => ({
        name,
        slug: name.toLowerCase().replace(/\W+/g, "-"),
        description: "Test",
        basePrice: 1000,
        published: true,
        thumbnail: { url: "https://example.com/p.jpg", fileId: "f" },
        ...extra
    });
    await Product.insertMany([
        make("Blue Linen Shirt", { discount: 15, collectionRef: summer._id, soldCount: 5 }),
        make("Linen Trousers (Wide)", { soldCount: 9 }),
        make("Linen Draft", { published: false }),
        make("Linen Deleted", { isDeleted: true }),
        ...Array.from({ length: 15 }, (_, index) => make(`Mug ${index}`))
    ]);
});

test.after(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

const search = (params) => request(app).get("/api/v1/products/search").query(params);
const titles = (response) => response.body.data.products.map((product) => product.title);

test("search returns only available products, bestsellers first, in the compact shape", async () => {
    const response = await search({ q: "LINEN" });
    assert.equal(response.status, 200);
    assert.deepEqual(titles(response), ["Linen Trousers (Wide)", "Blue Linen Shirt"]);

    const { _id, ...shirt } = response.body.data.products[1];
    assert.ok(_id);
    assert.deepEqual(shirt, {
        title: "Blue Linen Shirt",
        slug: "blue-linen-shirt",
        price: 850,
        compareAtPrice: 1000,
        discount: 15,
        thumbnail: "https://example.com/p.jpg",
        collection: { name: "Summer", slug: "summer" },
        category: null
    });
    assert.equal(response.body.data.products[0].compareAtPrice, null);
});

test("words match in any order and regex characters are literal", async () => {
    assert.deepEqual(titles(await search({ q: "shirt blue" })), ["Blue Linen Shirt"]);
    assert.deepEqual(titles(await search({ q: "(wide" })), ["Linen Trousers (Wide)"]);
    assert.deepEqual(titles(await search({ q: ".*" })), []);
});

test("empty and malformed input is safe, and the limit is capped", async () => {
    for (const query of [{}, { q: "   " }, { "q[$ne]": "x" }, { q: ["a", "b"] }]) {
        const response = await search(query);
        assert.equal(response.status, 200);
        assert.deepEqual(titles(response), []);
    }
    assert.equal(titles(await search({ q: "mug" })).length, 6);
    assert.equal(titles(await search({ q: "mug", limit: 2 })).length, 2);
    assert.equal(titles(await search({ q: "mug", limit: 9999 })).length, 12);
});

test("the products page uses the same matching and can filter by ids", async () => {
    const listed = await request(app).get("/api/v1/products").query({ search: "(wide" });
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.body.data.products.map((product) => product.name), ["Linen Trousers (Wide)"]);

    const [mug, draft] = await Promise.all([Product.findOne({ name: "Mug 3" }), Product.findOne({ name: "Linen Draft" })]);
    const byIds = await request(app).get("/api/v1/products").query({ ids: `${mug._id},${draft._id},bad` });
    assert.deepEqual(byIds.body.data.products.map((product) => product.name), ["Mug 3"]);
});
