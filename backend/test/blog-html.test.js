import assert from "node:assert/strict";
import test from "node:test";
import { cleanHtml } from "../src/modules/blog/services/blog.service.js";

test("scripts and anything that can run them are removed", () => {
    for (const html of [
        "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", '<a href="javascript:alert(1)">x</a>',
        '<a href=" jAvAsCrIpT:alert(1)">x</a>', '<a href="java&#10;script:alert(1)">x</a>', '<p onclick="alert(1)" style="position:fixed">x</p>',
        '<iframe src="https://evil.test"></iframe>', '<svg onload="alert(1)"></svg>', '<img src="data:image/svg+xml;base64,PHN2Zz4=">',
        '<form action="https://evil.test"><input name="card"></form>', "<style>body{display:none}</style>", '<a href="//evil.test">x</a>',
        "<math><mtext><img src=x onerror=alert(1)></mtext></math>"
    ]) {
        assert.doesNotMatch(cleanHtml(html), /script|onerror|onclick|onload|style|iframe|svg|<form|<input|data:|evil/i, html);
    }
});

test("an article keeps its formatting, and links open safely", () => {
    const html = '<h2>Care</h2><p>Wash <strong>cold</strong>.</p><ul><li>Line dry</li></ul><blockquote>Slow down</blockquote>';
    assert.equal(cleanHtml(html), html);
    assert.equal(cleanHtml('<a href="https://a.test">a</a>'), '<a href="https://a.test" rel="noopener noreferrer" target="_blank">a</a>');
    assert.equal(cleanHtml('<a href="/products">a</a>'), '<a href="/products">a</a>');
    assert.equal(cleanHtml("<h1>Title</h1>"), "<h2>Title</h2>");
    assert.match(cleanHtml('<img src="https://ik.test/a.jpg" alt="Linen">'), /src="https:\/\/ik\.test\/a\.jpg" alt="Linen" loading="lazy"/);
});
