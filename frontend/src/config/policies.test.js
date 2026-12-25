import assert from "node:assert/strict";
import test from "node:test";
import { getPrivacyPolicy, getShippingPolicy } from "./policies.js";

const read = (options) => JSON.stringify(getPrivacyPolicy(options));

test("the privacy policy mentions tracking and reminders only if the store uses them", () => {
  const plain = read();
  assert.match(plain, /don't use advertising or analytics cookies/);
  assert.doesNotMatch(plain, /Meta Pixel|Google Analytics|reminder|undefined/i);

  const tracked = read({ trackingServices: ["Google Analytics", "Meta Pixel"] });
  assert.match(tracked, /Google Analytics and Meta Pixel/);
  assert.match(tracked, /Cookie choices/);
  assert.doesNotMatch(tracked, /reminder|don't use advertising/i);

  const reminding = read({ cartReminders: true });
  assert.match(reminding, /Cart Reminders/);
  assert.match(reminding, /unsubscribe link/);
  assert.match(reminding, /90 days/);
});

test("headings stay unique, since the page uses them as keys", () => {
  const headings = getPrivacyPolicy({ trackingServices: ["Meta Pixel"], cartReminders: true }).sections.map(({ heading }) => heading);
  assert.equal(new Set(headings).size, headings.length);
});

test("the shipping policy states the store's own delivery time, charge and free delivery", () => {
  const readShipping = (options) => JSON.stringify(getShippingPolicy(options));
  const text = readShipping({ shipping: { cost: 300, minDays: 3, maxDays: 7 }, freeShippingThreshold: 5000 });
  assert.match(text, /3–7 business days/);
  assert.match(text, /Rs\. 300/);
  assert.match(text, /Rs\. 5,000/);
  assert.doesNotMatch(text, /undefined|NaN|\bkg\b/i);

  // Before the settings have loaded, and with free delivery off
  assert.doesNotMatch(readShipping({}), /undefined|NaN|Rs\. 0/);
  assert.doesNotMatch(readShipping({ shipping: { cost: 300, minDays: 3, maxDays: 7 }, freeShippingThreshold: 0 }), /Rs\. 0/);
});

test("the privacy policy names the payment provider and WhatsApp only while they are used", () => {
  assert.doesNotMatch(read(), /Payment Provider|\(Meta\)|automatic order updates/);
  assert.match(read({ onlinePayments: true }), /Payment Provider.*never receive or store/);
  assert.match(read({ whatsappUpdates: true }), /automatic order updates.*WhatsApp \(Meta\)/);
});
