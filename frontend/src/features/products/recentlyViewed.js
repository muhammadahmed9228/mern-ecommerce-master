import { readList, writeList } from "../../utils/listStorage.js";

const STORAGE_KEY = "store-recently-viewed";
const MAX_ITEMS = 8;

export const getRecentlyViewed = () => readList(STORAGE_KEY).filter((item) => item?._id);

// Stores just what ProductCard shows, so the carousel needs no API requests.
// The details refresh each time the product is viewed.
export const recordRecentlyViewed = (product) => {
  const item = {
    _id: product._id,
    name: product.name,
    basePrice: product.basePrice,
    discount: product.discount || 0,
    thumbnail: { url: product.thumbnail?.url },
    variants: (product.variants || []).map(({ _id }) => ({ _id })),
  };
  writeList(STORAGE_KEY, [item, ...getRecentlyViewed().filter(({ _id }) => _id !== item._id)].slice(0, MAX_ITEMS));
};

export const removeRecentlyViewed = (productId) =>
  writeList(STORAGE_KEY, getRecentlyViewed().filter(({ _id }) => _id !== productId));
