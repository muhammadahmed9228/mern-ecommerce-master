import { readList, writeList } from "../../utils/listStorage.js";

const STORAGE_KEY = "store-guest-wishlist";
const MAX_ITEMS = 100; // Matches WISHLIST_LIMIT on the backend

export const getGuestWishlist = () => readList(STORAGE_KEY).filter((id) => typeof id === "string");
export const saveGuestWishlist = (ids) => writeList(STORAGE_KEY, ids.slice(-MAX_ITEMS));
