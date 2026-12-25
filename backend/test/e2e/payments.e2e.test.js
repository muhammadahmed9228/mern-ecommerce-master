import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import axios from "axios";
import request from "supertest";
import { app, createProduct, createUser, getStock, placeOrder, send, toLine, useDatabase } from "./helpers.js";

const { Order } = await import("../../src/modules/orders/order.model.js");
const { PaymentEvent } = await import("../../src/modules/payments/models/paymentEvent.model.js");
const { PaymentTransaction } = await import("../../src/modules/payments/models/paymentTransaction.model.js");
const { CANCEL_AFTER_MS, cancelUnpaidOrders } = await import("../../src/modules/payments/services/payment.service.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");
const { WhatsAppMessage } = await import("../../src/services/whatsappMessage.model.js");

useDatabase("payments-e2e");

const KEYS = {
    PAYMENT_PROVIDER: "safepay", SAFEPAY_ENV: "sandbox", SAFEPAY_API_KEY: "sec_test", SAFEPAY_SECRET_KEY: "test-secret",
    SAFEPAY_WEBHOOK_SECRET: "test-webhook-secret", WHATSAPP_TOKEN: "wa", WHATSAPP_PHONE_NUMBER_ID: "1"
};
test.before(() => Object.assign(process.env, KEYS));
test.after(() => { for (const name of Object.keys(KEYS)) delete process.env[name]; });

let gateway;

// A pretend Safepay. `trackers` holds what its lookup reports.
test.beforeEach(async (t) => {
    Object.assign(process.env, KEYS);
    gateway = { trackers: new Map(), calls: [], whatsapp: 0, fail: null };
    t.mock.method(axios, "request", async (config) => {
        const path = config.url.replace("https://sandbox.api.getsafepay.com", "");
        if (config.url.startsWith("https://graph.facebook.com")) {
            gateway.whatsapp += 1;
            return { data: { messages: [{ id: "wamid.1" }] } };
        }
        gateway.calls.push({ path, data: config.data, headers: config.headers });
        const failure = gateway.fail?.(path);
        if (failure) throw failure;
        if (path === "/order/payments/v3/") {
            const token = `track_${crypto.randomUUID()}`;
            const amount = { currency: config.data.currency, amount: config.data.amount };
            gateway.trackers.set(token, {
                token, environment: "sandbox", state: "TRACKER_STARTED",
                metadata: { order_id: { value: config.data.metadata.order_id } },
                client: { api_key: "sec_test" }, purchase_totals: { quote_amount: amount }
            });
            return { data: { data: { tracker: { token, state: "TRACKER_STARTED" } } } };
        }
        if (path === "/client/passport/v1/token") return { data: { data: "passport" } };
        const tracker = gateway.trackers.get(path.split("/").at(-1));
        if (!tracker) throw Object.assign(new Error("404"), { response: { status: 404 } });
        return { data: { ok: true, data: structuredClone(tracker) } };
    });
    for (const method of ["log", "warn", "error"]) t.mock.method(console, method, () => {});
    await updateStoreSettings({ features: { onlinePayments: true, whatsappNotifications: true } });
});

const placeOnline = async (user, { product, ...overrides } = {}) => {
    product ??= await createProduct();
    const response = await send("post", "/orders", {
        user,
        body: {
            customerInfo: { name: "Sam Lee", email: user?.email || "sam@example.com", phone: "03001234567" },
            shippingInfo: { address: "1 Test Street", city: "Lahore" },
            billingInfo: { address: "1 Test Street", city: "Lahore" },
            items: [toLine(product, 2)], turnstileToken: "token", termsAccepted: true, paymentMethod: "ONLINE", whatsappOptIn: true,
            ...overrides
        }
    });
    return { response, product, order: response.body.data };
};
const initiate = (user, body) => send("post", "/payments/initiate", { user, body });
const verify = (user, orderNumber) => send("get", `/payments/verify/${orderNumber}`, { user });
const findOrder = (orderNumber) => Order.findOne({ orderNumber }).lean();

// A placed order whose payment page is open
const startPayment = async (user) => {
    user ??= await createUser();
    const placed = await placeOnline(user);
    const started = await initiate(user, { orderNumber: placed.order.orderNumber });
    assert.equal(started.status, 200, started.body.message);
    const transaction = await PaymentTransaction.findOne({ orderNumber: placed.order.orderNumber });
    return { user, ...placed, started, orderNumber: placed.order.orderNumber, tracker: gateway.trackers.get(transaction.gatewayId) };
};
const setPaid = (tracker) => {
    tracker.state = "TRACKER_ENDED";
    tracker.charge = { token: "ch_1", amount: { ...tracker.purchase_totals.quote_amount } };
};

