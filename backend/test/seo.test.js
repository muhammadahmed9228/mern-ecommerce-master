import assert from "node:assert/strict";
import test from "node:test";
process.env.PUBLIC_SITE_URL = "https://shop.example.com/";

import { buildSitemapXml, escapeXml } from "../src/modules/seo/seo.controller.js";

test("SEO XML values are escaped", () => {
    assert.equal(escapeXml("A & B <C> \"D\" 'E'"), "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;");
});

test("the bundle page is in the sitemap only while it exists", () => {
    assert.match(buildSitemapXml({ hasBundles: true }), /example\.com\/bundles<\/loc>/);
    assert.doesNotMatch(buildSitemapXml(), /\/bundles/);
});

test("the journal is in the sitemap only with published articles", () => {
    const sitemap = buildSitemapXml({ posts: [{ slug: "linen-care", updatedAt: "2026-11-17T00:00:00.000Z" }] });
    assert.match(sitemap, /example\.com\/journal<\/loc>/);
    assert.match(sitemap, /example\.com\/journal\/linen-care<\/loc>/);
    assert.doesNotMatch(buildSitemapXml(), /journal/);
});

test("sitemap contains public static, collection, and product URLs", () => {
    const sitemap = buildSitemapXml({
        products: [{ _id: "product-1", updatedAt: "2026-11-18T00:00:00.000Z" }],
        collections: [{ slug: "ready & wear", updatedAt: "2026-11-17T00:00:00.000Z" }],
    });

    assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    assert.match(sitemap, /https:\/\/shop\.example\.com\/<\/loc>/);
    assert.match(sitemap, /https:\/\/shop\.example\.com\/products\/product-1<\/loc>/);
    assert.match(sitemap, /https:\/\/shop\.example\.com\/collections\/ready%20%26%20wear<\/loc>/);
    assert.match(sitemap, /<lastmod>2026-11-18T00:00:00\.000Z<\/lastmod>/);
});
