import assert from "node:assert/strict";
import test from "node:test";
import { createProduct, createUser, placeOrder, send, toLine, useDatabase } from "./helpers.js";

const { Order } = await import("../../src/modules/orders/order.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("order-export-e2e");

const exportCsv = (query, user) => send("get", `/admin/orders/export${query}`, { user });

test("the export needs an admin and the feature", async () => {
    const admin = await createUser("admin");
    assert.equal((await exportCsv("")).status, 401);
    assert.equal((await exportCsv("", await createUser())).status, 403);
    assert.equal((await exportCsv("?format=xlsx", admin)).status, 400);
    assert.equal((await exportCsv("?status=Nope", admin)).status, 400);
    await updateStoreSettings({ features: { courierExport: false } });
    assert.equal((await exportCsv("", admin)).status, 403);
});

test("the file holds the filtered orders, with formulas in customer input disarmed", async () => {
    const admin = await createUser("admin");
    const line = toLine(await createProduct());
    const customer = { email: "sam@example.com", phone: "+92 300 1234567" };
    await placeOrder([line], { customerInfo: { ...customer, name: "=HYPERLINK(1)" } });
    await placeOrder([line], { customerInfo: { ...customer, name: "Shipped Sam" } });
    await Order.updateOne({ "customerInfo.name": "Shipped Sam" }, { status: "Shipped" });

    const all = await exportCsv("?format=csv", admin);
    assert.equal(all.status, 200);
    assert.match(all.headers["content-type"], /text\/csv/);
    assert.match(all.headers["content-disposition"], /attachment; filename="orders-\d{4}-\d\d-\d\d\.csv"/);
    assert.equal(all.text.trim().split("\r\n").length, 3);
    assert.match(all.text, /,'=HYPERLINK\(1\),03001234567,Lahore,/);

    const shipped = (await exportCsv("?status=Shipped", admin)).text.trim().split("\r\n");
    assert.equal(shipped.length, 2);
    assert.match(shipped[1], /Shipped Sam/);

    const found = (await exportCsv(`?search=${encodeURIComponent("+92 300")}`, admin)).text.trim().split("\r\n");
    assert.equal(found.length, 3);
    assert.equal((await exportCsv("?search=nobody", admin)).text.trim().split("\r\n").length, 1);
    assert.equal((await send("get", `/orders?search=${encodeURIComponent("+92 300")}`, { user: admin })).status, 200);
});
