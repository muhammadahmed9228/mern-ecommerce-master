import { useSelector } from "react-redux";
import { getCartTotals } from "../cartPricing";
import { getFreeGift } from "../freeGift";
import { getFreeShipping } from "../freeShipping";

export default function useCartSummary() {
  const items = useSelector((state) => state.cart.items);
  const { freeShippingThreshold, freeGift } = useSelector((state) => state.settings);
  const totals = getCartTotals(items);
  return {
    ...totals,
    freeShipping: getFreeShipping(totals.cartAmount, freeShippingThreshold),
    gift: getFreeGift(totals.cartAmount, freeGift),
  };
}
