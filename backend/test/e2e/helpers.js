// Shared setup for end-to-end tests: the app on an in-memory MongoDB.
import crypto from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import axios from "axios";

process.env.NODE_ENV = "development";
process.env.EMAIL_TEST_MODE = "true";
process.env.CORS_ORIGIN = "http://localhost";
process.env.CLIENT_URL = "http://localhost";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.ACCESS_TOKEN_EXPIRY ||= "15m";
process.env.STORE_PLAN = "enterprise";

const { app } = await import("../../src/app.js");
const { User } = await import("../../src/modules/auth/user.model.js");
const { Product } = await import("../../src/modules/products/product.model.js");
const { clearSettingsCache } = await import("../../src/modules/settings/settings.service.js");

let clientIp = 0;

export { app, User, Product };

// Every test starts with an empty database and Turnstile always passing.
export const useDatabase = (name) => {
    let mongo;
    test.before(async () => {
        mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await mongoose.connect(mongo.getUri(), { dbName: name });
        await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    });
    test.after(async () => {
        await mongoose.disconnect();
        await mongo?.stop();
    });
    test.beforeEach(async (t) => {
        clientIp += 1; // Rate limits start fresh for each test
        t.mock.method(axios, "post", async () => ({ data: { success: true } }));
        // Payment, courier and WhatsApp requests: tests that need one replace this
        t.mock.method(axios, "request", async ({ url }) => { throw new Error(`Unexpected request to ${url}`); });
        await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
        clearSettingsCache();
    });
};

export const send = async (method, path, { body, user, prepare } = {}) => {
    const csrf = await request(app).get("/api/v1/auth/csrf-token");
    const cookie = csrf.headers["set-cookie"].find((value) => value.startsWith("csrfToken=")).split(";", 1)[0];
    const call = request(app)[method](`/api/v1${path}`)
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrf.body.data.csrfToken)
        .set("X-Forwarded-For", `10.0.0.${clientIp}`);
    if (user) call.set("Authorization", `Bearer ${user.generateAccessToken()}`);
    prepare?.(call);
    return body === undefined ? call : call.send(body);
};

export const createUser = (role = "customer", email = `${role}@example.com`) =>
    User.create({ name: `Test ${role}`, email, password: "a-test-password", role, isEmailVerified: true });

export const createProduct = ({ stock = 10, ...overrides } = {}) => Product.create({
    name: "Product",
    slug: crypto.randomUUID(),
    description: "Test",
    basePrice: 1000,
    published: true,
    thumbnail: { url: "https://example.com/p.jpg", fileId: "f" },
    variants: [{ colorName: "Oak", colorCode: "#aa8855", images: [], sizes: [{ size: "M", sku: `T-${crypto.randomUUID()}`, stock }] }],
    ...overrides
});

export const toLine = (product, quantity = 1, extra = {}) => ({
    productId: String(product._id),
    name: product.name,
    sku: product.variants[0].sizes[0].sku,
    color: "Oak",
    size: "M",
    quantity,
    image: product.thumbnail.url,
    ...extra
});

const ADDRESS = { address: "1 Test Street", city: "Lahore" };

export const placeOrder = (items, overrides = {}) => send("post", "/orders", {
    body: {
        customerInfo: { name: "Sam Lee", email: "sam@example.com", phone: "03001234567" },
        shippingInfo: ADDRESS,
        billingInfo: ADDRESS,
        items,
        turnstileToken: "token",
        termsAccepted: true,
        ...overrides
    }
});

export const getStock = async (product) => (await Product.findById(product._id)).variants[0].sizes[0].stock;
