import { useState } from "react";
import { Link } from "react-router-dom";
import { calculateItemPrice } from "../../cart/cartPricing";
import useCurrency from "../../currency/hooks/useCurrency";
import WishlistButton from "../../wishlist/components/WishlistButton";
import { getImageAttributes } from "../../../utils/image";
import { getSecondImage } from "../productImages";

const IMAGE_SIZES = "(min-width: 96rem) 23rem, (min-width: 64rem) 25vw, (min-width: 48rem) 33vw, 50vw";

// Fetched when a mouse or the keyboard reaches the card, so phones never load
// it. It covers the first picture once it has arrived.
function SecondImage({ url, sizes }) {
  const [isLoaded, setIsLoaded] = useState(false);
  return (
    <div className="product-card__second" data-loaded={isLoaded}>
      <img {...getImageAttributes(url, sizes)} alt="" onLoad={() => setIsLoaded(true)} />
    </div>
  );
}

export default function ProductCard({ product, isAboveFold = false, imageSizes = IMAGE_SIZES, hasSecondImage = false }) {
  const [isReached, setIsReached] = useState(false);
  const secondImage = hasSecondImage && isReached ? getSecondImage(product) : null;
  const { formatPrice } = useCurrency();
  const finalPrice = calculateItemPrice(product);

  // Calculate how many variants this product has
  const variantCount = product.variants?.length || 0;

  return (
    <div
      className="product-card"
      onPointerEnter={hasSecondImage ? (event) => event.pointerType === "mouse" && setIsReached(true) : undefined}
      onFocus={hasSecondImage ? (event) => event.target.matches(":focus-visible") && setIsReached(true) : undefined}
    >
      <Link to={`/products/${product._id}`} className="product-card__link">
        <div className="product-card__media">
          {product.thumbnail?.url ? (
            <img {...getImageAttributes(product.thumbnail.url, imageSizes)} alt={product.name} loading={isAboveFold ? "eager" : "lazy"} />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-neutral-500">No Image</div>
          )}
          {secondImage && <SecondImage url={secondImage} sizes={imageSizes} />}

          {product.discount > 0 && <span className="product-card__discount">-{product.discount}%</span>}

          {variantCount > 1 && (
            <span className="product-card__colors">
              {/* Tiny color wheel indicator */}
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  background:
                    "conic-gradient(from 180deg, #ef4444, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)",
                }}
              />
              {variantCount} Colors
            </span>
          )}
        </div>

        <div className="product-card__info">
          <h3 className="product-card__name">{product.name}</h3>
          <p className="product-card__price">
            <span>{formatPrice(finalPrice)}</span>
            {product.discount > 0 && <s>{formatPrice(product.basePrice)}</s>}
          </p>
        </div>
      </Link>
      <WishlistButton product={product} className="product-card__wish" />
    </div>
  );
}
