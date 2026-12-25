import assert from "node:assert/strict";
import test from "node:test";
import { toWhatsAppNumber } from "../src/services/whatsapp.service.js";

test("Pakistani mobile numbers get one international form", () => {
    for (const phone of ["03001234567", "923001234567", "+923001234567", "0300-1234567", " +92 300 1234567 ", "(0300) 123 4567"]) {
        assert.equal(toWhatsAppNumber(phone), "+923001234567", phone);
    }
});

test("anything else is refused", () => {
    for (const phone of ["", null, undefined, "12345", "0300123456", "030012345678", "02134567890", "+447911123456", "3001234567", "+9203001234567", "0300abc4567", "++923001234567", "92+3001234567"]) {
        assert.equal(toWhatsAppNumber(phone), null, String(phone));
    }
});
