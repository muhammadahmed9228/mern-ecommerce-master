import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { getHeroPreloadScript, takeHeroSlidesRequest } from "./heroPreload.js";
import { getImageAttributes } from "./image.js";

const script = getHeroPreloadScript({
  slidesUrl: "https://api.example.com/home/hero-slides?limit=10",
  sizesByTheme: { standard: "50vw", pro: "82vw" },
  getImageAttributes,
});

// Runs the script the way index.html does: with nothing but the browser's globals
const run = async ({ pathname = "/", body, ok = true } = {}) => {
  const links = [];
  const requests = [];
  const window = { location: { pathname } };
  const context = {
    window,
    URL,
    document: { documentElement: { dataset: { theme: "pro" } }, createElement: () => ({}), head: { appendChild: (link) => links.push(link) } },
    fetch: async (url) => {
      requests.push(url);
      return { ok, status: 500, json: async () => body };
    },
  };
  vm.runInNewContext(script, context);
  await window.heroSlidesRequest?.catch(() => {});
  return { links, requests, window };
};
const slides = (url) => ({ data: { slides: [{ image: { url } }, { image: { url: "https://ik.imagekit.io/shop/second.jpg" } }] } });

test("preloads the first slide exactly as the page will ask for it", async () => {
  const url = "https://ik.imagekit.io/shop/first.jpg?tr=w-1000,q-80";
  const { links, requests } = await run({ body: slides(url) });
  const expected = getImageAttributes(url, "82vw");
  assert.equal(requests.length, 1);
  assert.equal(links.length, 1);
  assert.equal(links[0].imageSrcset, expected.srcSet);
  assert.equal(links[0].imageSizes, expected.sizes);
  assert.equal(links[0].fetchPriority, "high");
});

test("preloads pictures that can't be resized as they are", async () => {
  const { links } = await run({ body: slides("https://example.com/first.jpg") });
  assert.equal(links[0].href, "https://example.com/first.jpg");
  assert.equal(links[0].imageSrcset, undefined);
});

test("does nothing on other pages or without slides", async () => {
  assert.deepEqual((await run({ pathname: "/products", body: {} })).requests, []);
  assert.deepEqual((await run({ body: { data: { slides: [] } } })).links, []);
});

test("a failed request is left for the homepage to repeat", async () => {
  const { links, window } = await run({ ok: false });
  assert.deepEqual(links, []);
  await assert.rejects(window.heroSlidesRequest);
});

test("the answer is handed over once", () => {
  globalThis.window = { heroSlidesRequest: "request" };
  assert.equal(takeHeroSlidesRequest(), "request");
  assert.equal(takeHeroSlidesRequest(), undefined);
  delete globalThis.window;
});
