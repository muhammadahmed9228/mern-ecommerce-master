import assert from "node:assert/strict";
import test from "node:test";
import { getImageAttributes } from "./image.js";

const UPLOAD = "https://ik.imagekit.io/shop/coat_x7Kd2mQ9a.jpg?tr=w-1000,q-80";

test("asks ImageKit for several widths in the best format", () => {
  const { src, srcSet, sizes } = getImageAttributes(UPLOAD, "50vw");
  assert.equal(sizes, "50vw");
  const candidates = srcSet.split(", ");
  for (const candidate of candidates) {
    const [address, width] = candidate.split(" ");
    const tr = new URL(address).searchParams.getAll("tr");
    assert.deepEqual(tr, [`w-${parseInt(width)},q-75,f-auto,c-at_max`]); // Replaces the stored one
  }
  assert.ok(candidates.some((candidate) => candidate.startsWith(src)));
});

test("works on a custom domain and keeps other parameters", () => {
  const { src } = getImageAttributes("https://img.example.com/a.jpg?updatedAt=5&tr=w-1000,q-80", "50vw");
  assert.equal(new URL(src).searchParams.get("updatedAt"), "5");
  assert.match(new URL(src).searchParams.get("tr"), /f-auto/);
});

test("resizes ImageKit pictures without a stored size", () => {
  assert.ok(getImageAttributes("https://ik.imagekit.io/shop/a.jpg", "50vw").srcSet);
});

test("leaves other addresses alone", () => {
  for (const url of ["https://example.com/a.jpg?w=200", "/local.png", "", undefined]) {
    assert.deepEqual(getImageAttributes(url, "50vw"), { src: url });
  }
});
