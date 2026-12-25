import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { payfastProvider } from "../src/modules/payments/providers/payfast.provider.js";
import { safepayProvider } from "../src/modules/payments/providers/safepay.provider.js";
import { describeProviderError, toMinorUnits } from "../src/modules/payments/utils/payment.utils.js";

const SECRET = "test-webhook-secret";

test("amounts become whole minor units, without rounding errors", () => {
    assert.equal(toMinorUnits(100, "PKR"), 10000);
    assert.equal(toMinorUnits(1250.5, "PKR"), 125050);
    assert.equal(toMinorUnits(19.99, "USD"), 1999);
    assert.equal(toMinorUnits(1.15, "PKR"), 115);
    assert.equal(toMinorUnits(123456.78, "PKR"), 12345678);
    for (const amount of [0, -5, NaN, Infinity, "100", null, 10.005]) assert.throws(() => toMinorUnits(amount, "PKR"));
    assert.throws(() => toMinorUnits(100, "JPY"), /Unsupported currency/);
});

test("the webhook signature covers the exact bytes", (t) => {
    process.env.SAFEPAY_WEBHOOK_SECRET = SECRET;
    t.after(() => { delete process.env.SAFEPAY_WEBHOOK_SECRET; });
    const body = Buffer.from('{"token": "evt_1",  "type":"payment.succeeded"}');
    const signature = crypto.createHmac("sha512", SECRET).update(body).digest("hex");
    const isValid = (raw, value) => safepayProvider.isSignatureValid(raw, { "x-sfpy-signature": value });

    assert.equal(isValid(body, signature), true);
    assert.equal(isValid(Buffer.from(JSON.stringify(JSON.parse(body))), signature), false); // Same data, other bytes
    assert.equal(isValid(body, undefined), false);
    assert.equal(isValid(body, ""), false);
    assert.equal(isValid(body, "zz"), false);
    assert.equal(isValid(body, `${signature}00`), false);
    assert.equal(isValid(body, signature.slice(0, -2)), false);
    assert.equal(isValid(body, crypto.createHmac("sha512", "other").update(body).digest("hex")), false);
});

test("logged provider errors never hold the request or the answer", () => {
    const error = Object.assign(new Error("fail"), { config: { headers: { "X-SFPY-MERCHANT-SECRET": "s3cret" } }, response: { status: 500, data: "4242" } });
    assert.equal(describeProviderError(error), "HTTP 500");
    assert.equal(describeProviderError(Object.assign(new Error("x"), { code: "ECONNABORTED" })), "ECONNABORTED");
});

test("PayFast has every function, but can't be used", async () => {
    assert.deepEqual(Object.keys(payfastProvider).sort(), Object.keys(safepayProvider).sort());
    assert.equal(payfastProvider.isConfigured(), false);
    await assert.rejects(payfastProvider.createSession({}), /not available/);
    await assert.rejects(payfastProvider.fetchPayment("x"), /not available/);
    assert.equal(payfastProvider.isSignatureValid(Buffer.from("{}"), {}), false);
});

test("a signature over the compact JSON is accepted too, as in Safepay's own SDKs", (t) => {
    process.env.SAFEPAY_WEBHOOK_SECRET = SECRET;
    t.after(() => { delete process.env.SAFEPAY_WEBHOOK_SECRET; });
    const body = Buffer.from('{ "token": "evt_1", "data": {"name": "Zoë", "url": "https://a.test/b"} }');
    const compact = '{"token":"evt_1","data":{"name":"Zo\\u00eb","url":"https://a.test/b"}}'; // PHP and Python escape other alphabets
    const sign = (text, secret = SECRET) => crypto.createHmac("sha512", secret).update(text).digest("hex");
    const isValid = (value, raw = body) => safepayProvider.isSignatureValid(raw, { "x-sfpy-signature": value });
    assert.equal(isValid(sign(compact)), true);
    assert.equal(isValid(sign(compact, "other")), false);
    assert.equal(isValid(sign(compact), Buffer.from(body.toString().replace("evt_1", "evt_2"))), false);
    assert.equal(isValid(sign("x"), Buffer.from("not json")), false);
});

test("test payments aren't accepted in production by accident", (t) => {
    const saved = { ...process.env };
    t.after(() => { process.env = saved; });
    Object.assign(process.env, { NODE_ENV: "production", SAFEPAY_API_KEY: "k", SAFEPAY_SECRET_KEY: "s", SAFEPAY_WEBHOOK_SECRET: "w" });
    for (const [environment, allowed, expected] of [["", "", false], ["sandbox", "", false], ["sandbox", "true", true], ["production", "", true], ["live", "", true]]) {
        Object.assign(process.env, { SAFEPAY_ENV: environment, SAFEPAY_ALLOW_SANDBOX: allowed });
        assert.equal(safepayProvider.isConfigured(), expected, `${environment} ${allowed}`);
    }
});
