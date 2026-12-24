import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import SEO from "../../../components/SEO";
import { pageSeo } from "../../../config/seo";
import NotFoundPage from "../../../pages/NotFoundPage";
import useCurrency from "../../currency/hooks/useCurrency";
import { addBundleToCart } from "../../cart/cartSlice";
import useFeature from "../../settings/hooks/useFeature";
import { getBundleProductsApi, getBundlesApi } from "../api/bundlesApi";
import { describeOffer, getProgress, toBundleItems } from "../bundle";
import BundleBar from "../components/BundleBar";
import BundleProductCard from "../components/BundleProductCard";

const GRID = "grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6";

function BundleBuilder({ bundle, maxItems }) {
  const dispatch = useDispatch();
  const [picks, setPicks] = useState([]);
  const [{ products, page }, setShown] = useState({ products: bundle.products, page: 1 });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const hasMore = page < bundle.productPages;
  const nextKey = useRef(0);
  const { isFull } = getProgress(bundle, picks, maxItems);

  const countBySku = {};
  for (const { option } of picks) countBySku[option.sku] = (countBySku[option.sku] || 0) + 1;

  const handleAdd = (pick) => {
    nextKey.current += 1;
    setPicks([...picks, { ...pick, key: nextKey.current }]);
  };

  const handleShowMore = async () => {
    setIsLoadingMore(true);
    try {
      const { data } = await getBundleProductsApi(bundle._id, page + 1);
      setShown((shown) => {
        const shownIds = new Set(shown.products.map(({ _id }) => _id));
        return { products: [...shown.products, ...data.products.filter(({ _id }) => !shownIds.has(_id))], page: page + 1 };
      });
    } catch {
      toast.error("More products couldn't be loaded. Please try again.");
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleAddToCart = () => {
    const groupId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    dispatch(addBundleToCart(toBundleItems(bundle, picks, groupId))); // Opens the cart drawer
    setPicks([]);
  };

  if (products.length === 0 && !hasMore) {
    return <p className="py-12 text-neutral-600">Everything in this bundle is sold out right now. Please check back soon.</p>;
  }
  return (
    <>
      <ul className={GRID}>
        {products.map((product) => (
          <BundleProductCard key={product._id} product={product} countBySku={countBySku} isFull={isFull} onAdd={handleAdd} />
        ))}
      </ul>
      {hasMore && (
        <div className="mt-10 text-center">
          <button type="button" onClick={handleShowMore} disabled={isLoadingMore} className="cursor-pointer border border-brand-dark px-8 py-3 text-sm font-medium text-brand-dark transition-colors hover:bg-brand-dark hover:text-white disabled:cursor-wait disabled:opacity-50">
            {isLoadingMore ? "Loading..." : "Show more products"}
          </button>
        </div>
      )}
      <BundleBar bundle={bundle} picks={picks} maxItems={maxItems} onRemove={(key) => setPicks(picks.filter((pick) => pick.key !== key))} onAddToCart={handleAddToCart} />
    </>
  );
}

function BundlesContent() {
  const { formatPrice } = useCurrency();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    getBundlesApi()
      .then((response) => {
        if (active) setData(response.data);
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (hasError) return <p className="py-16 text-neutral-600">We couldn't load the bundles. Please refresh the page to try again.</p>;
  if (!data) {
    return (
      <div className={GRID} role="status" aria-label="Loading bundles">
        {[0, 1, 2, 3].map((index) => <div key={index} className="aspect-[3/4] animate-pulse bg-brand-secondary/30" />)}
      </div>
    );
  }
  if (data.bundles.length === 0) {
    return (
      <div className="max-w-md py-10">
        <h1 className="text-4xl font-medium text-brand-dark">Bundles</h1>
        <p className="mt-3 leading-relaxed text-neutral-600">There are no bundle offers at the moment.</p>
        <Link to="/products" className="mt-8 inline-block bg-brand-dark px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-primary">Browse products</Link>
      </div>
    );
  }

  const bundle = data.bundles.find((item) => item.slug === searchParams.get("bundle")) || data.bundles[0];
  return (
    <>
      {data.bundles.length > 1 && (
        <div role="group" aria-label="Choose a bundle" className="no-scrollbar mb-8 flex gap-6 overflow-x-auto border-b border-brand-secondary">
          {data.bundles.map((item) => (
            <button
              key={item._id}
              type="button"
              aria-pressed={item === bundle}
              onClick={() => setSearchParams({ bundle: item.slug }, { replace: true })}
              className={`-mb-px shrink-0 cursor-pointer border-b-2 py-3 text-sm transition-colors ${item === bundle ? "border-brand-dark font-medium text-brand-dark" : "border-transparent text-neutral-600 hover:text-brand-dark"}`}
            >
              {item.title}
            </button>
          ))}
        </div>
      )}
      <div className="mb-10 max-w-2xl">
        <h1 className="text-4xl font-medium text-brand-dark md:text-5xl">{bundle.title}</h1>
        <p className="mt-3 text-lg text-brand-dark">{describeOffer(bundle, formatPrice)}</p>
        {bundle.description && <p className="mt-2 leading-relaxed text-neutral-600">{bundle.description}</p>}
      </div>
      <BundleBuilder key={bundle._id} bundle={bundle} maxItems={data.maxItems} />
    </>
  );
}

export default function BundlesPage() {
  const enabled = useFeature("bundleBuilder");
  const isReady = useSelector((state) => state.settings.isLoaded);

  if (!isReady) return <div className="min-h-[60vh]" />;
  if (!enabled) return <NotFoundPage />;
  return (
    <div className="mx-auto min-h-[60vh] max-w-6xl py-5 md:py-8">
      <SEO {...pageSeo.bundles} canonicalPath="/bundles" />
      <BundlesContent />
    </div>
  );
}
