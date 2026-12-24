import { asyncHandler } from "../../utils/asyncHandler.js";
import { Collection } from "../collections/collection.model.js";
import { getActiveCategories } from "../categories/category.service.js";
import { Product } from "../products/product.model.js";
import { isFeatureEnabled } from "../settings/settings.service.js";
import { getPublicSiteUrl } from "../../config/store.config.js";

const STATIC_PUBLIC_PATHS = [
    "/",
    "/products",
    "/privacy-policy",
    "/track-order",
    "/shipping-policy",
    "/refund-policy",
    "/terms-and-conditions",
    "/disclaimer",
];

export const escapeXml = (value = "") => String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");

const makeUrlEntry = (path, lastmod) => {
    const lastmodTag = lastmod ? `<lastmod>${escapeXml(new Date(lastmod).toISOString())}</lastmod>` : "";
    return `<url><loc>${escapeXml(`${getPublicSiteUrl()}${path}`)}</loc>${lastmodTag}</url>`;
};

// The bundle page only exists while that feature is on
export const buildSitemapXml = ({ products = [], collections = [], categories = [], hasBundles = false } = {}) => {
    const staticEntries = [...STATIC_PUBLIC_PATHS, ...(hasBundles ? ["/bundles"] : [])].map((path) => makeUrlEntry(path));
    const collectionEntries = collections
        .filter((collection) => collection?.slug)
        .map((collection) => makeUrlEntry(`/collections/${encodeURIComponent(collection.slug)}`, collection.updatedAt));
    const categoryEntries = categories
        .map((category) => makeUrlEntry(`/category/${encodeURIComponent(category.slug)}`, category.updatedAt));
    const productEntries = products
        .filter((product) => product?._id)
        .map((product) => makeUrlEntry(`/products/${product._id}`, product.updatedAt));

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...staticEntries,
        ...collectionEntries,
        ...categoryEntries,
        ...productEntries,
        "</urlset>",
    ].join("");
};

export const getSitemap = asyncHandler(async (req, res) => {
    const [products, collections, categories, hasBundles] = await Promise.all([
        Product.find({ published: true, isDeleted: { $ne: true } })
            .select("_id updatedAt")
            .lean(),
        Collection.find({ enabled: true })
            .select("slug updatedAt")
            .lean(),
        getActiveCategories(),
        isFeatureEnabled("bundleBuilder"),
    ]);

    res
        .status(200)
        .type("application/xml")
        .set("Cache-Control", "public, max-age=300")
        .send(buildSitemapXml({ products, collections, categories, hasBundles }));
});

export const getRobots = (req, res) => {
    const robots = [
        "User-agent: *",
        "Allow: /",
        "Allow: /products/",
        "Allow: /collections/",
        "Disallow: /admin",
        "Disallow: /cart",
        "Disallow: /checkout",
        "Disallow: /login",
        "Disallow: /register",
        "Disallow: /profile",
        "Disallow: /api/",
        `Sitemap: ${getPublicSiteUrl()}/sitemap.xml`,
        "",
    ].join("\n");

    res
        .status(200)
        .type("text/plain")
        .set("Cache-Control", "public, max-age=300")
        .send(robots);
};

