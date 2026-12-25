import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import axios from "axios";
import request from "supertest";
import { app, createProduct, createUser, placeOrder, send, toLine, useDatabase } from "./helpers.js";

const { Order } = await import("../../src/modules/orders/order.model.js");
const { notifyOrderPlaced } = await import("../../src/services/whatsapp.service.js");
const { WhatsAppMessage } = await import("../../src/services/whatsappMessage.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("whatsapp-e2e");

const KEYS = { WHATSAPP_TOKEN: "wa-token", WHATSAPP_PHONE_NUMBER_ID: "12345", WHATSAPP_API_VERSION: "v27.0" };
test.after(() => { for (const name of Object.keys(KEYS)) delete process.env[name]; });

let sent;
let logs;

test.beforeEach(async (t) => {
    Object.assign(process.env, KEYS);
    sent = [];
    logs = [];
    t.mock.method(axios, "request", async (config) => {
        sent.push(config);
        return { data: { messages: [{ id: "wamid.1" }] } };
    });
    for (const method of ["log", "warn", "error"]) t.mock.method(console, method, (...args) => logs.push(args.join(" ")));
    await updateStoreSettings({ features: { whatsappNotifications: true } });
});

const order = async (overrides) => (await placeOrder([toLine(await createProduct())], overrides)).body.data;
const settle = () => new Promise((resolve) => setTimeout(resolve, 100)); // Messages aren't awaited

test("opted-in customers get one message for each step", async () => {
    const admin = await createUser("admin");
    const { _id, orderNumber, whatsappOptIn } = await order({ whatsappOptIn: true });
    assert.equal(whatsappOptIn, true);
    await settle();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, "https://graph.facebook.com/v27.0/12345/messages");
    assert.equal(sent[0].headers.Authorization, "Bearer wa-token");
    assert.equal(sent[0].data.to, "+923001234567");
    assert.equal(sent[0].data.template.name, "order_placed");
    assert.deepEqual(sent[0].data.template.components[0].parameters.map(({ text }) => text), ["Sam Lee", orderNumber, "Rs. 1,250"]);

    const setStatus = (status) => send("patch", `/orders/${_id}/status`, { user: admin, body: { status } });
    await setStatus("Shipped");
    await settle();
    assert.equal(sent.length, 1); // Waits for the tracking number
    const fulfillment = { courier: "TCS", trackingNumber: "T-99" };
    await send("patch", `/orders/${_id}/fulfillment`, { user: admin, body: fulfillment });
    await send("patch", `/orders/${_id}/fulfillment`, { user: admin, body: fulfillment });
    await setStatus("Out for Delivery");
    await setStatus("Delivered");
    await setStatus("Delivered");
    await settle();
    assert.deepEqual(sent.map(({ data }) => data.template.name), ["order_placed", "order_dispatched", "order_delivered"]);
    assert.deepEqual(sent[1].data.template.components[0].parameters.slice(2).map(({ text }) => text), ["TCS", "T-99"]);
    assert.equal(await WhatsAppMessage.countDocuments({ status: "accepted" }), 3);
});

test("nothing is sent without a clear yes, the feature or a usable number", async () => {
    for (const whatsappOptIn of [undefined, false, "true", 1, null]) assert.equal((await order({ whatsappOptIn })).whatsappOptIn, false);
    await order({ whatsappOptIn: true, customerInfo: { name: "Ann", email: "ann@example.com", phone: "+44 7911 123456" } });
    await updateStoreSettings({ features: { whatsappNotifications: false } });
    const { _id, whatsappOptIn } = await order({ whatsappOptIn: true });
    assert.equal(whatsappOptIn, false);
    await Order.updateOne({ _id }, { whatsappOptIn: true });
    await notifyOrderPlaced(await Order.findById(_id));
    await settle();
    assert.equal(sent.length, 0);
});

test("without credentials the order still works and the skipped message is logged", async () => {
    delete process.env.WHATSAPP_TOKEN;
    await order({ whatsappOptIn: true });
    await settle();
    assert.equal(sent.length, 0);
    assert.ok(logs.some((line) => line.includes("WHATSAPP_TOKEN")));
});

