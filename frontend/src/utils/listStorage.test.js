import test from 'node:test';
import assert from 'node:assert/strict';
import { getRecentlyViewed, recordRecentlyViewed, removeRecentlyViewed } from '../features/products/recentlyViewed.js';
import { getGuestWishlist, saveGuestWishlist } from '../features/wishlist/guestWishlist.js';

const createStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
};

test.beforeEach(() => {
  globalThis.localStorage = createStorage();
});

const product = (id) => ({ _id: id, name: `Product ${id}`, basePrice: 100, thumbnail: { url: 'x', fileId: 'y' }, variants: [] });

test('recently viewed keeps the last 8, newest first, without duplicates', () => {
  for (let id = 1; id <= 10; id += 1) recordRecentlyViewed(product(String(id)));
  recordRecentlyViewed(product('5'));
  assert.deepEqual(getRecentlyViewed().map(({ _id }) => _id), ['5', '10', '9', '8', '7', '6', '4', '3']);

  removeRecentlyViewed('10');
  assert.equal(getRecentlyViewed().length, 7);
});

test('corrupt or blocked storage is treated as empty', () => {
  localStorage.setItem('store-guest-wishlist', '{not json');
  assert.deepEqual(getGuestWishlist(), []);

  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(getRecentlyViewed(), []);
  assert.doesNotThrow(() => saveGuestWishlist(['1']));
});

test('the guest wishlist keeps the newest 100 items', () => {
  saveGuestWishlist(Array.from({ length: 105 }, (_, index) => String(index)));
  assert.equal(getGuestWishlist().length, 100);
  assert.equal(getGuestWishlist().at(-1), '104');
});
