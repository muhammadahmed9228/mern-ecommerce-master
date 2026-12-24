import assert from "node:assert/strict";
import test from "node:test";

let copies = 0;
const load = async (storage) => {
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true, writable: true });
  copies += 1;
  return import(`./consent.js?copy=${copies}`);
};
const createStorage = (values = {}) => ({ getItem: (key) => values[key] ?? null, setItem: (key, value) => { values[key] = value; } });
const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };

test("visitors are asked until they answer, and the answer is remembered", async () => {
  const storage = createStorage();
  const consent = await load(storage);
  assert.deepEqual([consent.getConsent(), consent.shouldAskConsent()], [null, true]);
  consent.setConsent("declined");
  assert.deepEqual([consent.getConsent(), consent.shouldAskConsent()], ["declined", false]);
  assert.equal((await load(storage)).getConsent(), "declined");
});

test("anything else in storage doesn't count as an answer", async () => {
  assert.equal((await load(createStorage({ trackingConsent: "yes" }))).getConsent(), null);
});

test("the choice can be reopened without losing the earlier answer", async () => {
  const consent = await load(createStorage());
  let calls = 0;
  const stop = consent.subscribeToConsent(() => { calls += 1; });
  consent.setConsent("accepted");
  consent.reopenConsent();
  assert.deepEqual([consent.getConsent(), consent.shouldAskConsent(), calls], ["accepted", true, 2]);
  stop();
  consent.setConsent("declined");
  assert.deepEqual([consent.shouldAskConsent(), calls], [false, 2]);
});

test("the answer still counts for this visit when storage is blocked", async () => {
  const consent = await load(blocked);
  assert.equal(consent.shouldAskConsent(), true);
  consent.setConsent("accepted");
  assert.deepEqual([consent.getConsent(), consent.shouldAskConsent()], ["accepted", false]);
});
