import assert from "node:assert/strict";
import test from "node:test";
import { Resend } from "resend";
import { createProduct, placeOrder, Product, send, toLine, useDatabase } from "./helpers.js";

const { AbandonedCart } = await import("../../src/modules/abandonedCarts/abandonedCart.model.js");
const { ReminderOptOut } = await import("../../src/modules/abandonedCarts/reminderOptOut.model.js");
const { sendCartReminders } = await import("../../src/modules/abandonedCarts/abandonedCart.service.js");
const { startAbandonedCartJob } = await import("../../src/jobs/abandonedCart.job.js");
const { BundleRule } = await import("../../src/modules/bundles/bundleRule.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

const HOUR = 60 * 60 * 1000;
const CHECKOUT_ID = "checkout-0123456789";

useDatabase("abandoned-carts-e2e");

const save = (items, overrides = {}) => send("post", "/abandoned-carts", {
    body: { checkoutId: CHECKOUT_ID, email: "Sam@Example.com", phone: "", items, ...overrides }
});
const restore = (token) => send("get", `/abandoned-carts/restore/${token}`);
const later = (hours) => new Date(Date.now() + hours * HOUR);

test("both endpoints and the reminders are off with the feature", async () => {
    const product = await createProduct();
    await save([toLine(product)]);
    const { recoveryToken } = await AbandonedCart.findOne();
    await updateStoreSettings({ features: { abandonedCart: false } });

    assert.equal((await save([toLine(product)])).status, 403);
    assert.equal((await restore(recoveryToken)).status, 403);
    assert.equal(await sendCartReminders(later(2)), 0);
});

test("saving uses the store's prices, never returns the token, and updates one cart per checkout", async () => {
    const product = await createProduct({ discount: 10 });
    const first = await save([toLine(product, 2, { unitPrice: 1, name: "Fake" })]);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.data, {});

    const [saved] = await AbandonedCart.find().lean();
    assert.equal(saved.email, "sam@example.com");
    assert.equal(saved.subtotal, 1800);
    assert.equal(saved.items[0].name, "Product");
    assert.match(saved.recoveryToken, /^[a-f0-9]{64}$/);

    assert.equal((await save([toLine(product, 1)], { phone: "+92 300 1234567" })).status, 200);
    const [updated, ...others] = await AbandonedCart.find().lean();
    assert.equal(others.length, 0);
    assert.equal(updated.subtotal, 900);
    assert.equal(updated.phone, "+923001234567");
    assert.equal(updated.recoveryToken, saved.recoveryToken);
});

test("invalid carts are rejected", async () => {
    const line = toLine(await createProduct());
    for (const [items, overrides] of [
        [[line], { email: "", phone: "" }], [[line], { email: "nope" }], [[line], { phone: "12" }],
        [[line], { checkoutId: "short" }], [[line], { checkoutId: { $ne: "" } }], [[], {}], ["x", {}],
        [[{ ...line, quantity: -1 }], {}], [[{ ...line, productId: { $ne: null } }], {}]
    ]) {
        assert.equal((await save(items, overrides)).status, 400, JSON.stringify([items, overrides]));
    }
    assert.equal(await AbandonedCart.countDocuments(), 0);
});

test("restoring returns current prices and leaves out what can't be bought", async () => {
    const [kept, soldOut] = await Promise.all([createProduct({ name: "Kept", stock: 5 }), createProduct({ name: "Gone" })]);
    await save([toLine(kept, 4), toLine(soldOut)]);
    await Product.updateOne({ _id: kept._id }, { $set: { basePrice: 1500, "variants.0.sizes.0.stock": 3 } });
    await Product.updateOne({ _id: soldOut._id }, { $set: { "variants.0.sizes.0.stock": 0 } });

    const { recoveryToken } = await AbandonedCart.findOne();
    const response = await restore(recoveryToken);
    assert.equal(response.status, 200);
    assert.equal(response.body.data.unavailableCount, 1);
    const [item, ...others] = response.body.data.items;
    assert.equal(others.length, 0);
    assert.deepEqual([item.name, item.basePrice, item.quantity, item.stock], ["Kept", 1500, 3, 3]);

    assert.equal((await restore("0".repeat(64))).status, 404);
});

