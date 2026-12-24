import assert from "node:assert/strict";
import test from "node:test";
import { getContact } from "./contact.js";

test("only complete contact details are used", () => {
  assert.deepEqual(getContact("sam@exam", "0300"), { email: "", phone: "" });
  assert.deepEqual(getContact(" sam@example.com ", "+92 300-1234567"), { email: "sam@example.com", phone: "+923001234567" });
  assert.deepEqual(getContact(undefined, undefined), { email: "", phone: "" });
});
