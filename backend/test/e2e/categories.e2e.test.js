import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { createProduct, createUser, Product, send, useDatabase } from "./helpers.js";

useDatabase("categories-e2e");

let admin;
test.beforeEach(async () => {
    admin = await createUser("admin");
});

const create = async (body) => {
    const response = await send("post", "/categories", { body, user: admin });
    assert.equal(response.status, 201, response.body.message);
    return response.body.data;
};
const names = (response) => response.body.data.products.map((product) => product.name || product.title).sort();

test("only admins can manage categories, and slugs are unique", async () => {
    const customer = await createUser();
    assert.equal((await send("post", "/categories", { body: { name: "Chairs" } })).status, 401);
    assert.equal((await send("post", "/categories", { body: { name: "Chairs" }, user: customer })).status, 403);
    assert.equal((await send("get", "/categories/admin", { user: customer })).status, 403);

    assert.equal((await create({ name: "Dining Chairs" })).slug, "dining-chairs");
    assert.equal((await send("post", "/categories", { body: { name: "Dining chairs" }, user: admin })).status, 409);
    for (const body of [{}, { name: " " }, { name: "!!" }, { name: "Admin" }, { name: "A", parent: "x" }, { name: "A", isActive: "no" }, { name: "A", imageUrl: "javascript:1" }]) {
        assert.equal((await send("post", "/categories", { body, user: admin })).status, 400, JSON.stringify(body));
    }
});

test("the public list is nested, ordered, and hides inactive branches", async () => {
    const furniture = await create({ name: "Furniture" });
    const lighting = await create({ name: "Lighting" });
    await create({ name: "Chairs", parent: furniture._id });
    const hidden = await create({ name: "Hidden", isActive: false });
    await create({ name: "Under hidden", parent: hidden._id });

    assert.equal((await send("patch", "/categories/reorder", { body: { ids: [lighting._id, furniture._id] }, user: admin })).status, 200);
    const tree = (await send("get", "/categories?tree=true")).body.data.categories;
    assert.deepEqual(tree.map((category) => category.name), ["Lighting", "Furniture"]);
    assert.deepEqual(tree[1].children.map((category) => category.name), ["Chairs"]);

    assert.equal((await send("get", "/categories")).body.data.categories.length, 3);
    assert.equal((await send("get", "/categories/admin", { user: admin })).body.data.categories.length, 5);
    assert.equal((await send("get", "/categories/chairs")).body.data.parent.name, "Furniture");
    assert.equal((await send("get", "/categories/hidden")).status, 404);
    assert.equal((await send("get", "/categories/under-hidden")).status, 404);
});

test("a category can't be moved under itself or its own subcategory", async () => {
    const parent = await create({ name: "Parent" });
    const child = await create({ name: "Child", parent: parent._id });
    const move = (target) => send("patch", `/categories/${parent._id}`, { body: { parent: target }, user: admin });
    assert.equal((await move(parent._id)).status, 400);
    assert.equal((await move(child._id)).status, 400);
    assert.equal((await send("patch", `/categories/${child._id}`, { body: { parent: null }, user: admin })).status, 200);
});

test("products and search filter by category slug or id, including subcategories", async () => {
    const furniture = await create({ name: "Furniture" });
    const chairs = await create({ name: "Chairs", parent: furniture._id });
    await createProduct({ name: "Oak Table", category: furniture._id });
    await createProduct({ name: "Oak Chair", category: chairs._id });
    await createProduct({ name: "Oak Lamp" });

    assert.deepEqual(names(await send("get", "/products?category=furniture")), ["Oak Chair", "Oak Table"]);
    assert.deepEqual(names(await send("get", `/products?category=${chairs._id}`)), ["Oak Chair"]);
    assert.deepEqual(names(await send("get", "/products?category=unassigned")), ["Oak Lamp"]);
    assert.deepEqual(names(await send("get", "/products?category=nope")), []);
    assert.equal((await send("get", "/products")).body.data.total, 3);

    const found = await send("get", "/products/search?q=oak&category=chairs");
    assert.deepEqual(names(found), ["Oak Chair"]);
    assert.deepEqual(found.body.data.products[0].category, { name: "Chairs", slug: "chairs" });
    assert.equal((await send("get", "/products/search?category=furniture")).body.data.products.length, 2);
});

test("a product's category is checked, optional, and used in its SKU", async () => {
    const chairs = await create({ name: "Chairs" });
    const product = {
        name: "Stool", slug: "stool", description: "d", basePrice: 10, collectionRef: "", thumbnail: { url: "https://e.com/a.jpg", fileId: "f" },
        variants: [{ colorName: "Oak", colorCode: "#fff", images: [], sizes: [{ size: "M", sku: "", stock: 1 }] }]
    };
    const saved = await send("post", "/products", { body: { ...product, category: chairs._id }, user: admin });
    assert.equal(saved.status, 201, saved.body.message);
    assert.equal(saved.body.data.variants[0].sizes[0].sku, "ST-GEN-CHA-OAK-M");

    const update = (category) => send("patch", `/products/${saved.body.data._id}`, { body: { category }, user: admin });
    assert.equal((await update(new mongoose.Types.ObjectId())).status, 400);
    assert.equal((await update("")).body.data.category, null);
    assert.equal((await send("post", "/products", { body: { ...product, slug: "stool-2" }, user: admin })).status, 201);
});

test("deleting a category in use needs confirmation, then frees what was in it", async () => {
    const parent = await create({ name: "Parent" });
    const middle = await create({ name: "Middle", parent: parent._id });
    const child = await create({ name: "Child", parent: middle._id });
    const product = await createProduct({ category: middle._id });

    const refused = await send("delete", `/categories/${middle._id}`, { user: admin });
    assert.equal(refused.status, 409);
    assert.match(refused.body.message, /1 product\(s\) and 1 subcategory/);

    assert.equal((await send("delete", `/categories/${middle._id}?force=true`, { user: admin })).status, 200);
    assert.equal((await Product.findById(product._id)).category, null);
    assert.equal((await send("get", "/categories/child")).body.data.parent._id, parent._id);
    assert.equal((await send("delete", `/categories/${child._id}`, { user: admin })).status, 200);
});
