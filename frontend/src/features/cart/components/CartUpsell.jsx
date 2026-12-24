import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useCurrency from "../../currency/hooks/useCurrency";
import { getProductsApi } from "../../products/api/productsApi";
import { calculateItemPrice } from "../cartPricing";

const MAX_SHOWN = 3;

const isAvailable = (product) =>
  product.customSizing?.enabled ||
  product.variants?.some((variant) => variant.sizes?.some((size) => size.stock > 0));

// Mounted when the drawer first opens with items, so browsing alone never
// triggers this request.
export default function CartUpsell({ cartItems, onNavigate }) {
  const { formatPrice } = useCurrency();
  const [bestsellers, setBestsellers] = useState([]);

  useEffect(() => {
    let active = true;
    getProductsApi({ sort: "bestselling", limit: 20 })
      .then((response) => {
        if (active) setBestsellers((response.data?.products || []).filter(isAvailable));
      })
      .catch(() => {
        // Optional content: leave the row out
      });
    return () => {
      active = false;
    };
  }, []);

  const inCart = new Set(cartItems.map((item) => item.productId));
  const suggestions = bestsellers.filter((product) => !inCart.has(product._id)).slice(0, MAX_SHOWN);
  if (suggestions.length === 0) return null;

  return (
    <section aria-label="You may also like" className="px-6 pb-6 pt-5">
      <h3 className="mb-4 text-lg font-medium text-brand-dark">You May Also Like</h3>
      <ul className="grid grid-cols-3 gap-3">
        {suggestions.map((product) => (
          <li key={product._id} className="min-w-0">
            <Link to={`/products/${product._id}`} onClick={onNavigate} className="group block">
              <img
                src={product.thumbnail?.url}
                alt=""
                loading="lazy"
                className="aspect-[3/4] w-full bg-brand-secondary/30 object-cover"
              />
              <p className="mt-2 truncate text-xs font-medium text-brand-dark group-hover:text-brand-primary">{product.name}</p>
              <p className="mt-0.5 text-xs tabular-nums text-neutral-600">{formatPrice(calculateItemPrice(product))}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