test("a bundle is restored while its offer runs, and as single items afterwards", async () => {
    const products = await Promise.all([createProduct({ name: "A" }), createProduct({ name: "B" })]);
    const rule = await BundleRule.create({
        title: "Pair", slug: "pair", minItems: 2, discountType: "percent", discountValue: 20, eligibleProductIds: products.map(({ _id }) => _id)
    });
    const bundle = { ruleId: String(rule._id), groupId: "g1", title: "Fake", discountType: "percent", discountValue: 99 };
    await save(products.map((product) => toLine(product, 1, { bundle })));
    const { recoveryToken } = await AbandonedCart.findOne();

    const active = (await restore(recoveryToken)).body.data.items;
    assert.deepEqual(active.map((item) => item.bundle), Array(2).fill({ ...bundle, title: "Pair", discountValue: 20 }));

    await BundleRule.updateOne({ _id: rule._id }, { isActive: false });
    assert.ok((await restore(recoveryToken)).body.data.items.every((item) => !item.bundle));
});

test("one reminder goes out after an hour, and none to a cart that is new, old, or has no email", async () => {
    const line = toLine(await createProduct());
    await save([line]);
    await save([line], { checkoutId: "phone-only-0123456789", email: "", phone: "03001234567" });

    assert.equal(await sendCartReminders(later(0.9)), 0);
    assert.equal(await sendCartReminders(later(80)), 0);
    assert.equal(await sendCartReminders(later(1.1)), 1);
    assert.ok((await AbandonedCart.findOne({ checkoutId: CHECKOUT_ID })).reminderSentAt);
    assert.equal(await sendCartReminders(later(1.2)), 0);

    // Another cart from the same address within a week
    await save([line], { checkoutId: "second-cart-0123456789" });
    assert.equal(await sendCartReminders(later(2)), 0);
});

// Emails to these addresses fail; the others are collected
const failEmailsTo = (t, ...addresses) => {
    const savedKey = process.env.RESEND_API_KEY;
    Object.assign(process.env, { EMAIL_TEST_MODE: "false", RESEND_API_KEY: "re_test" });
    const log = t.mock.method(console, "error", () => {});
    t.mock.method(console, "log", () => {});
    const tried = [];
    t.mock.method(Object.getPrototypeOf(new Resend("re_test").emails), "send", async ({ to }) => {
        tried.push(to);
        return addresses.includes(to) ? { data: null, error: { message: `${to} bounced` } } : { data: { id: "1" }, error: null };
    });
    t.after(() => {
        process.env.EMAIL_TEST_MODE = "true";
        if (savedKey === undefined) delete process.env.RESEND_API_KEY;
        else process.env.RESEND_API_KEY = savedKey;
    });
    return { tried, log, recover: () => addresses.splice(0) };
};

test("a reminder that couldn't be sent is tried again an hour later", async (t) => {
    await save([toLine(await createProduct())]);
    const { log, recover } = failEmailsTo(t, "sam@example.com");
    assert.equal(await sendCartReminders(later(2)), 0);
    assert.equal((await AbandonedCart.findOne()).reminderSentAt, null);
    assert.doesNotMatch(JSON.stringify(log.mock.calls.map((call) => call.arguments)), /sam@/);

    recover();
    assert.equal(await sendCartReminders(later(2.5)), 0);
    assert.equal(await sendCartReminders(later(3.1)), 1);
});

test("a failing address is tried three times in all, across its carts", async (t) => {
    const line = toLine(await createProduct());
    await save([line]);
    await save([line], { checkoutId: "second-cart-0123456789" });
    const { tried } = failEmailsTo(t, "sam@example.com");
    for (let hours = 2; hours < 40; hours += 0.5) await sendCartReminders(later(hours));
    assert.equal(tried.length, 3);

    // Nor for a later cart, but a corrected address on the same cart works
    await save([line], { checkoutId: "third-cart-0123456789" });
    assert.equal(await sendCartReminders(later(2)), 0);
    assert.equal(tried.length, 3);
    await save([line], { email: "sam.lee@example.com" });
    assert.equal(await sendCartReminders(later(2)), 1);
    assert.equal(tried[3], "sam.lee@example.com");
});

