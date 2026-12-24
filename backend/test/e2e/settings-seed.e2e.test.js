import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

process.env.NODE_ENV = "development";
process.env.EMAIL_TEST_MODE = "true";
process.env.CORS_ORIGIN = "http://localhost";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.ACCESS_TOKEN_EXPIRY ||= "15m";
process.env.STORE_NAME = "Test Store";
process.env.STORE_PLAN = "standard";
process.env.ADMIN_EMAIL = "Admin@Example.com";
process.env.ADMIN_PASSWORD = "a-strong-password";

const { app } = await import("../../src/app.js");
const { seed } = await import("../../scripts/seed.js");
const { User } = await import("../../src/modules/auth/user.model.js");
const { StoreSettings } = await import("../../src/modules/settings/storeSettings.model.js");
const { clearSettingsCache } = await import("../../src/modules/settings/settings.service.js");

let mongo;

test.before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { dbName: "store-settings-e2e" });
});

test.after(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

test.beforeEach(async () => {
    await Promise.all([User.deleteMany({}), StoreSettings.deleteMany({})]);
    clearSettingsCache();
});

const patchSettings = async (body, user) => {
    const csrf = await request(app).get("/api/v1/auth/csrf-token");
    const cookie = csrf.headers["set-cookie"].find((value) => value.startsWith("csrfToken=")).split(";", 1)[0];
    const call = request(app).patch("/api/v1/settings").set("Cookie", cookie).set("X-CSRF-Token", csrf.body.data.csrfToken);
    if (user) call.set("Authorization", `Bearer ${user.generateAccessToken()}`);
    return call.send(body);
};

test("seed creates a working admin and settings, and is safe to repeat", async () => {
    await seed();
    process.env.ADMIN_PASSWORD = "a-different-password";
    await seed();
    process.env.ADMIN_PASSWORD = "a-strong-password";

    const admins = await User.find({ role: "admin" });
    assert.equal(admins.length, 1);
    assert.equal(admins[0].email, "admin@example.com");
    assert.equal(admins[0].isEmailVerified, true);
    assert.equal(await admins[0].isPasswordCorrect("a-strong-password"), true);
    assert.equal(await StoreSettings.countDocuments(), 1);
});

test("seed refuses to promote an existing customer", async () => {
    await User.create({ name: "Customer", email: "admin@example.com", password: "customer-pass" });
    await assert.rejects(seed(), /already exists as a customer/);
    assert.equal((await User.findOne({ email: "admin@example.com" })).role, "customer");
});

test("settings work before seeding", async () => {
    const response = await request(app).get("/api/v1/settings");
    assert.equal(response.status, 200);
    assert.equal(response.body.data.storeName, "Test Store");
    assert.equal(response.body.data.features.coupons, true);
    assert.equal(response.body.data.features.photoReviews, false);
    assert.equal(response.body.data.freeShippingThreshold, 5000);
});

test("only admins can change settings, and disabled features are blocked", async () => {
    await seed();
    const admin = await User.findOne({ role: "admin" });
    const customer = await User.create({ name: "Customer", email: "c@example.com", password: "customer-pass" });

    assert.equal((await patchSettings({ features: { announcements: false } })).status, 401);
    assert.equal((await patchSettings({ features: { announcements: false } }, customer)).status, 403);
    assert.equal((await request(app).get("/api/v1/announcements/active")).status, 200);

    const updated = await patchSettings({ features: { announcements: false } }, admin);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.features.announcements, false);
    assert.equal(updated.body.data.features.coupons, true);
    assert.equal((await request(app).get("/api/v1/announcements/active")).status, 403);
});

test("invalid feature updates are rejected", async () => {
    await seed();
    const admin = await User.findOne({ role: "admin" });
    assert.equal((await patchSettings({ features: { nope: true } }, admin)).status, 400);
    assert.equal((await patchSettings({ features: { wishlist: "yes" } }, admin)).status, 400);
    assert.equal((await patchSettings({ freeShippingThreshold: -1 }, admin)).status, 400);
    assert.equal((await patchSettings({ freeShippingThreshold: "5000" }, admin)).status, 400);
    assert.equal((await patchSettings({ freeShippingThreshold: 0 }, admin)).body.data.freeShippingThreshold, 0);
    const planLimited = await patchSettings({ features: { multiCurrency: true } }, admin);
    assert.equal(planLimited.status, 400);
    assert.match(planLimited.body.message, /enterprise plan/);
});

test("currency rates have defaults, are public, and only take valid changes", async () => {
    await seed();
    const admin = await User.findOne({ role: "admin" });
    const defaults = { PKR: 1, USD: 0.0036, GBP: 0.0028, AED: 0.0132 };
    assert.deepEqual((await request(app).get("/api/v1/settings")).body.data.currencyRates, defaults);

    const updated = await patchSettings({ currencyRates: { USD: 0.004 } }, admin);
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.body.data.currencyRates, { ...defaults, USD: 0.004 });
    assert.equal((await request(app).get("/api/v1/settings")).body.data.currencyRates.USD, 0.004);

    // Rates saved for rupees mean nothing once prices are in another currency
    process.env.STORE_CURRENCY = "USD";
    try {
        const { currency, currencyRates } = (await request(app).get("/api/v1/settings")).body.data;
        assert.deepEqual([currency, currencyRates.USD, currencyRates.PKR], ["USD", 1, 277.778]);
    } finally {
        delete process.env.STORE_CURRENCY;
    }

    for (const currencyRates of [{ EUR: 1 }, { USD: 0 }, { USD: -1 }, { USD: "0.004" }, { USD: null }, { PKR: 2 }, [], "x"]) {
        assert.equal((await patchSettings({ currencyRates }, admin)).status, 400, JSON.stringify(currencyRates));
    }
});

test("the admin view describes every feature and is admin-only", async () => {
    await seed();
    const admin = await User.findOne({ role: "admin" });
    assert.equal((await request(app).get("/api/v1/settings/admin")).status, 401);

    const { body } = await request(app).get("/api/v1/settings/admin").set("Authorization", `Bearer ${admin.generateAccessToken()}`);
    const find = (name) => body.data.featureCatalog.find((feature) => feature.name === name);
    assert.equal(body.data.plan, "standard");
    assert.deepEqual(find("wishlist"), { name: "wishlist", plan: "standard", inPlan: true, built: true });
    assert.deepEqual(find("shoppableLookbook"), { name: "shoppableLookbook", plan: "pro", inPlan: false, built: true });
    assert.equal(find("multiCurrency").built, true);
    assert.ok(body.data.featureCatalog.every((feature) => feature.built));
});
