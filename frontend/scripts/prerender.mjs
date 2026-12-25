import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "..");
const distDirectory = path.join(projectRoot, "dist");

// Load the same .env files as the Vite build. storeConfig reads process.env, so
// this must happen before it is imported.
Object.assign(process.env, loadEnv("production", projectRoot, ["VITE_", "PRERENDER_"]));
const { storeConfig } = await import("../src/config/storeConfig.js");
const { resolveThemePreset } = await import("../src/config/theme.js");
const { pageSeo, getProductSeo, getProductJsonLd, toJsonLdText, getCollectionSeo, getCategorySeo, getPostSeo, getPostJsonLd } = await import("../src/config/seo.js");

const siteUrl = storeConfig.siteUrl;
const apiBaseUrl = (process.env.PRERENDER_API_BASE_URL || process.env.VITE_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
const builtTemplate = await fs.readFile(path.join(distDirectory, "index.html"), "utf8");
// Vite hashes the logo's filename, so take its path from the built page.
const defaultImage = builtTemplate.match(/<link[^>]*rel="icon"[^>]*href="([^"]+)"/i)?.[1] || "/favicon.svg";

if (/^[123]x0+/.test(storeConfig.turnstileSiteKey)) {
  console.warn("VITE_TURNSTILE_SITE_KEY is missing or a Cloudflare test key: replace it before going live, or login and checkout will fail.");
}
if (!process.env.VITE_SITE_URL) {
  console.warn(`VITE_SITE_URL is not set: SEO URLs will point to ${siteUrl}`);
}