test("carts that can't be emailed don't keep others waiting", async (t) => {
    const line = toLine(await createProduct());
    await save([line], { checkoutId: "waiting-cart-0123456789", email: "waiting@example.com" });
    const waiting = await AbandonedCart.findOne().lean();
    const [reminded, optedOut] = ["reminded@example.com", "opted-out@example.com"];
    const copy = (email, index, extra) => ({
        ...waiting, _id: undefined, checkoutId: `copy-${email}-${index}`, recoveryToken: `${email}-${index}`, email,
        createdAt: later(1), updatedAt: later(1), ...extra
    });
    await ReminderOptOut.create({ email: optedOut });
    await AbandonedCart.insertMany([
        copy(reminded, "sent", { reminderSentAt: new Date() }),
        ...Array.from({ length: 100 }, (_, index) => copy(index % 2 ? reminded : optedOut, index))
    ].map(({ _id, ...cart }) => cart), { timestamps: false });
    const { tried } = failEmailsTo(t);

    assert.equal(await sendCartReminders(later(2.1)), 0); // These 100 are newer, so they come first
    assert.equal(await sendCartReminders(later(2.2)), 1);
    assert.deepEqual(tried, ["waiting@example.com"]);
});

test("placing an order marks the customer's carts as recovered, by email or phone", async () => {
    const product = await createProduct();
    const line = toLine(product);
    await save([line], { email: "sam@example.com" });
    await save([line], { checkoutId: "by-phone-0123456789", email: "", phone: "0300 1234567" });
    await save([line], { checkoutId: "someone-else-0123456789", email: "other@example.com" });

    assert.equal((await placeOrder([line])).status, 201);
    const open = await AbandonedCart.find({ recovered: false }).lean();
    assert.deepEqual(open.map(({ email }) => email), ["other@example.com"]);
    const { recoveryToken } = await AbandonedCart.findOne({ checkoutId: CHECKOUT_ID });
    assert.equal((await restore(recoveryToken)).status, 404);

    // A save that arrives after the order doesn't lead to a reminder
    await save([line], { email: "sam@example.com" });
    await AbandonedCart.deleteOne({ email: "other@example.com" });
    assert.equal(await sendCartReminders(later(2)), 0);
});

test("the job runs through an injected scheduler, so no timer is left behind", async () => {
    await save([toLine(await createProduct())]);
    await AbandonedCart.updateMany({}, { $set: { updatedAt: later(-2) } }, { timestamps: false });
    let run;
    const task = startAbandonedCartJob((expression, handler) => {
        run = handler;
        return { expression };
    });
    assert.equal(task.expression, "*/10 * * * *");
    await run();
    assert.ok((await AbandonedCart.findOne()).reminderSentAt);
});

test("the reminder links to an opt-out that stops every later reminder", async (t) => {
    const line = toLine(await createProduct());
    await save([line]);
    const { recoveryToken } = await AbandonedCart.findOne();

    const savedEnv = { ...process.env };
    t.after(() => { process.env = savedEnv; });
    Object.assign(process.env, { EMAIL_TEST_MODE: "false", RESEND_API_KEY: "re_test" });
    const emails = t.mock.method(Object.getPrototypeOf(new Resend("re_test").emails), "send", async () => ({ data: { id: "1" }, error: null }));
    assert.equal(await sendCartReminders(later(2)), 1);
    const [email] = emails.mock.calls[0].arguments;
    const link = `http://localhost/unsubscribe/${recoveryToken}`;
    assert.ok(email.html.includes(`href="${link}"`));
    assert.equal(email.headers["List-Unsubscribe"], `<${link}>`);

    // Also after the order was placed, and with the feature switched off
    await AbandonedCart.updateMany({}, { recovered: true });
    await updateStoreSettings({ features: { abandonedCart: false } });
    const unsubscribe = (token) => send("post", `/abandoned-carts/unsubscribe/${token}`, { body: {} });
    assert.equal((await unsubscribe("0".repeat(64))).status, 404);
    assert.equal((await unsubscribe(recoveryToken)).status, 200);
    assert.equal((await unsubscribe(recoveryToken)).status, 200);

    await updateStoreSettings({ features: { abandonedCart: true } });
    await AbandonedCart.deleteMany({});
    await save([line], { checkoutId: "after-opt-out-0123456789" });
    await save([line], { checkoutId: "someone-else-0123456789", email: "other@example.com" });
    assert.equal(await sendCartReminders(later(2)), 1);
    assert.deepEqual(emails.mock.calls.map((call) => call.arguments[0].to), ["sam@example.com", "other@example.com"]);
});
