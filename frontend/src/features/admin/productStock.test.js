import assert from "node:assert/strict";
import test from "node:test";
import { getBankDiscount, getStockWarning } from "./orderDetails.js";
import { applyCurrentStock, withExpectedStock } from "./productStock.js";

test("after a stock conflict only the changed sizes are updated", () => {
  const variants = [{ colorName: "Oak", sizes: [...withExpectedStock([{ _id: "a", stock: 10 }, { _id: "b", stock: 5 }]), { size: "New", stock: 3 }] }];
  variants[0].sizes[0].stock = 20; // Typed by the admin
  const [{ colorName, sizes }] = applyCurrentStock(variants, [{ sizeId: "a", stock: 7 }]);
  assert.equal(colorName, "Oak");
  assert.deepEqual(sizes, [{ _id: "a", stock: 7, expectedStock: 7 }, { _id: "b", stock: 5, expectedStock: 5 }, { size: "New", stock: 3 }]);
});

test("the bank discount shown is the one the order was placed with", () => {
  assert.equal(getBankDiscount({ paymentMethod: "BANK_TRANSFER", pricing: { bankTransferDiscount: 0 } }), 0);
  assert.equal(getBankDiscount({ paymentMethod: "BANK_TRANSFER", pricing: {} }), 100);
  assert.equal(getBankDiscount({ paymentMethod: "COD", pricing: {} }), 0);
});

test("a cancelled order names what wasn't put back", () => {
  assert.match(getStockWarning({ stockNotReturned: ["Mug (Oak, M)"] }), /Mug \(Oak, M\)/);
  assert.equal(getStockWarning({ stockNotReturned: [] }), null);
  assert.equal(getStockWarning(), null);
});
