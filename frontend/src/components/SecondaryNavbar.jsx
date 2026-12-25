import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import useCategories from "../features/categories/hooks/useCategories";
import useFeature from "../features/settings/hooks/useFeature";
import { getPublicCollectionsApi } from "../features/products/api/productsApi";

export default function SecondaryNavbar({ isMobileSearchOpen = false, onCloseSearch }) {
  const [collections, setCollections] = useState([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const categories = useCategories();
  const bundlesEnabled = useFeature("bundleBuilder");
  const journalEnabled = useFeature("blog");
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchCollections = async () => {
      try {
        const res = await getPublicCollectionsApi();

        // 1. Safely drill through Axios and ApiResponse wrappers
        const responseBody = res.data || res;
        const extractedData =
          responseBody.data?.collections ||
          responseBody.collections ||
          responseBody.data ||
          responseBody;

        // 2. Strictly ensure we are setting an Array
        if (Array.isArray(extractedData)) {
          // Double-check: ensure we only show enabled collections
          const activeCollections = extractedData.filter(
            (col) => col.enabled !== false,
          );
          setCollections(activeCollections);
        } else {
          console.error(
            "SecondaryNavbar: Expected an array of collections, but received:",
            extractedData,
          );
          setCollections([]); // Fallback to empty array to prevent map() crashes
        }
      } catch (error) {
        console.error("Failed to load collections for navbar", error);
        setCollections([]);
      }
    };
    fetchCollections();
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSortClick = (sortType) => {
    navigate(`/products?sort=${sortType}`);
  };

  return (
    <nav aria-label="Shop" className="site-nav">
      <div className="page-width site-nav__inner">
        <div className="relative z-[80] shrink-0" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            aria-expanded={isDropdownOpen}
            className="site-nav__link"
          >
            {categories.length > 0 ? "Shop" : "Shop by collection"}
            <svg
              className={`w-4 h-4 transition-transform ${isDropdownOpen ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>

          {isDropdownOpen && (
            <div className="site-nav__menu">
              {categories.length > 0 && (
                <>
                  <p>Categories</p>
                  {categories.map((category) => (
                    <Link
                      key={category._id}
                      to={`/category/${category.slug}`}
                      onClick={() => setIsDropdownOpen(false)}
                    >
                      {category.name}
                    </Link>
                  ))}
                  <p>Collections</p>
                </>
              )}
              {collections.length > 0 ? (
                collections.map((col) => (
                  <Link
                    key={col._id}
                    to={`/collections/${col.slug}`}
                    onClick={() => setIsDropdownOpen(false)}
                  >
                    {col.name}
                  </Link>
                ))
              ) : (
                <p>No collections available</p>
              )}
              <Link
                to="/products"
                onClick={() => setIsDropdownOpen(false)}
              >
                View All Products
              </Link>
            </div>
          )}
        </div>

        {/* Right Side: Quick links and mobile close button if search is open */}
        <div className="site-nav__links">
          {bundlesEnabled && (
            <Link to="/bundles" className="site-nav__link">
              Bundles
            </Link>
          )}
          {journalEnabled && (
            <Link to="/journal" className="site-nav__link">
              Journal
            </Link>
          )}
          <button
            onClick={() => handleSortClick("createdAt")}
            className="site-nav__link"
          >
            New Arrivals
          </button>
          <button
            onClick={() => handleSortClick("bestselling")}
            className="site-nav__link"
          >
            Bestsellers
          </button>
          <button
            onClick={() => handleSortClick("featured")}
            className="site-nav__link"
          >
            Featured
          </button>

          {/* Close button on mobile if search or mobile drawer open */}
          {(isMobileSearchOpen || onCloseSearch) && (
            <button
              type="button"
              onClick={onCloseSearch}
              aria-label="Close search navbar"
              className="flex h-8 w-8 items-center justify-center rounded-full text-brand-dark hover:bg-brand-secondary/40 transition cursor-pointer md:hidden"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
