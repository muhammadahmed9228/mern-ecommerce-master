import assert from "node:assert/strict";
import test from "node:test";
import { createProduct, createUser, send, useDatabase } from "./helpers.js";

const { getAnalytics, listDays } = await import("../../src/modules/admin/analytics.service.js");
const { Order } = await import("../../src/modules/orders/order.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("analytics-e2e");

const NOW = new Date("2026-03-10T09:00:00Z"); // 14:00 in Karachi
let count = 0;

const createOrder = async ({ at, total, items, ...rest }) => {
    count += 1;
    const order = await Order.create({
        orderNumber: `T-${count}`,
        customerInfo: { name: "Sam", email: `sam${count}@example.com`, phone: "03001234567" }, // One coupon use per customer
        shippingInfo: { address: "1 Street", city: "Lahore" },
        items: items.map(({ product, quantity, ...item }) => ({
            productId: product._id, name: product.name, sku: "S", color: "Oak", size: "M", image: "i", quantity, unitPrice: 1000, ...item
        })),
        pricing: { subtotal: total, shippingCost: 0, total },
        ...rest
    });
    // createdAt can't be changed through Mongoose
    await Order.collection.updateOne({ _id: order._id }, { $set: { createdAt: new Date(at) } });
};

test("listDays follows the store's calendar", () => {
    assert.deepEqual(listDays(3, new Date("2026-03-01T20:00:00Z"), "Asia/Karachi"), ["2026-02-28", "2026-03-01", "2026-03-02"]);
});

test("analytics needs an admin, a known range and the feature", async () => {
    const admin = await createUser("admin");
    assert.equal((await send("get", "/admin/analytics")).status, 401);
    assert.equal((await send("get", "/admin/analytics", { user: await createUser() })).status, 403);
    assert.equal((await send("get", "/admin/analytics?range=5d", { user: admin })).status, 400);

    const empty = await send("get", "/admin/analytics", { user: admin });
    assert.equal(empty.status, 200);
    assert.equal(empty.body.data.range, "30d");
    assert.equal(empty.body.data.dailySales.length, 30);
    assert.equal(empty.body.data.averageOrderValue, 0);

    await updateStoreSettings({ features: { advancedAnalytics: false } });
    assert.equal((await send("get", "/admin/analytics", { user: admin })).status, 403);
});

test("sales are summed per day in the store's time zone, without cancelled orders", async () => {
    const [chair, lamp] = await Promise.all([createProduct({ name: "Chair", stock: 5 }), createProduct({ name: "Lamp", stock: 6 })]);
    await createOrder({ at: "2026-03-10T08:00:00Z", total: 3000, items: [{ product: chair, quantity: 3 }], coupon: { code: "SAVE", discountAmount: 200 } });
    // 20:00 UTC on the 8th is already the 9th in Karachi
    await createOrder({ at: "2026-03-08T20:00:00Z", total: 1500, items: [{ product: lamp, quantity: 1 }, { product: chair, quantity: 1, isGift: true, unitPrice: 0 }], coupon: { code: "SAVE", discountAmount: 100 } });
    await createOrder({ at: "2026-03-09T10:00:00Z", total: 9999, items: [{ product: lamp, quantity: 9 }], status: "Cancelled" });
    // Previous 7 days, then too old for either period
    await createOrder({ at: "2026-03-01T10:00:00Z", total: 500, items: [{ product: lamp, quantity: 1 }] });
    await createOrder({ at: "2026-01-01T10:00:00Z", total: 7777, items: [{ product: lamp, quantity: 1 }] });

    const data = await getAnalytics("7d", NOW);
    assert.deepEqual([data.totalRevenue, data.orderCount, data.averageOrderValue], [4500, 2, 2250]);
    assert.deepEqual(data.previousPeriod, { totalRevenue: 500, orderCount: 1, averageOrderValue: 500 });
    assert.equal(data.dailySales.length, 7);
    assert.deepEqual(data.dailySales.at(0), { date: "2026-03-04", revenue: 0, orders: 0 });
    assert.deepEqual(data.dailySales.slice(-2), [{ date: "2026-03-09", revenue: 1500, orders: 1 }, { date: "2026-03-10", revenue: 3000, orders: 1 }]);
    assert.deepEqual(data.topProducts.map(({ name, quantity, revenue }) => [name, quantity, revenue]), [["Chair", 3, 3000], ["Lamp", 1, 1000]]);
    assert.deepEqual(data.couponUsage, [{ code: "SAVE", orders: 2, totalDiscount: 300, revenue: 4500 }]);
    assert.deepEqual(data.lowStockVariants.map(({ name, stock }) => [name, stock]), [["Chair", 5]]);
    assert.equal(data.lowStockCount, 1);
});

test("only the top five products are listed, by quantity and then revenue", async () => {
    const products = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => createProduct({ name: `P${n}` })));
    await createOrder({
        at: "2026-03-10T08:00:00Z", total: 1,
        items: products.map((product, index) => ({ product, quantity: index < 2 ? 5 : 6 - index, unitPrice: index === 1 ? 2000 : 100 }))
    });
    const { topProducts } = await getAnalytics("7d", NOW);
    assert.deepEqual(topProducts.map(({ name }) => name), ["P2", "P1", "P3", "P4", "P5"]);
});
