import assert from "node:assert/strict";
import test from "node:test";
import { Resend } from "resend";
import { getOrderConfirmationTemplate, getOrderStatusUpdateTemplate } from "../src/utils/emailTemplates.js";

const HTML = `<a href="https://evil.example">Click</a>`;
const order = {
    orderNumber: "ST-1",
    status: "Shipped",
    paymentMethod: "COD",
    customerInfo: { name: HTML, email: "sam@example.com" },
    items: [{ name: HTML, color: HTML, size: HTML, quantity: 1, unitPrice: 100 }],
    pricing: { subtotal: 100, discount: 0, shippingCost: 0, total: 100 }
};

test("customer text can't add HTML to order emails", () => {
    for (const html of [getOrderConfirmationTemplate(order, HTML), getOrderStatusUpdateTemplate(order)]) {
        assert.doesNotMatch(html, /<a /);
        assert.match(html, /&lt;a href=&quot;https:\/\/evil\.example&quot;&gt;Click&lt;\/a&gt;/);
    }
});

test("nor to the new-order email for the store", async (t) => {
    const saved = { ...process.env };
    t.after(() => { process.env = saved; });
    Object.assign(process.env, { ADMIN_EMAIL: "admin@example.com", RESEND_API_KEY: "re_test", EMAIL_TEST_MODE: "false" });
    const settings = await import("../src/modules/settings/storeSettings.model.js");
    t.mock.method(settings.StoreSettings, "findOne", () => ({ lean: async () => null }));
    const send = t.mock.method(Object.getPrototypeOf(new Resend("re_test").emails), "send", async () => ({ data: { id: "1" }, error: null }));

    const { sendAdminNewOrderNotification } = await import("../src/services/email.service.js");
    await sendAdminNewOrderNotification(order);
    assert.equal(send.mock.callCount(), 1);
    assert.doesNotMatch(send.mock.calls[0].arguments[0].html, /<a /);
});
