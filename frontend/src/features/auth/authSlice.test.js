import assert from "node:assert/strict";
import { test } from "node:test";
import reducer, { logoutSuccess, setCredentials } from "./authSlice.js";

const notice = { message: "Your password was changed." };

test("the message for the sign-in page lasts until the next sign-in", () => {
  let state = reducer(undefined, logoutSuccess({ notice }));
  assert.equal(state.isAuthenticated, false);
  assert.deepEqual(state.notice, notice);
  state = reducer(state, logoutSuccess()); // e.g. a failed session refresh afterwards
  assert.deepEqual(state.notice, notice);
  state = reducer(state, setCredentials({ name: "A" }));
  assert.equal(state.notice, null);
});
