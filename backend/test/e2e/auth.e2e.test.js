import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import axios from "axios";
import { OAuth2Client } from "google-auth-library";
import { Resend } from "resend";
import request from "supertest";
import { app, createUser, send, useDatabase, User } from "./helpers.js";

process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret";
process.env.REFRESH_TOKEN_EXPIRY ||= "7d";

useDatabase("auth");

const hash = (token) => crypto.createHash("sha256").update(token).digest("hex");
const login = (email, password) => send("post", "/auth/login", { body: { email, password, turnstileToken: "t" } });
const forgot = (email, body = {}) => send("post", "/auth/forgot-password", { body: { email, turnstileToken: "t", ...body } });
const reset = (token, newPassword) => send("post", `/auth/reset-password/${token}`, { body: { newPassword } });

const mockGoogle = (t, payload) => t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
    getPayload: () => ({ email_verified: true, name: "Real Owner", picture: null, sub: "google-1", ...payload })
}));

// Collects the emails instead of sending them
const captureEmails = (t) => {
    const emails = [];
    process.env.EMAIL_TEST_MODE = "false";
    process.env.RESEND_API_KEY ||= "re_test";
    const { emails: client } = new Resend("re_test");
    t.mock.method(Object.getPrototypeOf(client), "send", async (email) => {
        emails.push(email);
        return { data: { id: "1" }, error: null };
    });
    t.after(() => { process.env.EMAIL_TEST_MODE = "true"; });
    return emails;
};
const getResetToken = (email) => email.html.match(/reset-password\/([0-9a-f]+)/)[1];
const waitFor = async (check) => {
    for (let i = 0; i < 100 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(check());
};

test("Google sign-in drops the password of an account whose email was never verified", async (t) => {
    const attacker = await User.create({
        name: "Attacker", email: "victim@example.com", password: "attacker-password", phone: "1", isEmailVerified: false
    });
    mockGoogle(t, { email: "Victim@example.com" });
    assert.equal((await login("victim@example.com", "attacker-password")).status, 403);

    const google = await send("post", "/auth/google", { body: { token: "g" } });
    assert.equal(google.status, 200);
    assert.equal(google.body.data.user.name, "Real Owner");

    assert.equal((await login("victim@example.com", "attacker-password")).status, 401);
    const user = await User.findById(attacker._id);
    assert.equal(user.password, undefined);
    assert.equal(user.phone, undefined);
    assert.equal(user.isEmailVerified, true);
    assert.equal(user.tokenVersion, 1);
    assert.equal((await send("get", "/auth/me", { user: attacker })).status, 401);
});

test("Google sign-in keeps the password of a verified account", async (t) => {
    await createUser("customer", "sam@example.com");
    mockGoogle(t, { email: "sam@example.com" });
    assert.equal((await send("post", "/auth/google", { body: { token: "g" } })).status, 200);
    assert.equal((await login("sam@example.com", "a-test-password")).status, 200);
});

test("Google accounts with an unverified email are refused", async (t) => {
    mockGoogle(t, { email: "sam@example.com", email_verified: false });
    assert.equal((await send("post", "/auth/google", { body: { token: "g" } })).status, 401);
    assert.equal(await User.countDocuments(), 0);
});

test("the emailed link resets the password once, whatever the email's casing", async (t) => {
    const emails = captureEmails(t);
    const user = await User.create({ name: "Sam", email: "sam@example.com", password: "old-password", isEmailVerified: false });

    assert.equal((await forgot("  SAM@Example.com ")).status, 200);
    await waitFor(() => emails.length === 1);
    assert.equal(emails[0].to, "sam@example.com");
    assert.match(emails[0].html, /href="http:\/\/localhost\/reset-password\/[0-9a-f]{40}"/);

    const token = getResetToken(emails[0]);
    assert.equal((await reset(token, "short")).status, 400);
    assert.equal((await reset(token, { length: 9 })).status, 400);
    assert.equal((await reset("0".repeat(40), "new-password")).status, 400);
    assert.equal((await reset(token, "new-password")).status, 200);
    assert.equal((await reset(token, "other-password")).status, 400);

    assert.equal((await login("sam@example.com", "old-password")).status, 401);
    assert.equal((await login("sam@example.com", "new-password")).status, 200); // Also verifies the email
    assert.equal((await send("get", "/auth/me", { user })).status, 401); // Older sessions end
});

test("an expired reset link is refused", async (t) => {
    const emails = captureEmails(t);
    const user = await createUser();
    await forgot(user.email);
    await waitFor(() => emails.length === 1);
    await User.updateOne({ _id: user._id }, { $set: { forgotPasswordExpiry: new Date(Date.now() - 1000) } });
    assert.equal((await reset(getResetToken(emails[0]), "new-password")).status, 400);
});

test("an account gets one reset email in two minutes, and its link keeps working", async (t) => {
    const emails = captureEmails(t);
    const user = await createUser();
    const answers = await Promise.all([forgot(user.email), forgot(user.email), forgot("nobody@example.com")]);
    assert.deepEqual(new Set(answers.map(({ status, body }) => `${status} ${body.message}`)).size, 1);
    await waitFor(() => emails.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(emails.length, 1);
    const { forgotPasswordToken } = await User.findById(user._id).select("+forgotPasswordToken");
    assert.equal(forgotPasswordToken, hash(getResetToken(emails[0])));

    await User.updateOne({ _id: user._id }, { $set: { forgotPasswordExpiry: new Date(Date.now() + 12 * 60 * 1000) } });
    await forgot(user.email);
    await waitFor(() => emails.length === 2);
});

test("every reset request counts towards the limit, and needs the security check", async (t) => {
    assert.equal((await forgot("not-an-email")).status, 400);
    assert.equal((await forgot("nobody@example.com", { turnstileToken: undefined })).status, 400);
    t.mock.method(axios, "post", async () => ({ data: { success: false } }));
    assert.equal((await forgot("nobody@example.com")).status, 400);
    t.mock.method(axios, "post", async () => ({ data: { success: true } }));
    assert.equal((await forgot("nobody@example.com")).status, 200);
    assert.equal((await forgot("nobody@example.com")).status, 200);
    assert.equal((await forgot("nobody@example.com")).status, 429);
});

test("wrong current passwords are limited per account", async () => {
    const [user, other] = [await createUser(), await createUser("customer", "other@example.com")];
    const change = (as) => send("post", "/auth/change-password", { user: as, body: { oldPassword: "wrong", newPassword: "new-password" } });
    for (let i = 0; i < 10; i += 1) assert.equal((await change(user)).status, 400);
    assert.equal((await change(user)).status, 429);
    assert.equal((await change(other)).status, 400);
});

test("no response contains token hashes", async () => {
    const admin = await createUser("admin");
    const user = await createUser();
    await forgot(user.email);
    const signedIn = await login(user.email, "a-test-password");
    const me = await send("get", "/auth/me", { user });
    const customers = await send("get", "/customers", { user: admin });
    assert.equal(customers.body.data.customers.length, 1);
    for (const { status, body } of [signedIn, me, customers]) {
        assert.equal(status, 200);
        assert.doesNotMatch(JSON.stringify(body), /"(password|refreshToken\w*|\w*(Password|Verification)(Token|Expiry))"/);
    }
});

test("tabs share one CSRF token, and an invalid one is replaced", async () => {
    const get = (cookie) => request(app).get("/api/v1/auth/csrf-token").set("Cookie", cookie ? [`csrfToken=${cookie}`] : []);
    const { csrfToken } = (await get()).body.data;
    assert.match(csrfToken, /^[0-9a-f]{64}$/);
    assert.equal((await get(csrfToken)).body.data.csrfToken, csrfToken);
    assert.notEqual((await get("chosen-by-someone")).body.data.csrfToken, "chosen-by-someone");
});