const sign = (body, secret = KEYS.SAFEPAY_WEBHOOK_SECRET) => crypto.createHmac("sha512", secret).update(body).digest("hex");
const toEvent = (tracker, type = "payment.succeeded", id = `evt_${crypto.randomUUID()}`, data = {}) =>
    JSON.stringify({ token: id, version: "2.0.0", type, data: { tracker: tracker.token, ...data } });
const postWebhook = (body, { signature = sign(body), provider = "safepay" } = {}) => {
    const call = request(app).post(`/api/v1/payments/webhook/${provider}`).set("Content-Type", "application/json");
    if (signature !== null) call.set("X-SFPY-SIGNATURE", signature);
    return call.send(body);
};

test("an online order waits for payment, and the amount comes from the order", async () => {
    const { order, orderNumber, product, started, tracker, user } = await startPayment();
    assert.equal(order.paymentStatus, "unpaid");
    assert.equal(await getStock(product), 8);

    const { checkoutUrl, ...rest } = started.body.data;
    assert.deepEqual(Object.keys(rest).sort(), ["reference", "status"]);
    const url = new URL(checkoutUrl);
    assert.equal(`${url.origin}${url.pathname}`, "https://sandbox.api.getsafepay.com/embedded/");
    assert.equal(url.searchParams.get("tracker"), tracker.token);
    assert.equal(url.searchParams.get("redirect_url"), `http://localhost/payment/return/${orderNumber}`);

    const [session] = gateway.calls;
    assert.equal(session.data.amount, Math.round(order.pricing.total * 100));
    assert.equal(session.data.currency, "PKR");
    assert.equal(session.headers["X-SFPY-MERCHANT-SECRET"], "test-secret");
    assert.doesNotMatch(JSON.stringify(started.body), /test-secret|sec_test/);

    const saved = await findOrder(orderNumber);
    assert.equal(saved.status, "Pending");
    assert.equal(saved.paymentStatus, "pending");
    assert.equal(saved.paidAt, null);
    assert.equal(gateway.whatsapp, 0); // Not announced before it is paid

    const transaction = await PaymentTransaction.findOne({ orderNumber }).lean();
    assert.equal(String(transaction.user), String(user._id));
    assert.equal(transaction.status, "pending");
});

test("amounts and statuses sent by the client are ignored", async () => {
    const user = await createUser();
    const { order } = await placeOnline(user, { paymentStatus: "paid", paidAt: new Date(), pricing: { total: 1 } });
    assert.equal(order.paymentStatus, "unpaid");
    assert.equal(order.pricing.total, 2250);
    await initiate(user, { orderNumber: order.orderNumber, amount: 1, total: 1, currency: "USD", status: "paid" });
    assert.equal(gateway.calls[0].data.amount, 225000);
    assert.equal(gateway.calls[0].data.currency, "PKR");

    const changed = await placeOnline(user, { expectedTotal: 1 });
    assert.equal(changed.response.status, 409);
});

test("only the customer who ordered can pay for or check an order", async () => {
    const { orderNumber } = await startPayment();
    const stranger = await createUser("customer", "other@example.com");
    assert.equal((await initiate(stranger, { orderNumber })).status, 404);
    assert.equal((await verify(stranger, orderNumber)).status, 404);
    assert.equal((await initiate(undefined, { orderNumber })).status, 401);
    assert.equal((await verify(undefined, orderNumber)).status, 401);
    assert.equal((await verify(await createUser("admin"), orderNumber)).status, 200);
    assert.equal((await placeOnline(undefined)).response.status, 401); // Guests can't choose it
});

