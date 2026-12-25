import { storeConfig } from "./storeConfig.js";
import { calculateItemPrice } from "../features/cart/cartPricing.js";

// Page metadata shared by the React pages and scripts/prerender.mjs, so the
// prerendered HTML and the hydrated page always agree.
const { name, tagline, description } = storeConfig;

export const pageSeo = {
  home: { title: `${name} | ${tagline}`, description },
  products: { title: `Shop All Products | ${name}`, description: `Explore the full ${name} collection and find something made to last.` },
  bundles: { title: `Build Your Own Bundle | ${name}`, description: `Pick your favourite ${name} products and save when you buy them together.` },
  journal: { title: `Journal | ${name}`, description: `Guides, ideas and stories from ${name}.` },
  trackOrder: { title: `Track Your Order | ${name}`, description: `Check the status and delivery progress of your ${name} order.` },
  login: { title: `Customer Login | ${name}`, description: `Sign in to your ${name} account and manage your orders.` },
  register: { title: `Create Account | ${name}`, description: `Create your ${name} account for a smoother shopping experience.` },
  privacy: { title: `Privacy Policy | ${name}`, description: `Learn how ${name} collects, uses, and protects customer information.` },
  shipping: { title: `Shipping Policy | ${name}`, description: `Learn about ${name} delivery timelines, shipping charges, and order fulfillment.` },
  refund: { title: `Refund & Returns | ${name}`, description: `Review the ${name} refund, return, and exchange policy for customer orders.` },
  terms: { title: `Terms & Conditions | ${name}`, description: `Read the terms and conditions that apply to shopping with ${name}.` },
  disclaimer: { title: `Disclaimer | ${name}`, description: `Read the ${name} product, service, and website disclaimer.` },
};

export const getProductSeo = (product) => ({
  title: `${product.name} | ${name}`,
  description: `${product.name} from ${product.collectionRef?.name || product.collection?.name || name}. ${product.description || "Discover thoughtful craftsmanship and lasting style."}`,
});

// Structured data for search engines: https://schema.org/Product
export const getProductJsonLd = (product) => {
  const isAvailable = product.customSizing?.enabled || product.variants?.some(({ sizes }) => sizes?.some(({ stock }) => stock > 0));
  const images = [product.thumbnail, ...(product.variants || []).flatMap((variant) => variant.images || [])].map((image) => image?.url).filter(Boolean);
  const url = `${storeConfig.siteUrl}/products/${product._id}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || getProductSeo(product).description,
    image: [...new Set(images)],
    brand: { "@type": "Brand", name },
    ...(product.category?.name && { category: product.category.name }),
    url,
    offers: {
      "@type": "Offer",
      url,
      price: calculateItemPrice(product).toFixed(2),
      priceCurrency: storeConfig.market.currency,
      availability: `https://schema.org/${isAvailable ? "InStock" : "OutOfStock"}`,
      itemCondition: "https://schema.org/NewCondition",
    },
  };
};

export const getPostSeo = (post) => ({
  title: post.seoTitle || `${post.title} | ${name}`,
  description: post.seoDescription || post.excerpt || `${post.title}, from the ${name} journal.`,
});

// Structured data for search engines: https://schema.org/Article
export const getPostJsonLd = (post) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline: post.title,
  description: getPostSeo(post).description,
  ...(post.coverImage?.url && { image: [post.coverImage.url] }),
  datePublished: post.publishedAt,
  dateModified: post.updatedAt || post.publishedAt,
  author: post.authorName ? { "@type": "Person", name: post.authorName } : { "@type": "Organization", name },
  publisher: { "@type": "Organization", name },
  mainEntityOfPage: `${storeConfig.siteUrl}/journal/${post.slug}`,
  ...(post.tags?.length && { keywords: post.tags.join(", ") }),
});

// Safe inside a script tag, whatever the product's text contains
export const toJsonLdText = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

export const getCategorySeo = (category) => ({
  title: `${category.name} | ${name}`,
  description: `${category.description || `Shop ${category.name}.`} Shop at ${name}.`,
});

export const getCollectionSeo = (collection) => ({
  title: `${collection.name} | ${name} Collection`,
  description: `${collection.description || `Explore the ${collection.name} collection.`} Shop at ${name}.`,
});
