import assert from "node:assert/strict";
import test from "node:test";
import request from "supertest";
import { app, createUser, send, useDatabase } from "./helpers.js";

const { imagekit } = await import("../../src/config/imagekit.js");
const { BlogPost } = await import("../../src/modules/blog/models/blogPost.model.js");
const { updateStoreSettings } = await import("../../src/modules/settings/settings.service.js");

useDatabase("blog-e2e");

let admin;
let deletedFiles;
test.beforeEach(async (t) => {
    deletedFiles = [];
    t.mock.method(imagekit, "deleteFile", async (id) => { deletedFiles.push(id); });
    await updateStoreSettings({ features: { blog: true } });
    admin = await createUser("admin");
});

const create = (body, user = admin) => send("post", "/admin/blog", { user, body });
const update = (id, body) => send("patch", `/admin/blog/${id}`, { user: admin, body });
const POST = { title: "How to Care for Linen", contentHtml: "<p>Wash cold.</p>", status: "published" };

test("managing articles needs an admin and the feature", async () => {
    assert.equal((await send("post", "/admin/blog", { body: POST })).status, 401);
    assert.equal((await create(POST, await createUser())).status, 403);
    await updateStoreSettings({ features: { blog: false } });
    assert.equal((await create(POST)).status, 403);
    assert.equal((await send("get", "/blog")).status, 403);
    assert.equal((await send("get", "/blog/how-to-care-for-linen")).status, 403);
});

test("an article can be written, published, changed and deleted", async () => {
    const draft = (await create({
        title: " How to Care for Linen ", excerpt: "Short", contentHtml: '<p onclick="x()">Wash</p><script>alert(1)</script>',
        coverImage: { url: "https://ik.test/a.jpg", fileId: "f1" }, tags: ["Care", "care", "Linen"], authorName: "Ann"
    })).body.data;
    assert.equal(draft.title, "How to Care for Linen");
    assert.equal(draft.slug, "how-to-care-for-linen");
    assert.equal(draft.contentHtml, "<p>Wash</p>");
    assert.deepEqual(draft.tags, ["care", "Linen"]);
    assert.equal(draft.status, "draft");
    assert.equal(draft.publishedAt, null);

    const published = (await update(draft._id, { status: "published" })).body.data;
    assert.ok(published.publishedAt);
    const seen = (await send("get", `/blog/${draft.slug}`)).body.data;
    assert.equal(seen.contentHtml, "<p>Wash</p>");
    assert.ok(!("status" in seen) && !("fileId" in seen.coverImage));

    const hidden = (await update(draft._id, { status: "draft" })).body.data;
    assert.equal(hidden.publishedAt, published.publishedAt);
    assert.equal((await send("get", `/blog/${draft.slug}`)).status, 404);

    const changed = (await update(draft._id, { contentHtml: "<img src=x onerror=alert(1)><p>New</p>", coverImage: { url: "https://ik.test/b.jpg", fileId: "f2" } })).body.data;
    assert.equal(changed.contentHtml, "<p>New</p>");
    assert.deepEqual(deletedFiles, ["f1"]);
    assert.equal((await send("delete", `/admin/blog/${draft._id}`, { user: admin })).status, 200);
    assert.deepEqual(deletedFiles, ["f1", "f2"]);
    assert.equal(await BlogPost.countDocuments(), 0);
});

test("invalid articles are refused", async () => {
    for (const body of [
        {}, { title: " " }, { title: "x".repeat(161) }, { ...POST, contentHtml: "<p> </p>" }, { ...POST, contentHtml: "<script>x</script>" },
        { ...POST, status: "live" }, { ...POST, tags: "care" }, { ...POST, tags: [{ $ne: 1 }] }, { ...POST, coverImage: { url: "javascript:alert(1)" } },
        { ...POST, slug: "!!!" }, { ...POST, seoDescription: "x".repeat(301) }
    ]) {
        assert.equal((await create(body)).status, 400, JSON.stringify(body).slice(0, 80));
    }
    assert.equal((await update("0".repeat(24), {})).status, 404);
    assert.equal((await update("nope", {})).status, 404);
});

test("every article has its own address", async () => {
    const slugs = [];
    for (let index = 0; index < 3; index += 1) slugs.push((await create(POST)).body.data.slug);
    assert.deepEqual(slugs, ["how-to-care-for-linen", "how-to-care-for-linen-2", "how-to-care-for-linen-3"]);
    const taken = await create({ ...POST, slug: "How to care for linen" });
    assert.equal(taken.status, 409);
    assert.match(taken.body.message, /already uses this address/);
    assert.equal((await create({ ...POST, title: "کپڑے" })).body.data.slug, "article");
});

test("the public list and sitemap show published articles only", async () => {
    for (let index = 1; index <= 5; index += 1) await create({ ...POST, title: `Post ${index}`, tags: index % 2 ? ["Odd"] : [] });
    await create({ ...POST, title: "Secret draft", status: "draft" });

    const { posts, total, pages } = (await send("get", "/blog?limit=2")).body.data;
    assert.deepEqual([posts.length, total, pages], [2, 5, 3]);
    assert.equal(posts[0].title, "Post 5");
    assert.ok(!("contentHtml" in posts[0]));
    assert.equal((await send("get", "/blog?limit=2&page=3")).body.data.posts[0].title, "Post 1");
    assert.equal((await send("get", "/blog?tag=Odd")).body.data.total, 3);
    assert.equal((await send("get", "/blog?page=0")).status, 400);
    assert.equal((await send("get", "/blog?status=draft")).body.data.total, 5);
    assert.equal((await send("get", "/blog/secret-draft")).status, 404);
    assert.equal((await send("get", "/admin/blog", { user: admin })).body.data.total, 6);
    assert.equal((await send("get", "/admin/blog?status=draft", { user: admin })).body.data.total, 1);

    const { text } = await request(app).get("/sitemap.xml");
    assert.match(text, /\/journal<\/loc>/);
    assert.match(text, /\/journal\/post-1<\/loc>/);
    assert.doesNotMatch(text, /secret-draft/);
    await updateStoreSettings({ features: { blog: false } });
    assert.doesNotMatch((await request(app).get("/sitemap.xml")).text, /journal/);
});