test("bad initiation requests are refused", async () => {
    const user = await createUser();
    const cod = (await placeOnline(user, { paymentMethod: "COD" })).order;
    assert.equal((await initiate(user, { orderNumber: cod.orderNumber })).status, 400);
    assert.equal((await initiate(user, {})).status, 400);
    assert.equal((await initiate(user, { orderNumber: { $ne: null } })).status, 400);
    assert.equal((await initiate(user, { orderNumber: "NOPE-1" })).status, 404);
    const { order } = await placeOnline(user);
    assert.equal((await initiate(user, { orderNumber: order.orderNumber, provider: "payfast" })).status, 400);
    await Order.collection.updateOne({ orderNumber: order.orderNumber }, { $set: { createdAt: new Date(Date.now() - 61 * 60 * 1000) } });
    assert.equal((await initiate(user, { orderNumber: order.orderNumber })).status, 409);
    assert.equal(await PaymentTransaction.countDocuments(), 0);
});

test("starting twice, even at once, makes one payment", async () => {
    const user = await createUser();
    const { order: { orderNumber } } = await placeOnline(user);
    const results = await Promise.all([1, 2, 3].map(() => initiate(user, { orderNumber })));
    assert.ok(results.some(({ status }) => status === 200));
    assert.ok(results.every(({ status }) => [200, 409].includes(status)));
    assert.equal(await PaymentTransaction.countDocuments(), 1);
    assert.equal(gateway.trackers.size, 1);

    const again = await initiate(user, { orderNumber });
    assert.equal(again.status, 200);
    assert.equal(gateway.trackers.size, 1); // The same session, with a new link
});

test("without keys or with the feature off, only the other payment methods work", async () => {
    const user = await createUser();
    const { order } = await placeOnline(user);
    const getAvailable = async () => (await send("get", "/settings")).body.data.onlinePaymentAvailable;
    assert.equal(await getAvailable(), true);

    delete process.env.SAFEPAY_SECRET_KEY;
    assert.equal(await getAvailable(), false);
    assert.equal((await initiate(user, { orderNumber: order.orderNumber })).status, 503);
    assert.equal((await placeOnline(user)).response.status, 503);
    assert.equal((await postWebhook("{}")).status, 503);
    assert.equal((await placeOrder([toLine(await createProduct())])).status, 201);

    process.env.SAFEPAY_SECRET_KEY = "test-secret";
    await updateStoreSettings({ features: { onlinePayments: false } });
    assert.equal(await getAvailable(), false);
    assert.equal((await initiate(user, { orderNumber: order.orderNumber })).status, 403);
    assert.equal((await verify(user, order.orderNumber)).status, 403);
    assert.equal((await placeOnline(user)).response.status, 403);
    assert.equal((await postWebhook(toEvent({ token: "track_x" }))).status, 403);
});

