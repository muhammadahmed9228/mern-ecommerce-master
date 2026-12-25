import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import { createProduct, createUser, placeOrder, send, toLine, useDatabase } from "./helpers.js";

const { Order } = await import("../../src/modules/orders/order.model.js");
const { clearCityCache, isCourierConfigured } = await import("../../src/modules/couriers/services/courier.service.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("couriers-e2e");

const NAMES = ["COURIER_PROVIDER", "POSTEX_API_TOKEN", "POSTEX_PICKUP_ADDRESS_CODE"];
test.after(() => { for (const name of NAMES) delete process.env[name]; });

let admin;
let postex;

test.beforeEach(async (t) => {
    Object.assign(process.env, { COURIER_PROVIDER: "postex", POSTEX_API_TOKEN: "postex-token", POSTEX_PICKUP_ADDRESS_CODE: "001" });
    clearCityCache();
    postex = {
        bookings: [],
        create: () => ({ statusCode: "200", dist: { trackingNumber: "CX-1", orderStatus: "UnBooked" } }),
        unbooked: () => ({ statusCode: "200", dist: [] }),
        label: () => Buffer.from("%PDF-1.4 label"),
        status: "Booked"
    };
    t.mock.method(axios, "request", async ({ url, data, headers, params }) => {
        assert.equal(headers.token, "postex-token");
        const path = url.replace("https://api.postex.pk/services/integration/api/order", "");
        if (path === "/v2/get-operational-city") {
            assert.equal(params.operationalCityType, "delivery");
            return { data: { statusCode: "200", dist: [
                { operationalCityName: "Lahore", isDeliveryCity: "true" }, { operationalCityName: "Karachi", isDeliveryCity: true }, { operationalCityName: "Nowhere", isDeliveryCity: "false" }
            ] } };
        }
        if (path === "/v3/create-order") {
            postex.bookings.push(data);
            return { data: await postex.create() };
        }
        if (path === "/v2/get-unbooked-orders") {
            assert.match(params.startDate, /^\d{4}-\d\d-\d\d$/);
            assert.match(params.endDate, /^\d{4}-\d\d-\d\d$/);
            return { data: postex.unbooked() };
        }
        if (path === "/v1/get-invoice") return { data: postex.label() };
        if (path === "/v1/track-order/CX-1") return { data: { statusCode: "200", dist: { transactionStatus: postex.status } } };
        throw new Error(`Unexpected request to ${url}`);
    });
    t.mock.method(console, "error", () => {});
    await updateStoreSettings({ features: { courierBooking: true } });
    admin = await createUser("admin");
});

const createOrder = async (overrides) => (await placeOrder([toLine(await createProduct(), 2)], overrides)).body.data;
const book = (id, body = {}, user = admin) => send("post", `/admin/orders/${id}/book-courier`, { user, body });
const getLabel = (id) => send("get", `/admin/orders/${id}/airway-bill`, { user: admin });
const sync = (id) => send("post", `/admin/orders/${id}/sync-tracking`, { user: admin });

test("booking needs an admin, the feature and the keys", async () => {
    const { _id } = await createOrder();
    assert.equal((await send("post", `/admin/orders/${_id}/book-courier`, { body: {} })).status, 401);
    assert.equal((await book(_id, {}, await createUser())).status, 403);
    delete process.env.POSTEX_API_TOKEN;
    assert.equal((await book(_id)).status, 503);
    process.env.COURIER_PROVIDER = "tcs";
    assert.equal((await book(_id)).status, 503);
    process.env.COURIER_PROVIDER = "mock";
    process.env.NODE_ENV = "production"; // Never invents parcels for real customers
    assert.equal(isCourierConfigured(), false);
    process.env.NODE_ENV = "development";
    assert.equal(isCourierConfigured(), true);
    await updateStoreSettings({ features: { courierBooking: false } });
    for (const response of [await book(_id), await getLabel(_id), await sync(_id), await send("get", "/admin/couriers/cities", { user: admin })]) {
        assert.equal(response.status, 403);
    }
});

test("a booking sends PostEx the order and marks it as shipped", async () => {
    const order = await createOrder();
    const response = await book(order._id);
    assert.equal(response.status, 200, response.body.message);
    const { status, courierName, trackingNumber, courierBookedAt, fulfillment, statusHistory } = response.body.data;
    assert.deepEqual({ status, courierName, trackingNumber }, { status: "Shipped", courierName: "PostEx", trackingNumber: "CX-1" });
    assert.ok(courierBookedAt && fulfillment.shippedAt);
    assert.equal(statusHistory.at(-1).status, "Shipped");
    const [sent] = postex.bookings;
    assert.equal(sent.orderRefNumber, order.orderNumber);
    assert.equal(sent.invoicePayment, 2250);
    assert.equal(sent.customerPhone, "03001234567");
    assert.equal(sent.cityName, "Lahore");
    assert.equal(sent.items, 2);
    assert.equal(sent.pickupAddressCode, "001");

    // The customer's tracking page shows it
    const tracked = await send("post", "/orders/track", { body: { orderNumber: order.orderNumber, emailOrPhone: "sam@example.com" } });
    assert.equal(tracked.body.data.trackingNumber, "CX-1");
    assert.equal((await book(order._id)).status, 409);

    const bank = await createOrder({ paymentMethod: "BANK_TRANSFER" });
    await book(bank._id);
    assert.equal(postex.bookings[1].invoicePayment, 0); // Nothing to collect
});

test("clicking twice books once", async () => {
    const { _id } = await createOrder();
    postex.create = async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { statusCode: "200", dist: { trackingNumber: "CX-1" } };
    };
    const statuses = (await Promise.all([book(_id), book(_id), book(_id)])).map(({ status }) => status).sort();
    assert.deepEqual(statuses, [200, 409, 409]);
    assert.equal(postex.bookings.length, 1);
});