test("a failing WhatsApp never fails the order or leaks details", async (t) => {
    t.mock.method(axios, "request", async (config) => {
        sent.push(config);
        throw Object.assign(new Error("Bad"), { config, response: { status: 400, data: { error: { code: 132001 } } } });
    });
    const placed = await order({ whatsappOptIn: true });
    assert.equal(placed.status, "Pending");
    await settle();
    const message = await WhatsAppMessage.findOne({ order: placed._id });
    assert.equal(message.status, "failed");
    assert.equal(message.error, "HTTP 400, code 132001");
    assert.doesNotMatch(logs.join("\n"), /wa-token|3001234567/);
});

test("the same event at the same time is sent once", async () => {
    const { _id } = await order();
    await Order.updateOne({ _id }, { whatsappOptIn: true });
    const saved = await Order.findById(_id);
    const results = await Promise.all([1, 2, 3, 4].map(() => notifyOrderPlaced(saved)));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(sent.length, 1);
});

// --- What happened to a message after WhatsApp accepted it ---

const WEBHOOK = "/api/v1/whatsapp/webhook";
const WEBHOOK_KEYS = { WHATSAPP_APP_SECRET: "app-secret", WHATSAPP_WEBHOOK_VERIFY_TOKEN: "verify-me" };
const useWebhook = (t) => {
    Object.assign(process.env, WEBHOOK_KEYS);
    t.after(() => { for (const name of Object.keys(WEBHOOK_KEYS)) delete process.env[name]; });
};
const toStatuses = (...statuses) => JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: { statuses: statuses.map((status) => ({ id: "wamid.1", recipient_id: "923001234567", ...status })) } }] }]
});
const sign = (body, secret = "app-secret") => `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
const postStatus = (body, signature = sign(body)) =>
    request(app).post(WEBHOOK).set("Content-Type", "application/json").set("X-Hub-Signature-256", signature).send(body);

test("Meta can confirm the webhook address with the agreed word only", async (t) => {
    const subscribe = (token) => request(app).get(WEBHOOK).query({ "hub.mode": "subscribe", "hub.challenge": "12345", "hub.verify_token": token });
    assert.equal((await subscribe("verify-me")).status, 503); // Not set up
    useWebhook(t);
    const accepted = await subscribe("verify-me");
    assert.equal(accepted.status, 200);
    assert.equal(accepted.text, "12345");
    assert.match(accepted.headers["content-type"], /text\/plain/);
    assert.equal((await subscribe("guess")).status, 403);
    assert.equal((await subscribe(["verify-me", "verify-me"])).status, 403);
});

test("deliveries and failures are recorded, in any order, and only from Meta", async (t) => {
    useWebhook(t);
    const { _id } = await order({ whatsappOptIn: true });
    await settle();
    const find = () => WhatsAppMessage.findOne({ order: _id }).lean();
    assert.equal((await postStatus(toStatuses({ status: "delivered" }), sign("x"))).status, 401);
    assert.equal((await postStatus(toStatuses({ status: "delivered" }), sign(toStatuses({ status: "delivered" }), "other"))).status, 401);
    assert.equal((await find()).status, "accepted");

    assert.equal((await postStatus(toStatuses({ status: "delivered" }))).status, 200);
    await postStatus(toStatuses({ status: "sent" })); // Arrives late
    assert.equal((await find()).status, "delivered");
    await postStatus(toStatuses({ status: "read" }, { status: "delivered" }));
    assert.equal((await find()).status, "read");

    await WhatsAppMessage.updateOne({ order: _id }, { status: "sent" });
    await postStatus(toStatuses({ status: "failed", errors: [{ code: 131049, title: "Not delivered" }] }));
    assert.equal((await find()).status, "failed");
    assert.equal((await find()).error, "code 131049");
    for (const body of ["{}", "[]", '{"entry":"x"}', toStatuses({ id: { $ne: null }, status: "read" }), toStatuses({ id: "wamid.unknown", status: "read" })]) {
        assert.equal((await postStatus(body)).status, 200, body); // Others would be sent again for a week
    }
    assert.equal((await postStatus("not json")).status, 400);
    assert.equal((await find()).status, "failed");
    assert.doesNotMatch(logs.join("\n"), /923001234567/);
});
