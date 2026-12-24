import assert from "node:assert/strict";
import test from "node:test";
import { getDefaultBankTransferDiscount, getDefaultCurrencyRates, getDefaultFreeShippingThreshold, getMarket } from "../src/config/store.config.js";
import { getConfigProblems } from "../src/config/startupCheck.js";
import { toCourierPhone } from "../src/modules/orders/order.export.js";
import { getOrderConfirmationTemplate } from "../src/utils/emailTemplates.js";
import { maskEmails } from "../src/utils/maskEmail.js";
import { formatMoney, getUnitPrice } from "../src/utils/money.js";

const NAMES = ["STORE_COUNTRY", "STORE_CURRENCY", "STORE_CURRENCY_SYMBOL", "STORE_PHONE_CODE"];
const useMarket = (t, values) => {
    const saved = NAMES.map((name) => [name, process.env[name]]);
    const restore = () => saved.forEach(([name, value]) => (value === undefined ? delete process.env[name] : (process.env[name] = value)));
    NAMES.forEach((name) => delete process.env[name]);
    Object.assign(process.env, values);
    t.after(restore);
};
const order = {
    orderNumber: "ST-1", customerInfo: { name: "Sam" }, paymentMethod: "COD",
    items: [{ name: "Vase", color: "Oak", size: "M", quantity: 1, unitPrice: 1234.5 }],
    pricing: { subtotal: 1234.5, discount: 100, shippingCost: 250, total: 1384.5 }
};

test("without settings the store sells in Pakistan, in rupees", (t) => {
    useMarket(t, {});
    assert.deepEqual([getMarket().country, getMarket().currency], ["Pakistan", "PKR"]);
    assert.deepEqual([1234567, 1234.5, 0, -100].map(formatMoney), ["Rs. 1,234,567", "Rs. 1,234.5", "Rs. 0", "-Rs. 100"]);
    assert.deepEqual(getDefaultCurrencyRates(), { PKR: 1, USD: 0.0036, GBP: 0.0028, AED: 0.0132 });
    assert.deepEqual([getDefaultFreeShippingThreshold(), getDefaultBankTransferDiscount()], [5000, 100]);
    assert.match(getOrderConfirmationTemplate(order, "Shop"), /-Rs\. 100</);
});

test("another country and currency reach prices, emails, rates and phone numbers", (t) => {
    useMarket(t, { STORE_COUNTRY: "United Kingdom", STORE_CURRENCY: "gbp", STORE_PHONE_CODE: "+44" });
    assert.deepEqual([1234.5, 100].map(formatMoney), ["£1,234.50", "£100.00"]);
    const html = getOrderConfirmationTemplate(order, "Shop");
    assert.match(html, /£1,384\.50/);
    assert.doesNotMatch(html, /Rs\.|PKR/);
    const rates = getDefaultCurrencyRates();
    assert.deepEqual([Object.keys(rates), rates.GBP, rates.USD], [["GBP", "PKR", "USD", "AED"], 1, 1.28571]);
    assert.deepEqual([getDefaultFreeShippingThreshold(), getDefaultBankTransferDiscount()], [0, 0]);
    assert.equal(toCourierPhone("+44 7700 900123"), "07700900123");
    assert.equal(toCourierPhone("07700 900123"), "07700900123");
});

test("a currency without known rates still works on its own", (t) => {
    useMarket(t, { STORE_CURRENCY: "SEK", STORE_CURRENCY_SYMBOL: "kr" });
    assert.equal(formatMoney(99), "kr 99.00");
    assert.deepEqual(getDefaultCurrencyRates(), { SEK: 1 });
});

test("phone numbers stay international without a calling code, and get no 0 in the US", (t) => {
    useMarket(t, { STORE_COUNTRY: "Spain" });
    assert.equal(toCourierPhone("+34 600 123 456"), "34600123456");
    process.env.STORE_PHONE_CODE = "1";
    assert.equal(toCourierPhone("+1 (212) 555-0123"), "2125550123");
});

test("unit prices are whole cents", () => {
    assert.equal(getUnitPrice({ basePrice: 999, discount: 33 }), 669.33);
    assert.equal(getUnitPrice({ basePrice: 100.05, priceVariation: 0.1, discount: 15 }), 85.13);
    assert.equal(getUnitPrice({ basePrice: 1000 }), 1000);
});

test("wrong market settings are reported", () => {
    const problems = (env) => getConfigProblems(env).filter((problem) => /TIMEZONE|CURRENCY/.test(problem));
    assert.equal(problems({}).length, 0);
    assert.equal(problems({ STORE_TIMEZONE: "Europe/London", STORE_CURRENCY: "USD", SHIPPING_FLAT_RATE: "5" }).length, 0);
    assert.deepEqual(problems({ STORE_TIMEZONE: "London", STORE_CURRENCY: "$", SHIPPING_FLAT_RATE: "5" }).map((text) => text.split(" ")[0]), ["STORE_TIMEZONE", "STORE_CURRENCY"]);
    assert.match(problems({ STORE_CURRENCY: "USD" })[0], /^SHIPPING_FLAT_RATE must be set/);
});

test("email addresses are masked, also inside other text", () => {
    assert.equal(maskEmails("sam.lee+1@example.com"), "s***@example.com");
    assert.equal(maskEmails('Could not send to "sam@example.com", (a@b.co)'), 'Could not send to "s***@example.com", (a***@b.co)');
    assert.equal(maskEmails(undefined), "");
});
