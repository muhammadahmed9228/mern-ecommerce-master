import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import request from "supertest";
import { app, createUser, send, useDatabase, User } from "./helpers.js";

process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret";
process.env.REFRESH_TOKEN_EXPIRY ||= "7d";

const { Session } = await import("../../src/modules/auth/session.model.js");
const { startSession } = await import("../../src/modules/auth/session.service.js");
const { changeAdminPassword } = await import("../../scripts/changeAdminPassword.js");

useDatabase("sessions-e2e");

const PASSWORD = "a-test-password";
const readCookies = (response) => Object.fromEntries((response.headers["set-cookie"] || [])
    .map((cookie) => cookie.split(";", 1)[0].split("=")));

// A browser with its own cookies
const createBrowser = () => {
    const jar = {};
    const call = async (method, path, body, cookies = jar) => {
        const response = await send(method, path, {
            body,
            prepare: (pending) => pending.set("Cookie", [...String(pending.get("Cookie")).split("; "),
                ...Object.entries(cookies).map(([name, value]) => `${name}=${value}`)].join("; "))
        });
        for (const [name, value] of Object.entries(readCookies(response))) {
            if (value) jar[name] = value;
            else delete jar[name];
        }
        return response;
    };
    return {
        jar,
        call,
        login: (email, password = PASSWORD) => call("post", "/auth/login", { email, password, turnstileToken: "t" }),
        refresh: (refreshToken = jar.refreshToken) => call("post", "/auth/refresh", {}, { refreshToken }),
        isSignedIn: async () => (await call("get", "/auth/me")).status === 200
    };
};

const age = (seconds) => Session.updateMany({}, { $set: { rotatedAt: new Date(Date.now() - seconds * 1000) } });

test("two devices stay signed in side by side, and signing out ends only one", async () => {
    const user = await createUser();
    const [phone, laptop] = [createBrowser(), createBrowser()];
    assert.equal((await phone.login(user.email)).status, 200);
    assert.equal((await laptop.login(user.email)).status, 200);
    assert.notEqual(phone.jar.refreshToken, laptop.jar.refreshToken);
    assert.equal((await phone.refresh()).status, 200);
    assert.equal((await laptop.refresh()).status, 200);

    const copy = { ...phone.jar };
    assert.equal((await phone.call("post", "/auth/logout", {})).status, 200);
    assert.deepEqual(phone.jar, {});
    // Also with copies of the cookies
    assert.equal((await laptop.call("get", "/auth/me", undefined, copy)).status, 401);
    assert.equal((await createBrowser().refresh(copy.refreshToken)).status, 401);
    assert.equal(await laptop.isSignedIn(), true);
    assert.equal((await laptop.refresh()).status, 200);
});

test("tabs that refresh at the same time all get the same new token", async () => {
    const browser = createBrowser();
    await browser.login((await createUser()).email);
    const old = browser.jar.refreshToken;

    const answers = await Promise.all(Array.from({ length: 5 }, () => createBrowser().refresh(old)));
    assert.deepEqual(answers.map(({ status }) => status), Array(5).fill(200));
    const tokens = new Set(answers.map((answer) => readCookies(answer).refreshToken));
    assert.equal(tokens.size, 1);
    assert.ok(!tokens.has(old));
    assert.equal((await browser.refresh([...tokens][0])).status, 200);
});

test("an old refresh token is refused after the grace period, and ends its session", async () => {
    const browser = createBrowser();
    await browser.login((await createUser()).email);
    const old = browser.jar.refreshToken;
    await browser.refresh();
    await age(59);
    assert.equal((await createBrowser().refresh(old)).status, 200);

    await age(61);
    const refused = await createBrowser().refresh(old);
    assert.equal(refused.status, 401);
    assert.equal(refused.body.message, "Invalid or expired refresh token");
    assert.ok(refused.headers["set-cookie"].some((cookie) => cookie.startsWith("refreshToken=;")));
    assert.equal(await browser.isSignedIn(), false);
    assert.equal((await browser.refresh(browser.jar.refreshToken)).status, 401);
});

test("changing the password signs out every device", async () => {
    const user = await createUser();
    const [here, there] = [createBrowser(), createBrowser()];
    await here.login(user.email);
    await there.login(user.email);
    assert.equal((await here.call("post", "/auth/change-password", { oldPassword: PASSWORD, newPassword: "another-password" })).status, 200);
    assert.deepEqual(here.jar, {});
    assert.equal(await there.isSignedIn(), false);
    assert.equal((await there.refresh()).status, 401);
    assert.equal(await Session.countDocuments(), 0);
    assert.equal((await here.login(user.email, "another-password")).status, 200);
});

// As sent by email. Returns the token in the link.
const createResetLink = async (user) => {
    const token = user.createPasswordResetToken();
    await user.save();
    return token;
};
const useResetLink = (token) => createBrowser().call("post", `/auth/reset-password/${token}`, { newPassword: "from-the-old-link" });

test("changing the password cancels a reset link that was sent before", async () => {
    const user = await createUser();
    const token = await createResetLink(user);
    const browser = createBrowser();
    await browser.login(user.email);
    assert.equal((await browser.call("post", "/auth/change-password", { oldPassword: PASSWORD, newPassword: "another-password" })).status, 200);
    assert.equal((await useResetLink(token)).status, 400);
    assert.equal((await browser.login(user.email, "another-password")).status, 200);
});

