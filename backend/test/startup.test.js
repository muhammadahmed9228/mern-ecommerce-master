import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { getCookieOptions, getTokenCookieOptions } from "../src/config/cookies.js";
import { checkTransactionSupport } from "../src/config/db.js";
import { checkConfig, getAddOnWarnings, getConfigProblems } from "../src/config/startupCheck.js";
import { createShutdown } from "../src/utils/shutdown.js";

const VALID = {
    NODE_ENV: "production",
    MONGODB_URI: "mongodb+srv://db.test/shop",
    ACCESS_TOKEN_SECRET: "f00d1",
    ACCESS_TOKEN_EXPIRY: "15m",
    REFRESH_TOKEN_SECRET: "f00d2",
    REFRESH_TOKEN_EXPIRY: "7d",
    CLIENT_URL: "https://shop.test",
    CORS_ORIGIN: "https://shop.test",
    TURNSTILE_SECRET_KEY: "0x4AAAAAAA",
    RESEND_API_KEY: "re_abc",
    EMAIL_FROM: "orders@shop.test",
    IMAGEKIT_PUBLIC_KEY: "public_abc",
    IMAGEKIT_PRIVATE_KEY: "private_abc",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/shop"
};

const withEnv = (t, values) => {
    const saved = { ...process.env };
    t.after(() => { process.env = saved; });
    Object.assign(process.env, values);
};

test("production starts only with real values", () => {
    assert.deepEqual(getConfigProblems(VALID), []);
    assert.doesNotThrow(() => checkConfig({ ...VALID, STORE_PLAN: " Pro ", COOKIE_SAME_SITE: "lax" }));

    for (const [change, name] of [
        [{ ACCESS_TOKEN_SECRET: "" }, "ACCESS_TOKEN_SECRET"],
        [{ REFRESH_TOKEN_SECRET: "your_refresh_token_secret" }, "REFRESH_TOKEN_SECRET"],
        [{ EMAIL_FROM: "orders@example.com" }, "EMAIL_FROM"],
        [{ GOOGLE_CLIENT_ID: "your_google_client_id.apps.googleusercontent.com" }, "GOOGLE_CLIENT_ID"],
        [{ TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA" }, "TURNSTILE_SECRET_KEY"],
        [{ STORE_PLAN: "enterprize" }, "STORE_PLAN"],
        [{ COOKIE_SAME_SITE: "sometimes" }, "COOKIE_SAME_SITE"]
    ]) {
        assert.throws(() => checkConfig({ ...VALID, ...change }), new RegExp(name));
        assert.equal(getConfigProblems({ ...VALID, ...change }).length, 1);
    }
});

test("the values themselves are never printed, and development only warns", (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    assert.throws(() => checkConfig({ ...VALID, RESEND_API_KEY: "your_private_thing" }), (error) => !error.message.includes("private_thing"));
    checkConfig({ NODE_ENV: "development", STORE_PLAN: "enterprize" });
    assert.equal(warn.mock.callCount(), 1);
});

test("a database without transactions stops production and warns elsewhere", async (t) => {
    const connectTo = (hello) => ({ db: { admin: () => ({ command: async () => hello }) } });
    const warn = t.mock.method(console, "warn", () => {});
    withEnv(t, { NODE_ENV: "production" });
    await checkTransactionSupport(connectTo({ setName: "rs0" }));
    await checkTransactionSupport(connectTo({ msg: "isdbgrid" }));
    await assert.rejects(checkTransactionSupport(connectTo({})), /replica set/);
    process.env.NODE_ENV = "development";
    await checkTransactionSupport(connectTo({}));
    assert.equal(warn.mock.callCount(), 1);
});

test("login cookies last as long as their token, and SameSite can be set", (t) => {
    withEnv(t, { NODE_ENV: "production", COOKIE_SAME_SITE: "" });
    assert.deepEqual(getCookieOptions(), { httpOnly: true, secure: true, sameSite: "none" });
    process.env.COOKIE_SAME_SITE = "Lax";
    assert.equal(getCookieOptions().sameSite, "lax");
    const { maxAge } = getTokenCookieOptions(jwt.sign({}, "secret", { expiresIn: "7d" }));
    assert.ok(Math.abs(maxAge - 7 * 24 * 60 * 60 * 1000) < 2000);

    Object.assign(process.env, { NODE_ENV: "development", COOKIE_SAME_SITE: "none" });
    assert.equal(getCookieOptions().secure, true);
});

test("shutdown stops the jobs, then the server, then the database, once", async () => {
    const steps = [];
    const shutdown = createShutdown({
        jobs: [{ stop: () => steps.push("jobs") }],
        server: { close: (done) => setTimeout(() => { steps.push("server"); done(); }, 10) },
        disconnect: async () => steps.push("database")
    });
    await Promise.all([shutdown(), shutdown()]);
    assert.deepEqual(steps, ["jobs", "server", "database"]);
});

test("a request that never ends can't block the shutdown", async (t) => {
    t.mock.method(console, "error", () => {});
    await new Promise((resolve) => {
        createShutdown({ server: { close: () => {} }, disconnect: () => {}, timeout: 10, forceExit: resolve })();
    });
});

test("half-finished add-ons are named, without stopping the server or showing a key", () => {
    assert.deepEqual(getAddOnWarnings({}), []);
    const warnings = getAddOnWarnings({ SAFEPAY_API_KEY: "sec_private", SAFEPAY_SECRET_KEY: "private", SAFEPAY_ENV: "production", POSTEX_API_TOKEN: "private" });
    assert.deepEqual(warnings, [
        "Online payments: stays off until SAFEPAY_WEBHOOK_SECRET is set", "PostEx booking: stays off until POSTEX_PICKUP_ADDRESS_CODE is set"
    ]);
    const keys = { NODE_ENV: "production", SAFEPAY_API_KEY: "a", SAFEPAY_SECRET_KEY: "b", SAFEPAY_WEBHOOK_SECRET: "c" };
    assert.match(getAddOnWarnings(keys).join(), /SAFEPAY_ENV is sandbox/);
    assert.match(getAddOnWarnings({ ...keys, SAFEPAY_ALLOW_SANDBOX: "true" }).join(), /Use it only for a test store/);
    assert.deepEqual(getAddOnWarnings({ ...keys, SAFEPAY_ENV: "live" }), []);
});
