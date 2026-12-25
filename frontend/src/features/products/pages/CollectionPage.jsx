import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "react-toastify";
import { getCategoryBySlugApi } from "../../categories/api/categoriesApi";
import { getCollectionBySlugApi, getProductsApi } from "../api/productsApi";
import ProductCard from "../components/ProductCard";
import ProductGridSkeleton from "../../../components/ProductGridSkeleton";
import SEO from "../../../components/SEO";
import { getCategorySeo, getCollectionSeo } from "../../../config/seo";
import { getImageAttributes } from "../../../utils/image";

const PRODUCTS_PER_PAGE = 8;

// Category pages share this layout; only where the details come from differs.
const SOURCES = {
  collection: { path: "/collections", fetchBySlug: getCollectionBySlugApi, getSeo: getCollectionSeo, getImage: (item) => item.image?.url },
  category: { path: "/category", fetchBySlug: getCategoryBySlugApi, getSeo: getCategorySeo, getImage: (item) => item.imageUrl },
};

export default function CollectionPage({ type = "collection" }) {
  const source = SOURCES[type];
  const { slug } = useParams();
  const [collection, setCollection] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [sort, setSort] = useState("createdAt");

  useEffect(() => {
    const fetchCollectionAndProducts = async () => {
      setLoading(true);
      setPage(1);
      try {
        // 1. Fetch collection details by slug
        const colRes = await SOURCES[type].fetchBySlug(slug);
        const colData = colRes.data;
        setCollection(colData);

        // 2. Fetch products belonging to this collection
        const prodRes = await getProductsApi({
          [type]: colData._id,
          sort,
          page: 1,
          limit: PRODUCTS_PER_PAGE,
        });
        setProducts(prodRes.data.products || []);
        setTotalProducts(prodRes.data.total || 0);
        setTotalPages(prodRes.data.pages || 1);
      } catch (error) {
        setCollection(null);
        if (error.statusCode !== 404) toast.error(`Failed to load ${type}`);
      } finally {
        setLoading(false);
      }
    };
    
    fetchCollectionAndProducts();
  }, [type, slug, sort]);

  const handleViewMore = async () => {
    if (loadingMore || page >= totalPages || !collection) return;

    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const response = await getProductsApi({
        [type]: collection._id,
        sort,
        page: nextPage,
        limit: PRODUCTS_PER_PAGE,
      });
      setProducts((currentProducts) => [
        ...currentProducts,
        ...(response.data.products || []),
      ]);
      setPage(nextPage);
    } catch {
      toast.error("Failed to load more products");
    } finally {
      setLoadingMore(false);
    }
  };

  if (loading) return <div className="page-width py-12"><ProductGridSkeleton label={`Loading ${type}`} /></div>;
  if (!collection) return <div className="py-20 text-center capitalize">{type} not found.</div>;

  return (
    <div className="pb-16">
      <SEO
        {...source.getSeo(collection)}
        canonicalPath={`${source.path}/${collection.slug}`}
        image={source.getImage(collection)}
        type="website"
      />
      <header className={`page-width collection-hero collection-hero--${source.getImage(collection) ? "image" : "plain"}`}>
        {source.getImage(collection) && (
          <div className="collection-hero__media">
            <img {...getImageAttributes(source.getImage(collection), "100vw")} alt="" fetchPriority="high" />
          </div>
        )}
        <div className="collection-hero__body">
          <h1 className="section-title">{collection.name}</h1>
          {collection.description && <p className="collection-hero__text">{collection.description}</p>}
        </div>
      </header>

      <div className="page-width">
        {(collection.parent || collection.children?.length > 0) && (
          <nav aria-label="Related categories" className="mt-6 flex flex-wrap gap-2 text-sm">
            {collection.parent && (
              <Link to={`/category/${collection.parent.slug}`} className="border border-transparent py-2 pr-4 text-neutral-600 underline underline-offset-4 hover:text-brand-primary">
                All {collection.parent.name}
              </Link>
            )}
            {collection.children?.map((child) => (
              <Link key={child._id} to={`/category/${child.slug}`} className="border border-brand-secondary px-4 py-2 text-brand-dark transition-colors hover:border-brand-dark">
                {child.name}
              </Link>
            ))}
          </nav>
        )}

        {/* Sorting Controls */}
        <div className="listing-bar">
          <p>{totalProducts} {totalProducts === 1 ? "Product" : "Products"}</p>
          <select
            aria-label="Sort products"
            className="select-field"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="createdAt">Newest First</option>
            <option value="bestselling">Bestselling</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>

        {/* Product Grid */}
        {products.length > 0 ? (
          <>
            <h2 className="sr-only">Products</h2>
            <div className="product-grid">
              {products.map((product, index) => (
                <ProductCard key={product._id} product={product} isAboveFold={index < 4} />
              ))}
            </div>
            {page < totalPages && (
              <div className="mt-12 flex flex-col items-center gap-4">
                <p className="text-sm text-neutral-500">
                  Showing {products.length} of {totalProducts} products
                </p>
                <button
                  type="button"
                  onClick={handleViewMore}
                  disabled={loadingMore}
                  className="button button--outline"
                >
                  {loadingMore ? "Loading..." : "View More"}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="py-16">
            <h2 className="mb-2 text-2xl font-medium text-brand-dark">No products found</h2>
            <p className="text-neutral-500 mb-6">We are currently updating this {type}. Check back soon!</p>
            <Link to="/products" className="button">Continue Shopping</Link>
          </div>
        )}
      </div>
    </div>
  );
}
