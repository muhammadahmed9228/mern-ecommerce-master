import assert from "node:assert/strict";
import test from "node:test";
import { createCsrfTokenStore, isCsrfError } from "./csrfToken.js";

const createStore = () => {
  let fetches = 0;
  return createCsrfTokenStore(async () => {
    fetches += 1;
    return `token-${fetches}`;
  });
};

test("the token is fetched once and then remembered", async () => {
  const store = createStore();
  assert.deepEqual(await Promise.all([store.get(), store.get()]), ["token-1", "token-1"]);
  assert.equal(await store.get(), "token-1");
});

test("a refused token is replaced once, however many requests used it", async () => {
  const store = createStore();
  const refused = await store.get();
  store.discard(refused);
  assert.equal(await store.get(), "token-2");
  store.discard(refused); // A slower request with the old token
  assert.equal(await store.get(), "token-2");
});

test("a failed fetch is tried again next time", async () => {
  let attempts = 0;
  const store = createCsrfTokenStore(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("offline");
    return "token";
  });
  await assert.rejects(store.get());
  assert.equal(await store.get(), "token");
});

test("only the CSRF check's own 403 leads to a retry", () => {
  const failure = (status, message) => ({ response: { status, data: { message } } });
  assert.equal(isCsrfError(failure(403, "Invalid CSRF token")), true);
  assert.equal(isCsrfError(failure(403, "Access denied. Admin authorization required.")), false);
  assert.equal(isCsrfError(failure(401, "Invalid CSRF token")), false);
  assert.equal(isCsrfError({}), false);
});
