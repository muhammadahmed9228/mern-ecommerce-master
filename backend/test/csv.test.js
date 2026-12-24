import assert from "node:assert/strict";
import test from "node:test";
import { generateOrdersCsv, toCourierPhone } from "../src/modules/orders/order.export.js";
import { toCsv, toCsvCell } from "../src/utils/csv.js";

test("cells that a spreadsheet would run as a formula become plain text", () => {
    for (const value of ["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1", "  =1", "\uFF1D1+1"]) {
        assert.match(toCsvCell(value), /^"?'/, JSON.stringify(value));
    }
    assert.equal(toCsvCell('=HYPERLINK("http://x.test","Hi")'), `"'=HYPERLINK(""http://x.test"",""Hi"")"`);
    assert.equal(toCsvCell(-5), "-5"); // Real numbers stay numbers
    assert.equal(toCsvCell("A-1 = fine"), "A-1 = fine");
});

test("commas, quotes and line breaks are quoted, and the file opens as UTF-8", () => {
    assert.equal(toCsvCell('5" pipe, long'), '"5"" pipe, long"');
    assert.equal(toCsvCell("a\nb"), '"a\nb"');
    assert.equal(toCsvCell(null), "");
    assert.equal(toCsv([["a", 1], ["b", 2]]), "\uFEFFa,1\r\nb,2\r\n");
});

test("phone numbers are written the way couriers expect", () => {
    assert.equal(toCourierPhone("+92 300-1234567"), "03001234567");
    assert.equal(toCourierPhone("00923001234567"), "03001234567");
    assert.equal(toCourierPhone("0300 1234567"), "03001234567");
});

test("an order becomes one row, with nothing to collect after a bank transfer", async () => {
    const order = {
        orderNumber: "ST-1",
        customerInfo: { name: "=cmd()", phone: "+923001234567" },
        shippingInfo: { address: "House 1,\nStreet 2", city: "Lahore", postalCode: "54000" },
        pricing: { total: 2500 },
        paymentMethod: "COD",
        status: "Pending",
        items: [{ quantity: 2, name: "Chair", color: "Oak", size: "M" }, { quantity: 1, name: "Mug", color: "Red", size: "S", isGift: true }],
        createdAt: new Date("2026-01-31T20:05:00Z")
    };
    const parts = await Array.fromAsync(generateOrdersCsv([order, { ...order, paymentMethod: "BANK_TRANSFER" }], "Asia/Karachi"));
    const rows = parts.join("").slice(1).split("\r\n");
    assert.equal(rows[0], "Order Number,Customer Name,Phone,City,Address,COD Amount,Payment Method,Status,Item Summary,Created At");
    assert.equal(rows[1], `ST-1,'=cmd(),03001234567,Lahore,"House 1, Street 2 54000",2500,COD,Pending,"2 x Chair (Oak, M); 1 x Mug (Red, S, free gift)",2026-02-01 01:05`);
    assert.match(rows[2], /,0,Bank Transfer,/);
});
