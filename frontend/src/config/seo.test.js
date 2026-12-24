import assert from "node:assert/strict";
import { test } from "node:test";
import { getProductJsonLd, toJsonLdText } from "./seo.js";

const product = {
  _id: "p1",
  name: "Linen shirt",
  description: "Soft </script><script>alert(1)</script>",
  basePrice: 999,
  discount: 33,
  thumbnail: { url: "https://img.test/a.jpg" },
  variants: [{ images: [{ url: "https://img.test/a.jpg" }, { url: "https://img.test/b.jpg" }], sizes: [{ stock: 0 }, { stock: 2 }] }],
};

test("a product's structured data has the price customers pay", () => {
  const data = getProductJsonLd(product);
  assert.equal(data["@type"], "Product");
  assert.equal(data.offers.price, "669.33");
  assert.equal(data.offers.priceCurrency, "PKR");
  assert.equal(data.offers.availability, "https://schema.org/InStock");
  assert.match(data.url, /\/products\/p1$/);
  assert.deepEqual(data.image, ["https://img.test/a.jpg", "https://img.test/b.jpg"]);
});

test("a sold out product is out of stock, unless it can be made to measure", () => {
  const soldOut = { ...product, variants: [{ sizes: [{ stock: 0 }] }] };
  assert.equal(getProductJsonLd(soldOut).offers.availability, "https://schema.org/OutOfStock");
  assert.equal(getProductJsonLd({ ...soldOut, customSizing: { enabled: true } }).offers.availability, "https://schema.org/InStock");
});

test("product text can't end the script tag", () => {
  const text = toJsonLdText(getProductJsonLd(product));
  assert.ok(!text.includes("<"));
  assert.equal(JSON.parse(text).description, product.description);
});
