import { storeConfig } from "./storeConfig.js";

// Page metadata shared by the React pages and scripts/prerender.mjs, so the
// prerendered HTML and the hydrated page always agree.
const { name, tagline, description } = storeConfig;

export const pageSeo = {
  home: { title: `${name} | ${tagline}`, description },
  products: { title: `Shop All Products | ${name}`, description: `Explore the full ${name} collection and find something made to last.` },
  bundles: { title: `Build Your Own Bundle | ${name}`, description: `Pick your favourite ${name} products and save when you buy them together.` },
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

export const getCategorySeo = (category) => ({
  title: `${category.name} | ${name}`,
  description: `${category.description || `Shop ${category.name}.`} Shop at ${name}.`,
});

export const getCollectionSeo = (collection) => ({
  title: `${collection.name} | ${name} Collection`,
  description: `${collection.description || `Explore the ${collection.name} collection.`} Shop at ${name}.`,
});
