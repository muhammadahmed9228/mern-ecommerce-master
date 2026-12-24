import { toTrackedItems, trackAddToCart } from "../../utils/analytics";
import { normalizeCartItem } from "./cartPricing";
import { addBundleToCart, addToCart } from "./cartSlice";

// Reports items as they enter the cart, wherever in the store that happens
export const cartTracking = ({ getState }) => (next) => (action) => {
  const itemsBefore = getState().cart.items;
  const result = next(action);
  // Unchanged when the item was sold out or already at its stock limit
  if (getState().cart.items !== itemsBefore) {
    if (addToCart.match(action)) trackAddToCart(toTrackedItems([normalizeCartItem(action.payload)]));
    if (addBundleToCart.match(action)) trackAddToCart(toTrackedItems(action.payload.map(normalizeCartItem)));
  }
  return result;
};
