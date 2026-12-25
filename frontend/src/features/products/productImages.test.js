import assert from "node:assert/strict";
import test from "node:test";
import { getSecondImage } from "./productImages.js";

const image = (name) => ({ url: `https://ik.imagekit.io/shop/${name}?tr=w-1000,q-80` });
const product = (thumbnail, ...colors) => ({ thumbnail: image(thumbnail), variants: colors.map((names) => ({ images: names.map(image) })) });
const second = (...args) => getSecondImage(product(...args));

test("prefers another view of the color on the thumbnail", () => {
  assert.equal(second("red-1.jpg", ["blue-1.jpg", "blue-2.jpg"], ["red-1.jpg", "red-2.jpg"]), image("red-2.jpg").url);
});

test("recognises the same photo uploaded twice", () => {
  assert.equal(second("coat_aaaaaaaaa.jpg", ["coat_bbbbbbbbb.jpg", "back_ccccccccc.jpg"]), image("back_ccccccccc.jpg").url);
});

test("photos that all have the same name still count as different", () => {
  assert.equal(second("image_aaaaaaaaa.jpg", ["image_bbbbbbbbb.jpg", "image_ccccccccc.jpg"]), image("image_ccccccccc.jpg").url);
});

test("falls back to another color", () => {
  assert.equal(second("red.jpg", ["red.jpg"], ["blue.jpg"]), image("blue.jpg").url);
});

test("null when there is only one picture", () => {
  assert.equal(second("red.jpg", ["red.jpg"]), null);
  assert.equal(second("red_aaaaaaaaa.jpg", ["red_bbbbbbbbb.jpg"]), null);
  assert.equal(getSecondImage({ thumbnail: image("red.jpg") }), null);
  assert.equal(getSecondImage({}), null);
  assert.equal(getSecondImage({ thumbnail: image("a.jpg"), variants: [{}, { images: [{}] }] }), null);
});