const escapeHtml = (value) => String(value || "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

const truncate = (value, maxLength) => {
  const normalized = String(value || "").replace(/\s+/g, " ").trim();
  return normalized.length <= maxLength
    ? normalized
    : `${normalized.slice(0, maxLength - 3).trimEnd()}...`;
};

const absoluteUrl = (value, siteUrl) => {
  const url = value || defaultImage;
  return /^https?:\/\//i.test(url)
    ? url
    : `${siteUrl}${url.startsWith("/") ? url : `/${url}`}`;
};

const buildHead = ({ title, description, canonicalPath, image, type = "website", noindex = false, siteUrl, jsonLd }) => {
  const safeTitle = truncate(title, 60);
  const safeDescription = truncate(description, 160);
  const canonicalUrl = `${siteUrl}${canonicalPath}`;
  const imageUrl = absoluteUrl(image, siteUrl);

  // main.jsx removes the marked tags once the app takes over
  return [
    `<title>${escapeHtml(safeTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(safeDescription)}">`,
    `<meta name="robots" content="${noindex ? "noindex, nofollow" : "index, follow"}">`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`,
    `<meta property="og:type" content="${escapeHtml(type)}">`,
    `<meta property="og:title" content="${escapeHtml(safeTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(safeDescription)}">`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`,
    `<meta property="og:site_name" content="${escapeHtml(storeConfig.name)}">`,
    `<meta property="og:image" content="${escapeHtml(imageUrl)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(safeTitle)}">`,
    `<meta name="twitter:description" content="${escapeHtml(safeDescription)}">`,
    `<meta name="twitter:image" content="${escapeHtml(imageUrl)}">`,
    ...(jsonLd ? [`<script type="application/ld+json">${toJsonLdText(jsonLd)}</script>`] : []),
  ].map((tag) => tag.replace(/^<\w+/, "$& data-prerendered")).join("\n    ");
};

const ATTEMPTS = 3;

// Tries again after a while, since some hosts need time to wake up
const fetchJson = async (url, attempt = 1) => {
  try {
    // The API only accepts requests from allowed origins in production.
    const response = await fetch(url, {
      headers: { Origin: new URL(siteUrl).origin },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } catch (error) {
    if (attempt === ATTEMPTS) throw new Error(`${url}: ${error.cause?.code || error.message}`, { cause: error });
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    return fetchJson(url, attempt + 1);
  }
};

const settingsRequest = fetchJson(`${apiBaseUrl}/settings`).then((response) => response.data);
settingsRequest.catch(() => {}); // Reported below, where the build needs it

// Without a preset of its own the storefront follows the backend's STORE_PLAN.
// Knowing it now means pages open in the right design instead of switching.
const plan = storeConfig.themePreset ? null : await settingsRequest.then((settings) => settings.plan, () => null);
const template = builtTemplate.replace(/data-theme="\w*"/, () => `data-theme="${resolveThemePreset(storeConfig.themePreset, plan)}"`);

const fetchAll = async (apiBaseUrl, resource, collectionKey) => {
  const firstResponse = await fetchJson(`${apiBaseUrl}/${resource}?page=1&limit=100&fields=full`);
  const firstData = firstResponse.data || firstResponse;
  const records = [...(firstData[collectionKey] || firstData || [])];
  const pages = Number(firstData.pages || 1);

  for (let page = 2; page <= pages; page += 1) {
    const response = await fetchJson(`${apiBaseUrl}/${resource}?page=${page}&limit=100&fields=full`);
    const data = response.data || response;
    records.push(...(data[collectionKey] || []));
  }

  return records;
};

const withHead = (template, head) => template
  .replace(/\s*<title[^>]*>[\s\S]*?<\/title>/i, "")
  .replace(/\s*<meta\s+name=["']description["'][^>]*>/i, "")
  .replace("</head>", () => `    ${head}\n  </head>`);

const renderSnapshot = (template, seo, body = "") => {
  const withTitle = withHead(template, buildHead(seo));
  if (!body) return withTitle;
  return withTitle.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
};

const buildSitemapXml = ({ products = [], collections = [], categories = [], posts = [], hasBundles = false } = {}) => {
  const indexableStaticRoutes = [...staticRoutes, ...(hasBundles ? [bundlesRoute] : []), ...(posts.length ? [journalRoute] : [])].filter((route) => !route.noindex);
  const paths = [
    ...indexableStaticRoutes.map((route) => ({ path: route.route })),
    ...collections
      .filter((collection) => collection?.slug)
      .map((collection) => ({
        path: `/collections/${encodeURIComponent(collection.slug)}`,
        lastmod: collection.updatedAt,
      })),
    ...categories.map((category) => ({
      path: `/category/${encodeURIComponent(category.slug)}`,
      lastmod: category.updatedAt,
    })),
    ...products
      .filter((product) => product?._id)
      .map((product) => ({
        path: `/products/${product._id}`,
        lastmod: product.updatedAt,
      })),
    ...posts.map((post) => ({ path: `/journal/${encodeURIComponent(post.slug)}`, lastmod: post.updatedAt })),
  ];

  const entries = paths.map(({ path: routePath, lastmod }) => {
    const lastmodTag = lastmod ? `<lastmod>${escapeHtml(new Date(lastmod).toISOString())}</lastmod>` : "";
    return `<url><loc>${escapeHtml(`${siteUrl}${routePath}`)}</loc>${lastmodTag}</url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
  ].join("");
};

const writeSeoFiles = async (records = {}) => {
  await fs.writeFile(path.join(distDirectory, "sitemap.xml"), buildSitemapXml(records), "utf8");
  await fs.writeFile(path.join(distDirectory, "robots.txt"), [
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
    "Disallow: /payment",
    "Disallow: /api/",
    `Sitemap: ${siteUrl}/sitemap.xml`,
    "",
  ].join("\n"), "utf8");
};

const writeRouteSnapshot = async (template, route, seo, body) => {
  const routeDirectory = route === "/"
    ? distDirectory
    : path.join(distDirectory, route.replace(/^\/+|\/+$/g, ""));
  await fs.mkdir(routeDirectory, { recursive: true });
  await fs.writeFile(path.join(routeDirectory, "index.html"), renderSnapshot(template, seo, body), "utf8");
};

const staticRoutes = [
  { route: "/", ...pageSeo.home },
  { route: "/products", ...pageSeo.products },
  { route: "/track-order", ...pageSeo.trackOrder },
  { route: "/login", ...pageSeo.login, noindex: true },
  { route: "/register", ...pageSeo.register, noindex: true },
  { route: "/privacy-policy", ...pageSeo.privacy },
  { route: "/shipping-policy", ...pageSeo.shipping },
  { route: "/refund-policy", ...pageSeo.refund },
  { route: "/terms-and-conditions", ...pageSeo.terms },
  { route: "/disclaimer", ...pageSeo.disclaimer },
];

// Only exists while the store has the feature on
const bundlesRoute = { route: "/bundles", ...pageSeo.bundles };
const journalRoute = { route: "/journal", ...pageSeo.journal };

const writeStaticRoute = (route) => writeRouteSnapshot(template, route.route, { ...route, canonicalPath: route.route, siteUrl });

await writeSeoFiles();

// Served for every address without its own file (public/_redirects), so it must
// not describe or point to any particular page.
await fs.writeFile(
  path.join(distDirectory, "fallback.html"),
  withHead(template, `<title data-prerendered>${escapeHtml(storeConfig.name)}</title>`),
  "utf8",
);

for (const route of staticRoutes) await writeStaticRoute(route);

// Prices would show the wrong currency, on the site and in search results
const checkCurrency = (apiCurrency) => {
  const { currency } = storeConfig.market;
  if (!apiCurrency || apiCurrency === currency) return;
  console.error(`\nBuild stopped: the API charges in ${apiCurrency}, but the storefront shows ${currency}. Set STORE_CURRENCY in the backend and VITE_STORE_CURRENCY here to the same code.`);
  process.exit(1);
};

try {
  const [products, collections, categories, settings] = await Promise.all([
    fetchAll(apiBaseUrl, "products", "products"),
    fetchAll(apiBaseUrl, "collections", "collections"),
    fetchJson(`${apiBaseUrl}/categories`).then((response) => response.data.categories),
    settingsRequest,
  ]);
  checkCurrency(settings.currency);
  const hasBundles = settings.features?.bundleBuilder === true;
  if (hasBundles) await writeStaticRoute(bundlesRoute);

  // The API only lists published articles, and the list leaves out their text
  const posts = settings.features?.blog === true ? await fetchAll(apiBaseUrl, "blog", "posts") : [];
  if (posts.length) await writeStaticRoute(journalRoute);
  for (const { slug } of posts) {
    const { data: post } = await fetchJson(`${apiBaseUrl}/blog/${encodeURIComponent(slug)}`);
    await writeRouteSnapshot(template, `/journal/${slug}`, {
      ...getPostSeo(post),
      canonicalPath: `/journal/${slug}`,
      image: post.coverImage?.url,
      type: "article",
      siteUrl,
      jsonLd: getPostJsonLd(post),
    }, `<main><article><h1>${escapeHtml(post.title)}</h1>${post.contentHtml}</article></main>`); // Cleaned by the API
  }

  for (const product of products) {
    await writeRouteSnapshot(template, `/products/${product._id}`, {
      ...getProductSeo(product),
      canonicalPath: `/products/${product._id}`,
      image: product.thumbnail?.url,
      type: "product",
      siteUrl,
      jsonLd: getProductJsonLd(product),
    }, `<main><h1>${escapeHtml(product.name)}</h1><p>${escapeHtml(product.description || `Discover ${product.name} from ${storeConfig.name}.`)}</p></main>`);
  }

  for (const collection of collections) {
    await writeRouteSnapshot(template, `/collections/${collection.slug}`, {
      ...getCollectionSeo(collection),
      canonicalPath: `/collections/${collection.slug}`,
      image: collection.image?.url,
      siteUrl,
    }, `<main><h1>${escapeHtml(collection.name)}</h1><p>${escapeHtml(collection.description || `Explore the ${collection.name} collection at ${storeConfig.name}.`)}</p></main>`);
  }

  for (const category of categories) {
    await writeRouteSnapshot(template, `/category/${category.slug}`, {
      ...getCategorySeo(category),
      canonicalPath: `/category/${category.slug}`,
      image: category.imageUrl,
      siteUrl,
    }, `<main><h1>${escapeHtml(category.name)}</h1><p>${escapeHtml(category.description || `Shop ${category.name} at ${storeConfig.name}.`)}</p></main>`);
  }

  await writeSeoFiles({ products, collections, categories, posts, hasBundles });

  console.log(`SEO prerendered ${products.length} products, ${collections.length} collections, ${categories.length} categories and ${posts.length} articles.`);
} catch (error) {
  await writeSeoFiles();
  if (process.env.PRERENDER_ALLOW_OFFLINE !== "true") {
    // Publishing this would drop every product from the sitemap
    console.error([
      `\nBuild stopped: products, collections and categories couldn't be prerendered.`,
      error.message,
      "Start the API, or check PRERENDER_API_BASE_URL and the backend's CORS_ORIGIN.",
      "To build without them, set PRERENDER_ALLOW_OFFLINE=true.",
    ].join("\n"));
    process.exit(1);
  }
  console.warn(`SEO dynamic route prerender skipped: ${error.message}`);
}