test("when Safepay fails or times out, the customer can try again", async () => {
    const user = await createUser();
    const { order: { orderNumber } } = await placeOnline(user);
    for (const failure of [
        Object.assign(new Error("timeout"), { code: "ECONNABORTED" }),
        Object.assign(new Error("500"), { response: { status: 500, data: { secret: "x" } } })
    ]) {
        gateway.fail = () => failure;
        const response = await initiate(user, { orderNumber });
        assert.equal(response.status, 502);
        assert.match(response.body.message, /couldn't reach the payment provider/);
        assert.equal((await findOrder(orderNumber)).paymentStatus, "unpaid");
    }
    gateway.fail = null;
    assert.equal((await initiate(user, { orderNumber })).status, 200);
    assert.equal(await PaymentTransaction.countDocuments(), 1);
});

test("a verified webhook marks the order as paid and announces it once", async () => {
    const { orderNumber, tracker, user } = await startPayment();
    setPaid(tracker);
    const body = toEvent(tracker);
    assert.equal((await postWebhook(body)).status, 200);

    const order = await findOrder(orderNumber);
    assert.equal(order.paymentStatus, "paid");
    assert.equal(order.status, "Confirmed");
    assert.equal(order.paymentProvider, "safepay");
    assert.ok(order.paidAt && order.paymentReference.startsWith("PAY-"));
    assert.deepEqual(order.statusHistory.map(({ status }) => status), ["Pending", "Confirmed"]);

    assert.equal((await postWebhook(body)).body.message, "Already processed");
    await postWebhook(toEvent(tracker)); // Another event about the same payment
    await verify(user, orderNumber);
    const again = await findOrder(orderNumber);
    assert.deepEqual(again.paidAt, order.paidAt);
    assert.equal(again.statusHistory.length, 2);
    assert.equal(await PaymentTransaction.countDocuments(), 1);
    assert.equal(await PaymentEvent.countDocuments(), 2);
    assert.equal(gateway.whatsapp, 1);
    assert.equal((await initiate(user, { orderNumber })).status, 409);

    const transaction = await PaymentTransaction.findOne({ orderNumber }).lean();
    assert.deepEqual(transaction.history.map(({ to }) => to), ["created", "pending", "paid"]);
    assert.equal(transaction.webhookStatus, "processed");
});

test("many webhooks and checks at the same time still pay once", async () => {
    const { orderNumber, tracker, user } = await startPayment();
    setPaid(tracker);
    const same = toEvent(tracker);
    const results = await Promise.all([
        postWebhook(same), postWebhook(same), postWebhook(same), postWebhook(toEvent(tracker)), verify(user, orderNumber), verify(user, orderNumber)
    ]);
    assert.ok(results.every(({ status }) => status === 200), results.map(({ status }) => status).join());
    const order = await findOrder(orderNumber);
    assert.equal(order.paymentStatus, "paid");
    assert.equal(order.statusHistory.filter(({ status }) => status === "Confirmed").length, 1);
    const { history } = await PaymentTransaction.findOne({ orderNumber }).lean();
    assert.equal(history.filter(({ to }) => to === "paid").length, 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(await WhatsAppMessage.countDocuments(), 1);
});

test("webhooks that are unsigned, changed or unreadable do nothing", async () => {
    const { orderNumber, tracker } = await startPayment();
    setPaid(tracker);
    const body = toEvent(tracker);
    assert.equal((await postWebhook(body, { signature: null })).status, 401);
    assert.equal((await postWebhook(body, { signature: sign(body, "wrong") })).status, 401);
    assert.equal((await postWebhook(body.replace("2.0.0", "2.0.1"), { signature: sign(body) })).status, 401);
    assert.equal((await postWebhook(JSON.stringify({ ...JSON.parse(body), version: "2.0.1" }, null, 2), { signature: sign(body) })).status, 401);
    assert.equal((await postWebhook("not json")).status, 400);
    assert.equal((await postWebhook("[]")).status, 400);
    assert.equal((await postWebhook('{"token":{"$ne":1},"type":"x"}')).status, 400);
    assert.equal((await postWebhook(body, { provider: "stripe" })).status, 404);
    assert.equal((await postWebhook(body, { provider: "payfast" })).status, 503);
    assert.equal((await postWebhook(body, { provider: "__proto__" })).status, 404);
    assert.equal((await findOrder(orderNumber)).paymentStatus, "pending");
    assert.equal(await PaymentEvent.countDocuments(), 0);

    // Extra spaces are fine as long as they are the ones that were signed
    const spaced = JSON.stringify(JSON.parse(body), null, 2);
    assert.equal((await postWebhook(spaced)).status, 200);
    assert.equal((await findOrder(orderNumber)).paymentStatus, "paid");
});

test("a signed webhook alone isn't proof: Safepay's own record decides", async () => {
    const { orderNumber, tracker } = await startPayment();
    assert.equal((await postWebhook(toEvent(tracker))).status, 200); // Still TRACKER_STARTED at Safepay
    assert.equal((await findOrder(orderNumber)).paymentStatus, "pending");

    setPaid(tracker);
    gateway.fail = () => Object.assign(new Error("down"), { response: { status: 503 } });
    const event = toEvent(tracker);
    assert.equal((await postWebhook(event)).status, 502); // So that it is sent again
    gateway.fail = null;
    assert.equal((await postWebhook(event)).status, 200);
    assert.equal((await findOrder(orderNumber)).paymentStatus, "paid");
    assert.equal((await postWebhook(toEvent({ token: "track_unknown" }))).body.message, "Ignored");
});

test("checking: pending, paid and expired, whatever the address bar says", async () => {
    const { orderNumber, tracker, user } = await startPayment();
    const pending = await verify(user, `${orderNumber}?status=success&state=TRACKER_ENDED&tracker=${tracker.token}`);
    assert.equal(pending.body.data.paymentStatus, "pending");
    assert.equal(pending.body.data.canRetry, true);
    setPaid(tracker);
    const paid = (await verify(user, orderNumber)).body.data;
    assert.equal(paid.paymentStatus, "paid");
    assert.equal(paid.orderStatus, "Confirmed");

    const other = await startPayment(user);
    other.tracker.state = "TRACKER_EXPIRED";
    const failed = (await verify(user, other.orderNumber)).body.data;
    assert.equal(failed.paymentStatus, "failed");
    assert.equal(failed.canRetry, true);
    assert.equal((await initiate(user, { orderNumber: other.orderNumber })).status, 200); // With a new session
    assert.equal(await PaymentTransaction.countDocuments({ orderNumber: other.orderNumber }), 2);
    assert.equal((await findOrder(other.orderNumber)).paymentStatus, "pending");
});

test("a payment that doesn't match the order is never accepted", async () => {
    const user = await createUser();
    const changes = {
        amount: (tracker) => { tracker.purchase_totals.quote_amount.amount -= 1; tracker.charge.amount.amount -= 1; },
        "charged amount": (tracker) => { tracker.charge.amount.amount = 100; },
        currency: (tracker) => { tracker.purchase_totals.quote_amount.currency = "USD"; },
        "order number": (tracker) => { tracker.metadata.order_id.value = "ST-000000-OTHER"; },
        "missing order number": (tracker) => { delete tracker.metadata; },
        merchant: (tracker) => { tracker.client.api_key = "sec_someone_else"; },
        environment: (tracker) => { tracker.environment = "production"; }
    };
    for (const [name, change] of Object.entries(changes)) {
        const { orderNumber, tracker } = await startPayment(user);
        setPaid(tracker);
        change(tracker);
        await postWebhook(toEvent(tracker));
        const checked = (await verify(user, orderNumber)).body.data;
        assert.equal(checked.paymentStatus, "pending", name);
        assert.equal(checked.needsReview, true, name);
        assert.match((await findOrder(orderNumber)).paymentAlert, /doesn't match/, name);
    }
    // An answer without an amount can't be checked at all
    const { orderNumber, tracker } = await startPayment(user);
    setPaid(tracker);
    delete tracker.purchase_totals;
    assert.equal((await verify(user, orderNumber)).status, 502);
    assert.equal((await findOrder(orderNumber)).paymentStatus, "pending");
});

test("late failures don't undo a payment, and refunds need Safepay's confirmation", async () => {
    const { orderNumber, tracker, user } = await startPayment();
    await postWebhook(toEvent(tracker, "payment.failed", undefined, { category: "insufficient_funds" }));
    assert.equal((await verify(user, orderNumber)).body.data.lastTryDeclined, true);
    assert.equal((await findOrder(orderNumber)).paymentStatus, "pending"); // The session is still open

    setPaid(tracker);
    await postWebhook(toEvent(tracker));
    await postWebhook(toEvent(tracker, "payment.failed"));
    await postWebhook(toEvent(tracker, "payment.refunded")); // Not refunded according to Safepay
    assert.equal((await findOrder(orderNumber)).paymentStatus, "paid");

    for (const state of ["TRACKER_EXPIRED", "TRACKER_PARTIAL_REFUND", "TRACKER_DISPUTED", "TRACKER_SOMETHING_NEW"]) {
        tracker.state = state;
        await postWebhook(toEvent(tracker, "payment.updated"));
        const order = await findOrder(orderNumber);
        assert.equal(order.paymentStatus, "paid", state);
        assert.match(order.paymentAlert, new RegExp(state));
    }
    tracker.state = "TRACKER_REFUNDED";
    await postWebhook(toEvent(tracker, "payment.refunded"));
    assert.equal((await findOrder(orderNumber)).paymentStatus, "refunded");
    tracker.state = "TRACKER_ENDED";
    await postWebhook(toEvent(tracker));
    assert.equal((await findOrder(orderNumber)).paymentStatus, "refunded");
    assert.equal((await initiate(user, { orderNumber })).status, 409);
});

test("an unpaid online order can't be prepared, only cancelled", async () => {
    const admin = await createUser("admin");
    const { order, orderNumber, tracker, product } = await startPayment();
    const setStatus = (status) => send("patch", `/orders/${order._id}/status`, { user: admin, body: { status } });
    for (const status of ["Confirmed", "Processing", "Shipped", "Delivered"]) assert.equal((await setStatus(status)).status, 409);
    assert.equal((await setStatus("Cancelled")).status, 200);
    assert.equal(await getStock(product), 10);

    // The customer still had the payment page open
    setPaid(tracker);
    await postWebhook(toEvent(tracker));
    const late = await findOrder(orderNumber);
    assert.equal(late.status, "Cancelled");
    assert.equal(late.paymentStatus, "paid");
    assert.match(late.paymentAlert, /after this order was cancelled/);
    assert.equal(gateway.whatsapp, 0);
    assert.equal((await send("delete", `/orders/${order._id}`, { user: admin })).status, 409);
});

test("COD orders are confirmed right away and never touch the payment provider", async () => {
    const admin = await createUser("admin");
    const { body: { data: order } } = await placeOrder([toLine(await createProduct())], { whatsappOptIn: true });
    assert.equal(order.paymentMethod, "COD");
    for (const status of ["Confirmed", "Shipped", "Delivered"]) {
        assert.equal((await send("patch", `/orders/${order._id}/status`, { user: admin, body: { status } })).status, 200);
    }
    assert.equal(gateway.calls.length, 0);
    assert.equal((await Order.findById(order._id)).paymentStatus, "unpaid");
    assert.equal(await PaymentTransaction.countDocuments(), 0);
});

test("unpaid orders are cancelled after a while, but never without asking Safepay", async () => {
    const user = await createUser();
    const age = (orderNumber) => Promise.all([
        Order.collection.updateOne({ orderNumber }, { $set: { createdAt: new Date(Date.now() - CANCEL_AFTER_MS - 1000) } }),
        PaymentTransaction.updateOne({ orderNumber }, { sessionExpiresAt: new Date(Date.now() - 1000) })
    ]);
    const [abandoned, paid, unknown, open] = [await startPayment(user), await startPayment(user), await startPayment(user), await startPayment(user)];
    const neverStarted = await placeOnline(user);
    const cod = (await placeOnline(user, { paymentMethod: "COD" })).order;
    for (const { orderNumber } of [abandoned, paid, unknown, neverStarted.order, cod]) await age(orderNumber);
    setPaid(paid.tracker);
    gateway.fail = (path) => path.endsWith(unknown.tracker.token) && new Error("down");

    assert.equal(await cancelUnpaidOrders(), 2);
    const getStatus = async (orderNumber) => (await findOrder(orderNumber)).status;
    assert.equal(await getStatus(abandoned.orderNumber), "Cancelled");
    assert.equal(await getStock(abandoned.product), 10);
    assert.equal(await getStatus(neverStarted.order.orderNumber), "Cancelled");
    assert.equal(await getStatus(paid.orderNumber), "Confirmed");
    assert.equal(await getStatus(unknown.orderNumber), "Pending");
    assert.equal(await getStatus(open.orderNumber), "Pending");
    assert.equal(await getStatus(cod.orderNumber), "Pending");
});

test("customers don't see internal payment notes, and unpaid orders aren't sales", async () => {
    const admin = await createUser("admin");
    const { orderNumber, tracker, user } = await startPayment();
    const getRevenue = async () => (await send("get", "/admin/analytics", { user: admin })).body.data.totalRevenue;
    assert.equal(await getRevenue(), 0);
    setPaid(tracker);
    await verify(user, orderNumber);
    assert.equal(await getRevenue(), 2250);
    const [mine] = (await send("get", "/orders/my-orders", { user })).body.data.orders;
    assert.equal(mine.paymentStatus, "paid");
    assert.ok(!("paymentAlert" in mine) && !("courierStatus" in mine));
    const { text } = await send("get", "/admin/orders/export", { user: admin });
    assert.match(text, /,0,Online \(paid\),Confirmed,/);
});

// --- Recovery: lost webhooks, late money, crashes and refunds ---

const { startUnpaidOrdersJob } = await import("../../src/jobs/unpaidOrders.job.js");
let runJob;
startUnpaidOrdersJob((schedule, run) => { runJob = run; });

const HOUR = 60 * 60 * 1000;
const settle = () => new Promise((resolve) => setTimeout(resolve, 100)); // Messages aren't awaited
const setTransaction = (orderNumber, change) => PaymentTransaction.updateOne({ orderNumber }, change);
// Makes an order old enough to be cancelled, with its payment link expired
const expire = (orderNumber) => Promise.all([
    Order.collection.updateOne({ orderNumber }, { $set: { createdAt: new Date(Date.now() - CANCEL_AFTER_MS - 1000) } }),
    setTransaction(orderNumber, { sessionExpiresAt: new Date(Date.now() - 1000) })
]);
const setOrderStatus = (user, order, status) => send("patch", `/orders/${order._id}/status`, { user, body: { status } });

test("money that arrives after an order expired is found, even if the webhook is lost", async () => {
    const { orderNumber, tracker, product } = await startPayment();
    await expire(orderNumber);
    await runJob();
    assert.equal((await findOrder(orderNumber)).status, "Cancelled");
    assert.equal(await getStock(product), 10);

    setPaid(tracker);
    await setTransaction(orderNumber, { lastCheckedAt: new Date(Date.now() - 7 * HOUR) });
    await runJob();
    const order = await findOrder(orderNumber);
    assert.equal(order.paymentStatus, "paid");
    assert.equal(order.status, "Cancelled");
    assert.match(order.paymentAlert, /Refund it/);
    assert.equal(await getStock(product), 10);
});

test("a payment is confirmed soon without a webhook or the customer coming back", async () => {
    const { orderNumber, tracker } = await startPayment();
    setPaid(tracker);
    await setTransaction(orderNumber, { lastCheckedAt: new Date(Date.now() - 11 * 60 * 1000) });
    await runJob();
    assert.equal((await findOrder(orderNumber)).status, "Confirmed");
});

test("a webhook that is faster than Safepay's own record is followed up", async () => {
    const { orderNumber, tracker } = await startPayment();
    await postWebhook(toEvent(tracker)); // The record still says TRACKER_STARTED
    setPaid(tracker);
    await runJob();
    assert.equal((await findOrder(orderNumber)).paymentStatus, "paid");
});

test("an order isn't cancelled while the customer's money is on hold", async () => {
    const { orderNumber, tracker, product } = await startPayment();
    tracker.state = "TRACKER_AUTHORIZED";
    await expire(orderNumber);
    await runJob();
    const order = await findOrder(orderNumber);
    assert.equal(order.status, "Pending");
    assert.match(order.paymentAlert, /on hold/);
    assert.equal(await getStock(product), 8);

    setPaid(tracker);
    await postWebhook(toEvent(tracker));
    const paid = await findOrder(orderNumber);
    assert.equal(paid.status, "Confirmed");
    assert.equal(paid.paymentAlert, "");
});

test("the store is told when a payment can't be checked for an hour", async () => {
    const { orderNumber } = await startPayment();
    gateway.fail = () => Object.assign(new Error("404"), { response: { status: 404 } }); // For example after switching from sandbox to live
    const check = async () => {
        await setTransaction(orderNumber, { lastCheckedAt: new Date(Date.now() - 11 * 60 * 1000) });
        await runJob();
        return (await findOrder(orderNumber)).paymentAlert;
    };
    assert.equal(await check(), "");
    await setTransaction(orderNumber, { failingSince: new Date(Date.now() - 2 * HOUR) });
    assert.match(await check(), /couldn't be checked/);
    gateway.fail = null;
    assert.equal(await check(), ""); // Solved by itself
});

test("a refund stops an order that isn't sent yet, but not a parcel on its way", async () => {
    const admin = await createUser("admin");
    const refund = async ({ tracker }) => {
        tracker.state = "TRACKER_REFUNDED";
        await postWebhook(toEvent(tracker, "payment.refunded"));
    };
    const early = await startPayment();
    setPaid(early.tracker);
    await postWebhook(toEvent(early.tracker));
    await refund(early);
    const refused = await setOrderStatus(admin, early.order, "Shipped");
    assert.equal(refused.status, 409);
    assert.match(refused.body.message, /refunded/);
    assert.equal((await setOrderStatus(admin, early.order, "Cancelled")).status, 200);

    const late = await startPayment(early.user);
    setPaid(late.tracker);
    await postWebhook(toEvent(late.tracker));
    assert.equal((await setOrderStatus(admin, late.order, "Shipped")).status, 200);
    await refund(late);
    assert.equal((await setOrderStatus(admin, late.order, "Delivered")).status, 200);
});

test("cancelling a paid order reminds the store to refund it", async () => {
    const admin = await createUser("admin");
    const { order, orderNumber, tracker, product } = await startPayment();
    setPaid(tracker);
    await postWebhook(toEvent(tracker));
    await setOrderStatus(admin, order, "Cancelled");
    const cancelled = await findOrder(orderNumber);
    assert.equal(await getStock(product), 10);
    assert.match(cancelled.paymentAlert, /Refund it/);

    await verify(admin, orderNumber); // Still paid, so still to be refunded
    assert.match((await findOrder(orderNumber)).paymentAlert, /Refund it/);
    tracker.state = "TRACKER_REFUNDED";
    await verify(admin, orderNumber); // The refund's webhook was lost
    const refunded = await findOrder(orderNumber);
    assert.equal(refunded.paymentStatus, "refunded");
    assert.equal(refunded.paymentAlert, "");
});

test("a dispute that was settled no longer needs attention", async () => {
    const admin = await createUser("admin");
    const { orderNumber, tracker } = await startPayment();
    setPaid(tracker);
    await postWebhook(toEvent(tracker));
    tracker.state = "TRACKER_DISPUTED";
    await verify(admin, orderNumber);
    assert.match((await findOrder(orderNumber)).paymentAlert, /TRACKER_DISPUTED/);
    tracker.state = "TRACKER_ENDED";
    await verify(admin, orderNumber);
    const order = await findOrder(orderNumber);
    assert.equal(order.paymentAlert, "");
    assert.equal(order.paymentStatus, "paid");
});

test("if the server stops right after a payment, the customer still hears about it, once", async () => {
    const { orderNumber, tracker } = await startPayment();
    setPaid(tracker);
    await postWebhook(toEvent(tracker));
    await settle();
    // As if it had stopped between saving the payment and sending the messages
    await WhatsAppMessage.deleteMany({});
    gateway.whatsapp = 0;
    await setTransaction(orderNumber, { announcedAt: null, verifiedAt: new Date(Date.now() - 10 * 60 * 1000) });
    await Promise.all([runJob(), runJob()]);
    await settle();
    assert.equal(gateway.whatsapp, 1);
    await runJob();
    await settle();
    assert.equal(gateway.whatsapp, 1);
});

test("if the server stops while starting a payment, the customer can start it again", async () => {
    const user = await createUser();
    const { order: { orderNumber } } = await placeOnline(user);
    gateway.fail = () => new Error("down");
    await initiate(user, { orderNumber });
    gateway.fail = null;
    await setTransaction(orderNumber, { lockedUntil: new Date(Date.now() + 30 * 1000) });
    assert.equal((await initiate(user, { orderNumber })).status, 409);
    await setTransaction(orderNumber, { lockedUntil: new Date(Date.now() - 1) });
    assert.equal((await initiate(user, { orderNumber })).status, 200);
    assert.equal(await PaymentTransaction.countDocuments(), 1);
});

test("a cancellation and a payment at the same moment leave stock and order consistent", async () => {
    const admin = await createUser("admin");
    const user = await createUser();
    for (let round = 0; round < 4; round += 1) {
        const { order, orderNumber, tracker, product } = await startPayment(user);
        setPaid(tracker);
        await Promise.all([setOrderStatus(admin, order, "Cancelled"), postWebhook(toEvent(tracker)), verify(user, orderNumber)]);
        const saved = await findOrder(orderNumber);
        assert.equal(saved.status, "Cancelled");
        assert.equal(saved.paymentStatus, "paid");
        assert.match(saved.paymentAlert, /Refund it/);
        assert.equal(await getStock(product), 10);
    }
});

test("two servers expiring the same order return its stock once", async () => {
    const { orderNumber, product } = await startPayment();
    await expire(orderNumber);
    await Promise.all([cancelUnpaidOrders(), cancelUnpaidOrders(), cancelUnpaidOrders()]);
    assert.equal((await findOrder(orderNumber)).status, "Cancelled");
    assert.equal(await getStock(product), 10);
});

test("the last item is sold once, however it is paid for", async () => {
    const user = await createUser();
    const product = await createProduct({ stock: 1 });
    const items = [toLine(product)];
    const results = await Promise.all([
        placeOnline(user, { product, items }), placeOnline(user, { product, items, paymentMethod: "COD" }),
        placeOnline(user, { product, items, paymentMethod: "BANK_TRANSFER" })
    ]);
    assert.equal(results.filter(({ response }) => response.status === 201).length, 1);
    assert.equal(await getStock(product), 0);
});

test("a database that can't protect against double payments is reported", async () => {
    const { checkUniqueIndexes } = await import("../../src/config/db.js");
    const connectionWith = (init) => ({ model: () => ({ init }) });
    assert.deepEqual(await checkUniqueIndexes(["PaymentTransaction"]), []);
    assert.deepEqual(await checkUniqueIndexes(["PaymentTransaction"], connectionWith(async () => { throw new Error("no"); })), ["PaymentTransaction"]);
});