test("only orders that can be sent are booked", async () => {
    const order = await createOrder();
    assert.equal((await book(order._id, { city: "Paris" })).status, 400);
    for (const change of [
        { status: "Cancelled" }, { status: "Delivered" }, { status: "Pending", paymentMethod: "ONLINE" },
        { status: "Pending", paymentMethod: "COD", "fulfillment.trackingNumber": "BY-HAND" }
    ]) {
        await Order.updateOne({ _id: order._id }, change);
        assert.equal((await book(order._id)).status, 409, JSON.stringify(change));
    }
    assert.equal((await book("0".repeat(24))).status, 404);
    assert.equal(postex.bookings.length, 0);
});

test("a refusal can be retried, but an unanswered booking has to be checked first", async () => {
    const { _id } = await createOrder();
    postex.create = () => ({ statusCode: "400", statusMessage: "INVALID CUSTOMER PHONE" });
    const refused = await book(_id);
    assert.equal(refused.status, 502);
    assert.match(refused.body.message, /INVALID CUSTOMER PHONE/);
    assert.equal((await Order.findById(_id)).status, "Pending");

    for (const answer of [{ statusCode: "200", dist: {} }, "<html>"]) {
        await Order.updateOne({ _id }, { courierBookingStartedAt: null });
        postex.create = () => answer;
        assert.match((await book(_id)).body.message, /portal before trying again/);
    }
    postex.create = () => ({ statusCode: "200", dist: { trackingNumber: "CX-1" } });
    const sent = postex.bookings.length;
    assert.equal((await book(_id)).status, 409);
    assert.equal((await book(_id, { retry: true })).status, 409); // Still too soon
    assert.equal((await send("patch", `/orders/${_id}/status`, { user: admin, body: { status: "Cancelled" } })).status, 409);
    assert.equal(postex.bookings.length, sent);
    await Order.updateOne({ _id }, { courierBookingStartedAt: new Date(Date.now() - 3 * 60 * 1000) });
    assert.equal((await book(_id)).status, 409);
    assert.equal((await book(_id, { retry: true })).status, 200);
});

test("the label is PostEx's PDF, never an error dressed up as one", async () => {
    const { _id } = await createOrder();
    assert.equal((await getLabel(_id)).status, 409);
    await book(_id);
    const label = await getLabel(_id);
    assert.equal(label.status, 200);
    assert.match(label.headers["content-type"], /application\/pdf/);
    assert.match(label.headers["content-disposition"], /label-CX-1\.pdf/);
    assert.equal(label.body.toString(), "%PDF-1.4 label");
    postex.label = () => Buffer.from('{"statusCode":"400"}');
    assert.equal((await getLabel(_id)).status, 502);
});

