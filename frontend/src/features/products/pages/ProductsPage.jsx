import { useState, useEffect } from "react";
import { getProductsApi } from "../api/productsApi";
import ProductCard from "../components/ProductCard";
import ProductGridSkeleton from "../../../components/ProductGridSkeleton";
import CategoryFilter from "../../categories/components/CategoryFilter";
import { toast } from "react-toastify";
import { useSearchParams } from "react-router-dom";
import SEO from "../../../components/SEO";
import { pageSeo } from "../../../config/seo";

const PRODUCTS_PER_PAGE = 8;

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [searchParams, setSearchParams] = useSearchParams();

  // The URL holds the filters, so navbar links and shared addresses work too
  const search = searchParams.get("search") || "";
  const sort = searchParams.get("sort") || "createdAt";
  const category = searchParams.get("category") || "";

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);
      setPage(1);
      try {
        const response = await getProductsApi({
          search,
          sort,
          category,
          page: 1,
          limit: PRODUCTS_PER_PAGE,
        });
        setProducts(response.data.products || []);
        setTotalProducts(response.data.total || 0);
        setTotalPages(response.data.pages || 1);
      } catch {
        toast.error("Failed to load products");
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, [search, sort, category]);

  const handleViewMore = async () => {
    if (loadingMore || page >= totalPages) return;

    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const response = await getProductsApi({
        search,
        sort,
        category,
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

  const setFilter = (name, value) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  });

  return (
    <div className="pb-12">
      <SEO
        {...pageSeo.products}
        canonicalPath="/products"
      />
      <div className="page-head">
        <h1 className="section-title">All Products</h1>

        <select
          aria-label="Sort products"
          className="select-field"
          value={sort}
          onChange={(e) => setFilter("sort", e.target.value)}
        >
          <option value="createdAt">Newest First</option>
          <option value="bestselling">Bestselling</option>
          <option value="featured">Featured</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

      <CategoryFilter value={category} onChange={(value) => setFilter("category", value)} className="mb-8" />

      {loading ? (
        <ProductGridSkeleton label="Loading products" />
      ) : products.length > 0 ? (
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
        <div className="text-center py-20 text-neutral-500">
          No products found.
        </div>
      )}
    </div>
  );
}
