import { useEffect, useState, useSyncExternalStore } from "react";
import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import { logoutApi } from "../features/auth/api/authApi";
import { logoutSuccess } from "../features/auth/authSlice";
import { toggleCart } from "../features/cart/cartSlice";
import CartModal from "../features/cart/components/CartModal";
import logoImg from "../assets/logo.png";
import SearchBar from "../components/SearchBar";
import WishlistLink from "../features/wishlist/components/WishlistLink";
import SecondaryNavbar from "../components/SecondaryNavbar";
import WhatsAppButton from "../components/WhatsAppButton";
import Footer from "../components/Footer";
import { getPublicCollectionsApi } from "../features/products/api/productsApi";
import AnnouncementBar from "../components/AnnouncementBar";
import SEO from "../components/SEO";
import CurrencySelector from "../features/currency/components/CurrencySelector";
import useCategories from "../features/categories/hooks/useCategories";
import useFeature from "../features/settings/hooks/useFeature";
import { storeConfig } from "../config/storeConfig";
import { initAnalytics } from "../utils/analytics";
import { getConsent, subscribeToConsent } from "../utils/consent";
import ConsentBanner from "../components/ConsentBanner";

export default function RootLayout() {
  const dispatch = useDispatch();
  const announcementsEnabled = useFeature("announcements");
  const bundlesEnabled = useFeature("bundleBuilder");
  const journalEnabled = useFeature("blog");
  const categories = useCategories();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useSelector((state) => state.auth);
  const { items: cartItems } = useSelector((state) => state.cart);
  const totalCartItems = cartItems.reduce(
    (total, item) => total + item.quantity,
    0,
  );

  // Track the current URL route
  const location = useLocation();
  // These pages have sections that run to the edges of the screen
  const isFullWidthPage = location.pathname === "/" || /^\/(collections|category)\//.test(location.pathname);
  const isCheckoutPage = location.pathname.includes("/checkout");
  const isAuthPage = ["/login", "/register", "/forgot-password"].includes(location.pathname) ||
    location.pathname.startsWith("/reset-password/");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [mobileCollections, setMobileCollections] = useState([]);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);

  const consent = useSyncExternalStore(subscribeToConsent, getConsent);
  useEffect(() => {
    initAnalytics(); // Does nothing until the visitor accepts
  }, [location.pathname, consent]);

  useEffect(() => {
    if (isCheckoutPage) return undefined;

    const fetchCollections = async () => {
      try {
        const response = await getPublicCollectionsApi({ limit: 100 });
        const collections = response.data?.collections || response.data || [];
        setMobileCollections(Array.isArray(collections) ? collections : []);
      } catch {
        setMobileCollections([]);
      }
    };

    fetchCollections();
  }, [isCheckoutPage]);

  useEffect(() => {
    let previousScrollY = window.scrollY;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY <= 12 || currentScrollY < previousScrollY) {
        setIsHeaderVisible(true);
      } else if (currentScrollY > previousScrollY) {
        setIsHeaderVisible(false);
        setIsMobileMenuOpen(false);
        setIsMobileSearchOpen(false);
      }
      previousScrollY = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleLogout = async () => {
    try {
      await logoutApi();
      dispatch(logoutSuccess());
      toast.success("Logged out successfully");
      navigate("/");
    } catch {
      toast.error("Logout failed");
    }
  };

  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden">
      <SEO />
      {!isCheckoutPage && announcementsEnabled && <AnnouncementBar />}
      <header className={`${isCheckoutPage ? "hidden" : "hidden md:block"} site-header sticky top-0 z-60 border-b border-(--line) transition-transform duration-300 ${isHeaderVisible ? "translate-y-0" : "-translate-y-full"}`}>
        <div className="page-width site-header__bar">
          <Link
            to="/"
            className="site-logo"
          >
            <img src={logoImg} alt={`${storeConfig.name} logo`} />
            <span>{storeConfig.name}</span>
          </Link>
          {/* Storefront search is hidden on checkout and authentication pages. */}
          {!isCheckoutPage && !isAuthPage && (
            <div className="site-header__search">
              <SearchBar isAdmin={false} />
            </div>
          )}

          {!isCheckoutPage && !isAuthPage && <nav aria-label="Account and cart" className="site-header__actions">
            <CurrencySelector />
            <WishlistLink />
            <button
              onClick={() => dispatch(toggleCart())}
              aria-label="Open cart"
              className="relative flex h-10 w-10 cursor-pointer items-center justify-center text-brand-dark transition hover:text-brand-primary"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l1.4 11.2a2 2 0 0 0 2 1.8h7.8a2 2 0 0 0 2-1.6L20.5 8H5.4" />
                <path strokeLinecap="round" d="M9 20h.01M17 20h.01" />
              </svg>
              {totalCartItems > 0 && (
                <span className="count-badge">
                  {totalCartItems}
                </span>
              )}
            </button>

            {isAuthenticated ? (
              <>
                <Link to="/profile" className="hover:text-brand-primary">
                  Hi, {user?.name.split(" ")[0]}
                </Link>
                {user?.role === "admin" && (
                  <span className="rounded bg-brand-secondary px-2 py-0.5 text-xs font-semibold text-brand-dark">
                    Admin
                  </span>
                )}
                <button
                  onClick={handleLogout}
                  className="cursor-pointer text-neutral-500 hover:text-brand-primary"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="hover:text-brand-primary">
                  Sign In
                </Link>
              </>
            )}
          </nav>}
        </div>
        {!isCheckoutPage && !isAuthPage && <SecondaryNavbar />}
      </header>

      {!isCheckoutPage && !isAuthPage && (
        <header
          className={`md:hidden site-header sticky top-0 z-60 border-b border-(--line) transition-transform duration-300 ${
            isHeaderVisible ? "translate-y-0" : "-translate-y-full"
          }`}
        >
          <div className="mobile-bar relative flex h-16 items-center justify-between px-2">
            <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen((open) => !open);
                setIsMobileSearchOpen(false);
              }}
              aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMobileMenuOpen}
              className="flex h-11 w-11 items-center justify-center text-brand-dark"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
                <path strokeLinecap="round" d={isMobileMenuOpen ? "M6 18 18 6M6 6l12 12" : "M4 7h16M4 12h16M4 17h16"} />
              </svg>
            </button>
            <WishlistLink />
            </div>

            <Link to="/" aria-label={`${storeConfig.name} home`} className="absolute left-1/2 -translate-x-1/2">
              <img src={logoImg} alt={`${storeConfig.name} logo`} className="h-11 w-auto object-contain" />
            </Link>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsMobileSearchOpen((open) => !open);
                  setIsMobileMenuOpen(false);
                }}
                aria-label={isMobileSearchOpen ? "Close search" : "Open search"}
                className="flex h-10 w-10 items-center justify-center text-brand-dark cursor-pointer"
              >
                {isMobileSearchOpen ? (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
                    <circle cx="11" cy="11" r="6.5" />
                    <path strokeLinecap="round" d="m16 16 4.25 4.25" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                onClick={() => dispatch(toggleCart())}
                aria-label="Open cart"
                className="relative flex h-10 w-10 items-center justify-center text-brand-dark"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l1.4 11.2a2 2 0 0 0 2 1.8h7.8a2 2 0 0 0 2-1.6L20.5 8H5.4" />
                  <path strokeLinecap="round" d="M9 20h.01M17 20h.01" />
                </svg>
                {totalCartItems > 0 && <span className="count-badge">{totalCartItems}</span>}
              </button>

              {isAuthenticated ? (
                <Link to="/profile" aria-label="Open profile" className="flex h-10 w-10 items-center justify-center text-brand-dark">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-brand-dark text-sm" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                      <circle cx="12" cy="8" r="3.5" />
                      <path strokeLinecap="round" d="M5 20c.8-3.2 3.2-5 7-5s6.2 1.8 7 5" />
                    </svg>
                  </span>
                </Link>
              ) : (
                <Link to="/login" aria-label="Sign In" className="flex h-10 w-10 items-center justify-center text-brand-dark">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
                    <circle cx="12" cy="8" r="3.5" />
                    <path strokeLinecap="round" d="M5 20c.8-3.2 3.2-5 7-5s6.2 1.8 7 5" />
                  </svg>
                </Link>
              )}
            </div>
          </div>

          {isMobileSearchOpen && (
            <div className="border-t border-brand-secondary bg-brand-background px-4 py-3">
              <SearchBar isAdmin={false} onClose={() => setIsMobileSearchOpen(false)} />
            </div>
          )}

          {isMobileMenuOpen && (
            <div className="mobile-menu">
              <nav aria-label="Menu">
                <Link to="/products" onClick={() => setIsMobileMenuOpen(false)}>All Products</Link>
                <Link to="/products?sort=createdAt" onClick={() => setIsMobileMenuOpen(false)}>New Arrivals</Link>
                <Link to="/products?sort=featured" onClick={() => setIsMobileMenuOpen(false)}>Featured</Link>
                <Link to="/products?sort=bestselling" onClick={() => setIsMobileMenuOpen(false)}>Best Selling</Link>
                {bundlesEnabled && <Link to="/bundles" onClick={() => setIsMobileMenuOpen(false)}>Bundles</Link>}
                {journalEnabled && <Link to="/journal" onClick={() => setIsMobileMenuOpen(false)}>Journal</Link>}
                {categories.length > 0 && <p>Categories</p>}
                {categories.map((category) => (
                  <Link key={category._id} to={`/category/${category.slug}`} onClick={() => setIsMobileMenuOpen(false)}>
                    {category.name}
                  </Link>
                ))}
                {mobileCollections.length > 0 && <p>Collections</p>}
                {mobileCollections.map((collection) => (
                  <Link key={collection._id} to={`/collections/${collection.slug}`} onClick={() => setIsMobileMenuOpen(false)}>
                    {collection.name}
                  </Link>
                ))}
                
                <CurrencySelector showLabel className="justify-between pt-6" />
                {isAuthenticated && (
                  <div className="pt-4 pb-2">
                    <button 
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        handleLogout();
                      }} 
                      className="min-h-11 cursor-pointer text-left font-medium text-red-700"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </nav>
            </div>
          )}
        </header>
      )}

      {isAuthPage && (
        <header className="site-header border-b border-(--line) md:hidden">
          <div className="mobile-bar flex h-16 items-center justify-center px-4">
            <Link to="/" aria-label={`${storeConfig.name} home`} className="site-logo">
              <img src={logoImg} alt={`${storeConfig.name} logo`} />
              <span>{storeConfig.name}</span>
            </Link>
          </div>
        </header>
      )}

      <main className={`site-main ${isFullWidthPage ? "site-main--wide" : ""}`}>
        <Outlet />
      </main>
      {/* Footer */}
      <Footer />

      {/* NEW: Global WhatsApp Floating Button */}
      {!isCheckoutPage && <WhatsAppButton />}

      <ConsentBanner />

      <CartModal />
    </div>
  );
}
