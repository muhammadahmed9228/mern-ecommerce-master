import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";
import NotFoundPage from "../../../pages/NotFoundPage";
import { getProductsApi } from "../../products/api/productsApi";
import ProductCard from "../../products/components/ProductCard";
import useFeature from "../../settings/hooks/useFeature";
import { getWishlistApi } from "../api/wishlistApi";
import { getGuestWishlist } from "../guestWishlist";

const loadProducts = async (isAuthenticated) => {
  if (isAuthenticated) return (await getWishlistApi()).data.products;

  const ids = getGuestWishlist();
  if (!ids.length) return [];
  const { data } = await getProductsApi({ ids: ids.join(","), limit: 100 });
  return data.products.sort((a, b) => ids.indexOf(b._id) - ids.indexOf(a._id));
};

const GRID = "grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6";

function WishlistContent() {
  const userId = useSelector((state) => state.auth.user?._id);
  // After sign-in, wait for guest items to be merged before fetching
  const isSynced = useSelector((state) => state.wishlist.owner === (userId || "guest"));
  const savedIds = useSelector((state) => state.wishlist.ids);
  const [products, setProducts] = useState(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!isSynced) return undefined;

    let active = true;
    loadProducts(Boolean(userId))
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, [isSynced, userId]);

  if (hasError) {
    return <p className="py-16 text-neutral-600">We couldn't load your wishlist. Please refresh the page to try again.</p>;
  }

  if (!products) {
    return (
      <div className={GRID} role="status" aria-label="Loading wishlist">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="aspect-[3/4] animate-pulse bg-brand-secondary/30" />
        ))}
      </div>
    );
  }

  // Follows the hearts, so removing an item takes it off the page at once
  const visible = products.filter((product) => savedIds.includes(product._id));

  if (visible.length === 0) {
    return (
      <div className="max-w-md py-12">
        <p className="text-2xl font-medium text-brand-dark font-serif">Nothing saved yet</p>
        <p className="mt-3 leading-relaxed text-neutral-600">
          Tap the heart on any product to keep it here for later.
        </p>
        <Link to="/products" className="mt-8 inline-block bg-brand-dark px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-primary">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className={GRID}>
      {visible.map((product) => (
        <ProductCard key={product._id} product={product} />
      ))}
    </div>
  );
}

export default function WishlistPage() {
  const enabled = useFeature("wishlist");
  const isReady = useSelector((state) => state.settings.isLoaded && !state.auth.isLoading);
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  // Wait for the flags, or a direct visit would briefly show "not found"
  if (!isReady) return <div className="min-h-[60vh]" />;
  if (!enabled) return <NotFoundPage />;

  return (
    <div className="mx-auto min-h-[60vh] max-w-6xl py-5 md:py-8">
      <SEO title={`Wishlist | ${storeConfig.name}`} description={`Your saved ${storeConfig.name} products.`} noindex />
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-brand-secondary pb-5">
        <h1 className="text-4xl font-medium text-brand-dark">Wishlist</h1>
        {!isAuthenticated && (
          <p className="text-sm text-neutral-600">
            <Link to="/login" state={{ from: { pathname: "/wishlist" } }} className="text-brand-dark underline underline-offset-4 hover:text-brand-primary">Sign in</Link>{" "}
            to keep your list on every device.
          </p>
        )}
      </div>
      <WishlistContent />
    </div>
  );
}
