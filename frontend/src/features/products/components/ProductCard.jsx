import { Link } from "react-router-dom";
import { calculateItemPrice } from "../../cart/cartPricing";
import useCurrency from "../../currency/hooks/useCurrency";
import WishlistButton from "../../wishlist/components/WishlistButton";

export default function ProductCard({ product, isAboveFold = false }) {
  const { formatPrice } = useCurrency();
  const finalPrice = calculateItemPrice(product);

  // Calculate how many variants this product has
  const variantCount = product.variants?.length || 0;

  return (
    <div className="group relative">
      <Link to={`/products/${product._id}`} className="block">
      <div className="relative mb-4 aspect-[3/4] overflow-hidden bg-brand-secondary/30">
        {/* Product Thumbnail */}
        {product.thumbnail?.url ? (
          <img
            src={product.thumbnail.url}
            alt={product.name}
            loading={isAboveFold ? "eager" : "lazy"}
            className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs uppercase tracking-wider text-neutral-400">
            No Image
          </div>
        )}

        {product.discount > 0 && (
          <div className="absolute left-3 top-3 bg-brand-dark px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
            -{product.discount}%
          </div>
        )}

        {/* NEW: Color Count Badge (Bottom Left) */}
        {variantCount > 1 && (
          <span className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5 bg-brand-dark/75 px-2 py-1.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            {/* Tiny color wheel indicator */}
            <span
              className="w-2.5 h-2.5 rounded-full shadow-inner"
              style={{
                background:
                  "conic-gradient(from 180deg, #ef4444, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)",
              }}
            ></span>
            {variantCount} Colors
          </span>
        )}
      </div>

      <h3 className="truncate text-sm font-medium text-brand-text transition-colors group-hover:text-brand-primary">
        {product.name}
      </h3>
      <div className="mt-1 flex items-center space-x-2">
        <span className="text-sm font-medium text-brand-primary">
          {formatPrice(finalPrice)}
        </span>
        {product.discount > 0 && (
          <span className="text-xs text-neutral-500 line-through">
            {formatPrice(product.basePrice)}
          </span>
        )}
      </div>
      </Link>
      <WishlistButton product={product} className="absolute right-2 top-2 z-10 h-10 w-10 rounded-full bg-brand-background/90" />
    </div>
  );
}
