import sanitizeHtml from "sanitize-html";
import { deleteImageKitFile } from "../../../services/imagekit.service.js";
import { ApiError } from "../../../utils/ApiError.js";
import { pickAllowedFields } from "../../../utils/pickAllowedFields.js";
import { isHttpUrl, isObjectIdString, optionalText, requireText, toSlug } from "../../../utils/validate.js";
import { isFeatureEnabled } from "../../settings/settings.service.js";
import { BlogPost, POST_STATUSES } from "../models/blogPost.model.js";

const FIELDS = ["title", "slug", "excerpt", "contentHtml", "coverImage", "tags", "authorName", "status", "seoTitle", "seoDescription"];
const MAX_CONTENT_LENGTH = 100_000;
const MAX_TAGS = 10;
const CARD_FIELDS = "title slug excerpt coverImage.url tags authorName publishedAt updatedAt";

export const PUBLISHED = { status: "published" };

// Only what an article needs. Scripts, styles, forms, frames and event
// handlers are all dropped, as is any link that isn't http(s), mail or phone.
export const cleanHtml = (html) => sanitizeHtml(html, {
    allowedTags: ["p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "blockquote", "a", "img", "hr", "figure", "figcaption", "code", "pre"],
    allowedAttributes: { a: ["href", "title", "rel", "target"], img: ["src", "alt", "width", "height", "loading"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
        h1: "h2", // The page already has its title as the h1
        div: "p",
        a: (tagName, { href, title }) => ({
            tagName,
            attribs: {
                ...(href && { href }),
                ...(title && { title }),
                ...(/^https?:/i.test(href || "") && { rel: "noopener noreferrer", target: "_blank" })
            }
        }),
        img: (tagName, { src, alt = "", width, height }) => ({
            tagName, attribs: { ...(src && { src }), alt, ...(width && { width }), ...(height && { height }), loading: "lazy" }
        })
    },
    exclusiveFilter: ({ tag, attribs }) => tag === "img" && !isHttpUrl(attribs.src)
}).trim();

const hasText = (html) => /<img\s/.test(html) || sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim() !== "";

const parseTags = (tags) => {
    if (!Array.isArray(tags) || tags.length > MAX_TAGS) throw new ApiError(400, `tags must be a list of up to ${MAX_TAGS}`);
    const unique = new Map(tags.map((tag) => requireText(tag, "Each tag", 40)).map((tag) => [tag.toLowerCase(), tag]));
    return [...unique.values()];
};

const parseCover = (cover) => {
    if (cover === null) return { url: "", fileId: "" };
    const { url = "", fileId = "" } = typeof cover === "object" ? cover : {};
    if (typeof url !== "string" || typeof fileId !== "string" || (url && !isHttpUrl(url))) throw new ApiError(400, "coverImage must have a url");
    return url ? { url, fileId } : { url: "", fileId: "" };
};

const parseFields = (body) => {
    const fields = pickAllowedFields(body || {}, FIELDS);
    if ("title" in fields) fields.title = requireText(fields.title, "Title", 160);
    for (const [name, label, max] of [
        ["excerpt", "Excerpt", 300], ["authorName", "Author", 80], ["seoTitle", "SEO title", 160], ["seoDescription", "SEO description", 300]
    ]) {
        if (name in fields) fields[name] = optionalText(typeof fields[name] === "string" ? fields[name].trim() : fields[name], label, max);
    }
    if ("slug" in fields) {
        const slug = toSlug(optionalText(fields.slug, "Address", 160));
        if (fields.slug && !slug) throw new ApiError(400, "The address needs at least one letter (a-z) or number");
        if (slug) fields.slug = slug;
        else delete fields.slug;
    }
    if ("contentHtml" in fields) {
        if (typeof fields.contentHtml !== "string" || fields.contentHtml.length > MAX_CONTENT_LENGTH) {
            throw new ApiError(400, `The article can be up to ${MAX_CONTENT_LENGTH} characters`);
        }
        fields.contentHtml = cleanHtml(fields.contentHtml);
    }
    if ("tags" in fields) fields.tags = parseTags(fields.tags);
    if ("coverImage" in fields) fields.coverImage = parseCover(fields.coverImage);
    if ("status" in fields && !POST_STATUSES.includes(fields.status)) throw new ApiError(400, `status must be one of: ${POST_STATUSES.join(", ")}`);
    return fields;
};

const isSlugTaken = (error) => error?.code === 11000 && Boolean(error.keyPattern?.slug);

const savePost = async (post) => {
    if (post.status === "published") {
        if (!hasText(post.contentHtml)) throw new ApiError(400, "Write something before publishing");
        post.publishedAt ??= new Date();
    }
    try {
        return await post.save();
    } catch (error) {
        if (isSlugTaken(error)) throw new ApiError(409, "Another article already uses this address");
        throw error;
    }
};

// "linen-care", then "linen-care-2" and so on
const findFreeSlug = async (title) => {
    const base = toSlug(title).slice(0, 150) || "article";
    const taken = new Set((await BlogPost.find({ slug: { $regex: `^${base}(-\\d+)?$` } }).select("slug").lean()).map(({ slug }) => slug));
    if (!taken.has(base)) return base;
    let number = 2;
    while (taken.has(`${base}-${number}`)) number += 1;
    return `${base}-${number}`;
};

const findPost = async (id) => {
    const post = isObjectIdString(id) && await BlogPost.findById(id);
    if (!post) throw new ApiError(404, "Article not found");
    return post;
};

export const createPost = async (body) => {
    const fields = parseFields(body);
    requireText(fields.title, "Title", 160);
    fields.slug ??= await findFreeSlug(fields.title);
    return savePost(new BlogPost(fields));
};

export const updatePost = async (id, body) => {
    const post = await findPost(id);
    const previousFileId = post.coverImage?.fileId;
    post.set(parseFields(body));
    await savePost(post);
    if (previousFileId && previousFileId !== post.coverImage.fileId) {
        // The new cover is already saved, so a failed cleanup only leaves an unused file
        await deleteImageKitFile(previousFileId).catch((error) => console.error("Article image cleanup failed:", error));
    }
    return post;
};

export const deletePost = async (id) => {
    const post = await findPost(id);
    try {
        // Remote file first: if ImageKit is down, the delete can be retried
        await deleteImageKitFile(post.coverImage?.fileId);
    } catch (error) {
        console.error("Article image cleanup failed:", error);
        throw new ApiError(502, "The cover image could not be deleted. Please try again.");
    }
    await post.deleteOne();
};

export const getPost = findPost;

const list = async (filter, fields, sort, { page, limit, skip }) => {
    const [posts, total] = await Promise.all([
        BlogPost.find(filter).select(fields).sort(sort).skip(skip).limit(limit).lean(),
        BlogPost.countDocuments(filter)
    ]);
    return { posts, total, page, pages: Math.ceil(total / limit) };
};

export const listPublishedPosts = (tag, pagination) =>
    list({ ...PUBLISHED, ...(tag && { tags: tag }) }, CARD_FIELDS, { publishedAt: -1, _id: -1 }, pagination);

export const listAllPosts = (status, pagination) =>
    list(status ? { status } : {}, `${CARD_FIELDS} status createdAt`, { updatedAt: -1, _id: -1 }, pagination);

export const getPublishedPost = async (slug) => {
    const post = await BlogPost.findOne({ ...PUBLISHED, slug }).select("-coverImage.fileId -status -createdAt -__v").lean();
    if (!post) throw new ApiError(404, "Article not found");
    return post;
};

// For the sitemap: empty while the feature is off
export const getPublishedSlugs = async () =>
    (await isFeatureEnabled("blog") ? BlogPost.find(PUBLISHED).select("slug updatedAt").sort({ publishedAt: -1 }).lean() : []);
