import assert from "node:assert/strict";
import test from "node:test";
import { getPrivacyPolicy } from "./policies.js";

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
