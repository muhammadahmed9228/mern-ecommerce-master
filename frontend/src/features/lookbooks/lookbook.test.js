import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCartItem } from "../cart/cartPricing.js";
import { getInitialSelection, getPointerPercent, movePin, toCartItem } from "./lookbook.js";

const size = (name, stock) => ({ size: name, sku: `SKU-${name}`, stock });

test("clicks become percentages of the image, kept inside it", () => {
  const rect = { left: 100, top: 50, width: 400, height: 200 };
  assert.deepEqual(getPointerPercent({ clientX: 200, clientY: 100 }, rect), { xPercent: 25, yPercent: 25 });
  assert.deepEqual(getPointerPercent({ clientX: 20, clientY: 900 }, rect), { xPercent: 0, yPercent: 100 });
  assert.deepEqual(movePin({ key: "a" }, 100.5, -1), { key: "a", xPercent: 100, yPercent: 0 });
});

test("the first available color is preselected, and a size only when it is the only one", () => {
  const soldOut = { colorName: "Oak", sizes: [size("S", 0)] };
  const single = { colorName: "Ash", sizes: [size("M", 2)] };
  const several = { colorName: "Elm", sizes: [size("S", 1), size("M", 1)] };

  assert.deepEqual(getInitialSelection({ variants: [soldOut, single] }), { variant: single, size: single.sizes[0] });
  assert.deepEqual(getInitialSelection({ variants: [several] }), { variant: several, size: null });
  assert.deepEqual(getInitialSelection({ variants: [soldOut] }), { variant: soldOut, size: null });
  assert.deepEqual(getInitialSelection({ variants: [] }), { variant: null, size: null });
});

test("cart items carry the discounted price and merge by SKU", () => {
  const product = { _id: "p", name: "Chair", basePrice: 1000, discount: 20, thumbnail: { url: "thumb" } };
  const item = normalizeCartItem(toCartItem(product, { _id: "v", colorName: "Oak", images: [] }, size("M", 3)));
  assert.equal(item.unitPrice, 800);
  assert.equal(item.cartItemId, "SKU-M");
  assert.equal(item.image, "thumb");
  assert.equal(item.quantity, 1);
});