test("syncing only moves an order forward", async () => {
    const { _id } = await createOrder();
    assert.equal((await sync(_id)).status, 409);
    await book(_id);
    const statusAfter = async (status) => {
        postex.status = status;
        const response = await sync(_id);
        assert.equal(response.status, 200, response.body.message);
        assert.equal(response.body.data.courierStatus, status);
        return response.body.data.status;
    };
    assert.equal(await statusAfter("PostEx WareHouse"), "Shipped");
    assert.equal(await statusAfter("Out For Delivery"), "Out for Delivery");
    assert.equal(await statusAfter("Attempted"), "Out for Delivery");
    assert.equal(await statusAfter("Returned"), "Out for Delivery"); // The store decides
    assert.equal(await statusAfter("Delivered"), "Delivered");
    assert.equal(await statusAfter("Out For Delivery"), "Delivered");
    const order = await Order.findById(_id);
    assert.deepEqual(order.statusHistory.map(({ status }) => status), ["Pending", "Shipped", "Out for Delivery", "Delivered"]);
    assert.ok(order.fulfillment.deliveredAt);
    postex.status = undefined;
    assert.equal((await sync(_id)).status, 502);
});

test("editing the fulfillment details keeps the booking", async () => {
    const { _id } = await createOrder();
    await book(_id);
    await send("patch", `/orders/${_id}/fulfillment`, { user: admin, body: { courier: "", trackingNumber: "" } });
    assert.equal((await Order.findById(_id)).trackingNumber, "CX-1");
    assert.equal((await book(_id)).status, 409);
});

test("the test courier goes through the whole journey", async () => {
    process.env.COURIER_PROVIDER = "mock";
    const { _id } = await createOrder();
    const booked = await book(_id);
    assert.equal(booked.body.data.courierName, "Test Courier");
    assert.match(booked.body.data.trackingNumber, /^TEST-/);
    assert.equal((await getLabel(_id)).body.subarray(0, 5).toString(), "%PDF-");
    assert.equal((await sync(_id)).body.data.status, "Out for Delivery");
    assert.equal((await sync(_id)).body.data.status, "Delivered");
    assert.equal((await sync(_id)).body.data.status, "Delivered");
});

// --- PostEx booked it, but its answer never arrived ---

const timeout = () => { throw Object.assign(new Error("timeout"), { code: "ECONNABORTED" }); };
const listed = (orderRefNumber) => () => ({ statusCode: "200", dist: [
    { orderRefNumber: "ST-SOMETHING-ELSE", trackingNumber: "CX-9" }, { orderRefNumber, trackingNumber: "CX-1 ", transactionStatus: "Unbooked" }
] });
const makeStale = (_id) => Order.updateOne({ _id }, { courierBookingStartedAt: new Date(Date.now() - 3 * 60 * 1000) });

test("a booking whose answer was lost is found at PostEx by the order number", async () => {
    const order = await createOrder();
    postex.create = timeout;
    postex.unbooked = listed(order.orderNumber);
    const response = await book(order._id);
    assert.equal(response.status, 200, response.body.message);
    assert.equal(response.body.data.trackingNumber, "CX-1");
    assert.equal(response.body.data.status, "Shipped");
    assert.equal(postex.bookings.length, 1);
});

test("trying again never books a second parcel if the first one turns up", async () => {
    const order = await createOrder();
    postex.create = timeout;
    assert.match((await book(order._id)).body.message, /portal before trying again/);
    await makeStale(order._id);
    postex.create = () => ({ statusCode: "200", dist: { trackingNumber: "CX-2" } });
    postex.unbooked = listed(order.orderNumber);
    const retried = await book(order._id, { retry: true });
    assert.equal(retried.body.data.trackingNumber, "CX-1");
    assert.equal(postex.bookings.length, 1);
});

test("if PostEx's list can't be read, the admin's own check still counts", async () => {
    const order = await createOrder();
    postex.create = timeout;
    postex.unbooked = timeout;
    assert.match((await book(order._id)).body.message, /portal before trying again/);
    await makeStale(order._id);
    postex.create = () => ({ statusCode: "200", dist: { trackingNumber: "CX-1" } });
    assert.equal((await book(order._id, { retry: true })).status, 200);
});

test("an internal error at PostEx isn't taken for a refusal", async () => {
    const { _id } = await createOrder();
    for (const answer of [
        () => ({ statusCode: "500", statusMessage: "INTERNAL ERROR" }),
        () => { throw Object.assign(new Error("408"), { response: { status: 408 } }); }
    ]) {
        await Order.updateOne({ _id }, { courierBookingStartedAt: null });
        postex.create = answer;
        assert.match((await book(_id)).body.message, /portal before trying again/);
        assert.ok((await Order.findById(_id)).courierBookingStartedAt);
    }
});
