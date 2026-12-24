import assert from "node:assert/strict";
import test from "node:test";
import { getCartTotals, groupCartItems, normalizeCartItem } from "../cart/cartPricing.js";
import { getOptions, getProgress, toBundleItems } from "./bundle.js";

const product = (id, basePrice, discount = 0) => ({
  _id: id, name: id, basePrice, discount, thumbnail: { url: "t" },
  variants: [{ _id: "v", colorName: "Oak", images: [], sizes: [{ size: "S", sku: `${id}-S`, stock: 2 }, { size: "M", sku: `${id}-M`, stock: 0 }] }],
});
const pick = (item) => ({ product: item, option: getOptions(item)[0] });
const [a, b] = [product("a", 1000), product("b", 2000, 10)];
const percent = { _id: "r", title: "Two", minItems: 2, discountType: "percent", discountValue: 20 };
const fixed = { ...percent, discountType: "fixedPrice", discountValue: 1500 };

test("only sizes in stock can be picked", () => {
  assert.deepEqual(getOptions(a).map((option) => option.sku), ["a-S"]);
});

test("the discount starts once the bundle is complete", () => {
  assert.deepEqual(getProgress(percent, [pick(a)], 20), { total: 1000, missing: 1, discount: 0, price: 1000, isFull: false });
  assert.deepEqual(getProgress(percent, [pick(a), pick(b)], 20), { total: 2800, missing: 0, discount: 560, price: 2240, isFull: false });
  assert.deepEqual(getProgress(fixed, [pick(a), pick(b)], 20), { total: 2800, missing: 0, discount: 1300, price: 1500, isFull: true });
  assert.equal(getProgress(fixed, [pick(a), pick(product("c", 100))], 20).discount, 0);
});

test("cart totals match what the server charges, with bundles kept apart from single items", () => {
  const bundled = toBundleItems(percent, [pick(a), pick(a), pick(b)], "g1").map(normalizeCartItem);
  assert.deepEqual(bundled.map((item) => [item.sku, item.quantity]), [["a-S", 2], ["b-S", 1]]);

  const single = normalizeCartItem({ ...bundled[0], bundle: undefined, quantity: 1 });
  assert.notEqual(single.cartItemId, bundled[0].cartItemId);
  const cart = [...bundled, single];
  assert.equal(groupCartItems(cart).length, 2);
  assert.deepEqual(getCartTotals(cart), { subtotal: 4800, bundleDiscount: 760, cartAmount: 4040 });
});
