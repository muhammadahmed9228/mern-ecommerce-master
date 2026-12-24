import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";

process.env.NODE_ENV = "development";
process.env.EMAIL_TEST_MODE = "true";
process.env.CORS_ORIGIN = "http://localhost";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.ACCESS_TOKEN_EXPIRY ||= "15m";

const { app } = await import("../../src/app.js");
const { User } = await import("../../src/modules/auth/user.model.js");
const { Order } = await import("../../src/modules/orders/order.model.js");

const NUMBER = "ST-123456-ABCDEFABCDEFABCD";
let mongo;
let order;

test.before(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); // Status changes use transactions
    await mongoose.connect(mongo.getUri(), { dbName: "tracking-e2e" });
    await Order.init();
});

test.after(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

test.beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Order.deleteMany({})]);
    order = await Order.create({
        orderNumber: NUMBER,
        customerInfo: { name: "Secret Name", email: "sam@example.com", phone: "+92 300 1234567" },
        shippingInfo: { address: "12 Secret Street", city: "Secretville", notes: "secret gate code" },
        billingInfo: { address: "12 Secret Street", city: "Secretville", phone: "0300 1234567" },
        items: [{
            productId: new mongoose.Types.ObjectId(), name: "Chair", sku: "CH-1", color: "Oak", size: "CUSTOM",
            quantity: 2, unitPrice: 777, image: "https://example.com/c.jpg", customMeasurements: { waist: "secret 30" }
        }],
        pricing: { subtotal: 1554, shippingCost: 0, total: 1554 },
        fulfillment: { courier: "TCS", trackingNumber: "TCS-99", internalNotes: "secret note" }
    });
});

const send = async (method, path, body, user) => {
    const csrf = await request(app).get("/api/v1/auth/csrf-token");
    const cookie = csrf.headers["set-cookie"].find((value) => value.startsWith("csrfToken=")).split(";", 1)[0];
    const call = request(app)[method](`/api/v1/orders${path}`).set("Cookie", cookie).set("X-CSRF-Token", csrf.body.data.csrfToken);
    if (user) call.set("Authorization", `Bearer ${user.generateAccessToken()}`);
    return call.send(body);
};
const track = (orderNumber, emailOrPhone) => send("post", "/track", { orderNumber, emailOrPhone });

test("guests can track with a matching email or phone, and see no personal data", async () => {
    for (const contact of ["SAM@example.com", "0300-1234567"]) {
        const response = await track(` #${NUMBER.toLowerCase()} `, contact);
        assert.equal(response.status, 200);
        assert.deepEqual(Object.keys(response.body.data).sort(), [
            "cancelledAt", "courier", "itemCount", "items", "orderNumber", "placedAt", "status", "timeline", "trackingNumber"
        ]);
        assert.deepEqual(Object.keys(response.body.data.items[0]).sort(), ["color", "image", "name", "quantity", "size"]);
        assert.equal(response.body.data.courier, "TCS");
        assert.equal(response.body.data.itemCount, 2);
        assert.doesNotMatch(JSON.stringify(response.body), /secret|sam@|300.?1234567|777|1554/i);
    }
});

test("status changes appear in the timeline with their times", async () => {
    const admin = await User.create({ name: "Admin", email: "a@example.com", password: "admin-pass", role: "admin" });
    for (const status of ["Confirmed", "Shipped", "Out for Delivery"]) {
        assert.equal((await send("patch", `/${order._id}/status`, { status }, admin)).status, 200);
    }

    const { status, timeline } = (await track(NUMBER, "sam@example.com")).body.data;
    assert.equal(status, "Out for Delivery");
    assert.deepEqual(timeline.map((step) => [step.step, step.reached, Boolean(step.at)]), [
        ["Pending", true, true], ["Confirmed", true, true], ["Dispatched", true, true],
        ["Out for Delivery", true, true], ["Delivered", false, false]
    ]);

    const listed = await request(app).get("/api/v1/orders").query({ status: "Out for Delivery" })
        .set("Origin", "http://localhost").set("Authorization", `Bearer ${admin.generateAccessToken()}`);
    assert.equal(listed.body.data.statusCounts["Out for Delivery"], 1);
    assert.equal(listed.body.data.orders.length, 1);
});

test("a one-use coupon stays used while its order is out for delivery", async () => {
    const withCoupon = (orderNumber, status) => ({
        ...order.toObject(), _id: undefined, orderNumber, status, statusHistory: [], coupon: { code: "ONCE" }
    });
    await Order.create(withCoupon("ST-A", "Out for Delivery"));
    await assert.rejects(Order.create(withCoupon("ST-B", "Pending")), { code: 11000 });
});

// Last, because it uses up the limit for this address
test("unknown orders and wrong contacts are indistinguishable, and attempts are limited", async () => {
    const wrongContact = await track(NUMBER, "other@example.com");
    const unknownOrder = await track("ST-000000-0000000000000000", "sam@example.com");
    assert.equal(wrongContact.status, 404);
    assert.equal(unknownOrder.status, 404);
    assert.equal(wrongContact.body.message, unknownOrder.body.message);

    assert.equal((await track(NUMBER, "")).status, 400);
    assert.equal((await track({ $ne: null }, { $ne: null })).status, 400);
    assert.equal((await track(NUMBER)).status, 400);

    for (let attempt = 5; attempt < 10; attempt += 1) await track(NUMBER, "other@example.com");
    assert.equal((await track(NUMBER, "other@example.com")).status, 429);
});
