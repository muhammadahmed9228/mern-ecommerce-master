import assert from "node:assert/strict";
import test from "node:test";
import { createProduct, createUser, placeOrder, send, toLine, useDatabase } from "./helpers.js";

const { imagekit } = await import("../../src/config/imagekit.js");
const { Order } = await import("../../src/modules/orders/order.model.js");
const { Review } = await import("../../src/modules/reviews/review.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("reviews-e2e");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
let admin;
let product;
let uploads;
let deleted;
test.beforeEach(async (t) => {
    [admin, product] = await Promise.all([createUser("admin"), createProduct()]);
    uploads = 0;
    deleted = [];
    t.mock.method(imagekit, "upload", async () => ({ url: `https://ik.example/${++uploads}.png`, fileId: `file-${uploads}`, name: "x" }));
    t.mock.method(imagekit, "deleteFile", async (fileId) => deleted.push(fileId));
});

const review = (overrides = {}) => ({ productId: String(product._id), name: "Sam", email: "sam@example.com", rating: 5, comment: "Lovely", ...overrides });
const submit = (overrides, user) => send("post", "/reviews", { body: review(overrides), user });
const submitPhotos = (files, overrides) => send("post", "/reviews", {
    prepare: (call) => {
        for (const [name, value] of Object.entries(review(overrides))) call.field(name, String(value));
        for (const [content, filename] of files) call.attach("images", content, filename);
    }
});
const publicReviews = async (query = "") => (await send("get", `/reviews/product/${product._id}${query}`)).body.data;

test("every review endpoint returns 403 while the feature is off", async () => {
    await updateStoreSettings({ features: { photoReviews: false } });
    const id = String(product._id);
    assert.equal((await send("get", `/reviews/product/${id}`)).status, 403);
    assert.equal((await submit()).status, 403);
    assert.equal((await send("get", "/reviews", { user: admin })).status, 403);
    assert.equal((await send("patch", `/reviews/${id}`, { body: { status: "approved" }, user: admin })).status, 403);
    assert.equal((await send("delete", `/reviews/${id}`, { user: admin })).status, 403);
});

test("a purchase is verified only by a delivered order for that product", async () => {
    const other = await createProduct();
    const { _id } = (await placeOrder([toLine(product)])).body.data;

    const isVerified = async (overrides, user) => {
        await Review.deleteMany({});
        const response = await submit(overrides, user);
        assert.equal(response.status, 201, response.body.message);
        assert.deepEqual(response.body.data, { status: "pending" }); // Doesn't reveal past orders
        return (await Review.findOne()).isVerifiedPurchase;
    };
    assert.equal(await isVerified(), false); // Ordered, not delivered yet
    await Order.updateOne({ _id }, { status: "Delivered" });
    assert.equal(await isVerified({ email: "SAM@example.com" }), true);
    assert.equal(await isVerified({ email: "else@example.com" }), false);
    assert.equal(await isVerified({ productId: String(other._id) }), false);

    // Signed in: matched by account, and the typed email is ignored
    const customer = await createUser();
    assert.equal(await isVerified({}, customer), false);
    await Order.updateOne({ _id }, { userRef: customer._id });
    assert.equal(await isVerified({}, customer), true);
    assert.equal((await Review.findOne()).email, "customer@example.com");
});

test("a client can't approve or verify its own review", async () => {
    await submit({ status: "approved", isVerifiedPurchase: true, images: ["https://evil.example/x.png"] });
    const saved = await Review.findOne();
    assert.deepEqual([saved.status, saved.isVerifiedPurchase, saved.images.length], ["pending", false, 0]);
    assert.equal((await publicReviews()).summary.count, 0);
});

test("the storefront shows approved reviews with a rating summary, and no emails", async () => {
    const make = (rating, status = "approved", images = []) => Review.create({ ...review({ rating, email: `${Math.random()}@example.com` }), status, images });
    await Promise.all([make(5, "approved", ["https://e.com/1.png"]), make(5), make(3), make(1, "pending"), make(1, "rejected")]);

    const all = await publicReviews();
    assert.deepEqual(all.summary, { average: 4.3, count: 3, breakdown: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 2 }, photoCount: 1 });
    assert.equal(all.reviews.length, 3);
    assert.doesNotMatch(JSON.stringify(all), /example\.com"|email/);

    const photos = await publicReviews("?photos=true");
    assert.deepEqual([photos.total, photos.summary.count], [1, 3]);
    assert.deepEqual([(await publicReviews("?limit=2")).pages, (await publicReviews("?limit=2&page=2")).reviews.length], [2, 1]);
});

test("photos are uploaded with the review and checked first", async () => {
    assert.equal((await submitPhotos([[PNG, "a.png"], [PNG, "b.png"]])).status, 201);
    assert.equal((await Review.findOne()).images.length, 2);

    const email = "other@example.com";
    assert.equal((await submitPhotos([[Buffer.from("<script>"), "a.png"]], { email })).status, 400);
    assert.equal((await submitPhotos([[PNG, "a.svg"]], { email })).status, 400);
    assert.equal((await submitPhotos(Array(5).fill([PNG, "a.png"]), { email })).status, 400);
    assert.equal((await submitPhotos([[PNG, "a.png"]], { email, rating: 9 })).status, 400);
    assert.equal((await submitPhotos([[PNG, "a.png"]])).status, 409); // Already reviewed
    assert.equal(uploads, 2);
});

test("a failed upload leaves no review and no stray files", async (t) => {
    let calls = 0;
    t.mock.method(imagekit, "upload", async () => {
        calls += 1;
        if (calls === 2) throw new Error("ImageKit is down");
        return { url: "https://ik.example/1.png", fileId: "file-1", name: "x" };
    });
    assert.equal((await submitPhotos([[PNG, "a.png"], [PNG, "b.png"]])).status, 502);
    assert.equal(await Review.countDocuments(), 0);
    assert.deepEqual(deleted, ["file-1"]);
});

test("invalid reviews are rejected and submissions are limited", async () => {
    for (const overrides of [{ rating: 0 }, { rating: 4.5 }, { comment: " " }, { email: "nope" }, { name: "" }, { productId: "x" }]) {
        assert.equal((await submit(overrides)).status, 400, JSON.stringify(overrides));
    }
    for (let attempt = 7; attempt <= 10; attempt += 1) await submit({ rating: 0 });
    assert.equal((await submit()).status, 429);
});

test("admins moderate and delete reviews", async () => {
    await submitPhotos([[PNG, "a.png"]]);
    assert.equal((await send("get", "/reviews", { user: await createUser() })).status, 403);

    const listed = (await send("get", "/reviews?status=pending", { user: admin })).body.data;
    assert.deepEqual(listed.statusCounts, { pending: 1, approved: 0, rejected: 0 });
    assert.equal(listed.reviews[0].product.name, "Product");

    const path = `/reviews/${listed.reviews[0]._id}`;
    assert.equal((await send("patch", path, { body: { status: "great" }, user: admin })).status, 400);
    assert.equal((await send("patch", path, { body: { status: "approved" }, user: admin })).status, 200);
    assert.equal((await publicReviews()).reviews.length, 1);

    // A rejected review doesn't stop the customer from trying again
    await send("patch", path, { body: { status: "rejected" }, user: admin });
    assert.equal((await submit()).status, 201);
    assert.equal((await send("patch", path, { body: { status: "approved" }, user: admin })).status, 409);

    assert.equal((await send("delete", path, { user: admin })).status, 200);
    assert.deepEqual(deleted, ["file-1"]);
});