test("npm run admin:password replaces the password and ends all access from before", async () => {
    const NEW_PASSWORD = "a-new-admin-password";
    const [admin, customer] = [await createUser("admin"), await createUser()];
    const token = await createResetLink(admin);
    const [office, phone, shopper] = [createBrowser(), createBrowser(), createBrowser()];
    await office.login(admin.email);
    await phone.login(admin.email);
    await shopper.login(customer.email);
    assert.equal((await office.call("get", "/admin/dashboard")).status, 200);
    const signedInBefore = await User.findById(admin._id);

    await changeAdminPassword(" Admin@Example.com ", NEW_PASSWORD);

    for (const browser of [office, phone]) {
        const copy = { ...browser.jar };
        assert.equal((await browser.call("get", "/admin/dashboard", undefined, copy)).status, 401);
        assert.equal((await createBrowser().refresh(copy.refreshToken)).status, 401);
    }
    // A sign-in with the old password that was under way during the change
    const late = await startSession(signedInBefore);
    assert.equal((await phone.call("get", "/admin/dashboard", undefined, late)).status, 401);
    assert.equal((await createBrowser().refresh(late.refreshToken)).status, 401);

    assert.equal((await useResetLink(token)).status, 400);
    assert.equal((await createBrowser().login(admin.email)).status, 401);
    assert.equal((await office.login(admin.email, NEW_PASSWORD)).status, 200);
    assert.equal((await office.call("get", "/admin/dashboard")).status, 200);
    assert.equal(await shopper.isSignedIn(), true);
});

test("npm run admin:password refuses weak or reused passwords and other accounts", async (t) => {
    const [admin, customer] = [await createUser("admin"), await createUser()];
    const browser = createBrowser();
    await browser.login(admin.email);
    const before = process.env.ADMIN_PASSWORD;
    process.env.ADMIN_PASSWORD = "the-one-in-the-env-file";
    t.after(() => {
        if (before === undefined) delete process.env.ADMIN_PASSWORD;
        else process.env.ADMIN_PASSWORD = before;
    });

    for (const [email, password, reason] of [
        [admin.email, "too-short", /at least 12/],
        [admin.email, undefined, /at least 12/],
        [admin.email, "x".repeat(73), /at most 72/],
        [admin.email, PASSWORD, /current password/],
        [admin.email, process.env.ADMIN_PASSWORD, /current password/],
        [customer.email, "a-new-admin-password", /no admin/],
        ["nobody@example.com", "a-new-admin-password", /no admin/],
        [undefined, "a-new-admin-password", /ADMIN_EMAIL/]
    ]) await assert.rejects(changeAdminPassword(email, password), reason);

    assert.equal(await browser.isSignedIn(), true);
    assert.equal((await User.findById(admin._id)).tokenVersion, 0);
    assert.equal(await (await User.findById(customer._id)).isPasswordCorrect(PASSWORD), true);
});

test("a session from before the password change can't be used even if it was left behind", async () => {
    const user = await createUser();
    const browser = createBrowser();
    await browser.login(user.email);
    await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
    assert.equal((await browser.refresh()).status, 401);
});

test("an account keeps its ten newest sessions", async () => {
    const user = await createUser();
    const oldest = createBrowser();
    await oldest.login(user.email);
    await age(3600);
    await Session.insertMany(Array.from({ length: 9 }, () => ({
        _id: crypto.randomUUID(), user: user._id, tokenVersion: 0, rotatedAt: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() + 1e6)
    })));
    assert.equal(await oldest.isSignedIn(), true);
    assert.equal((await createBrowser().login(user.email)).status, 200);
    assert.equal(await Session.countDocuments(), 10);
    assert.equal(await oldest.isSignedIn(), false);
});

test("tokens from before sessions existed are swapped once, also by two tabs at a time", async () => {
    const user = await createUser();
    const old = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET, { expiresIn: "7d" });
    await User.updateOne({ _id: user._id }, { $set: { refreshTokenHash: crypto.createHash("sha256").update(old).digest("hex") } });
    const tabs = [createBrowser(), createBrowser()];
    assert.deepEqual((await Promise.all(tabs.map((tab) => tab.refresh(old)))).map(({ status }) => status), [200, 200]);
    assert.equal(tabs[0].jar.refreshToken, tabs[1].jar.refreshToken);
    assert.equal(await Session.countDocuments(), 1);
    await age(61);
    assert.equal((await createBrowser().refresh(old)).status, 401);
    assert.equal((await tabs[0].refresh()).status, 200);
});

test("refresh tokens that are missing, forged or for someone else are refused", async () => {
    const [user, other] = [await createUser(), await createUser("customer", "other@example.com")];
    const browser = createBrowser();
    await browser.login(user.email);
    const { sid } = jwt.decode(browser.jar.refreshToken);
    const sign = (payload, secret = process.env.REFRESH_TOKEN_SECRET) => jwt.sign(payload, secret, { expiresIn: "7d" });
    for (const token of ["", "x", sign({ _id: user._id, sid, generation: 0 }, "wrong"), sign({ _id: other._id, sid, generation: 0 })]) {
        assert.equal((await createBrowser().refresh(token)).status, 401);
    }
});

test("an ended session counts as a guest where signing in is optional", async () => {
    const admin = await createUser("admin");
    const browser = createBrowser();
    await browser.login(admin.email);
    const isAdmin = async (cookies) => "collectionCounts" in (await browser.call("get", "/products", undefined, cookies)).body.data;
    const copy = { ...browser.jar };
    assert.equal(await isAdmin(copy), true);
    await User.updateOne({ _id: admin._id }, { $inc: { tokenVersion: 1 } });
    assert.equal(await isAdmin(copy), false);
});

test("unknown API addresses answer with a JSON 404", async () => {
    for (const path of ["/api/v1/nothing", "/api/nothing"]) {
        const response = await request(app).get(path);
        assert.equal(response.status, 404);
        assert.equal(response.body.success, false);
        assert.equal(response.body.message, "This API endpoint does not exist");
    }
});
