import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import SearchBar from "../../../components/SearchBar";
import { logoutApi } from "../../auth/api/authApi";
import { logoutSuccess } from "../../auth/authSlice";
import logoImg from "../../../assets/logo.jpeg";
import SEO from "../../../components/SEO";

export default function AdminLayout() {
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logoutApi();
      dispatch(logoutSuccess());
      toast.success("Logged out successfully");
      navigate("/admin/login", { replace: true });
    } catch (error) {
      toast.error(error.message || "Logout failed");
    }
  };

  const navItems = [
    {
      name: "Dashboard",
      path: "/admin",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
        </svg>
      ),
    },
    {
      name: "Products",
      path: "/admin/products",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="m20 7-8-4-8 4m16 0-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
    },
    {
      name: "Collections",
      path: "/admin/collections",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="m12 2 10 5-10 5L2 7l10-5Zm0 10 10 5-10 5-10-5 10-5Zm0-5" />
          <path d="m2 12 10 5 10-5" />
        </svg>
      ),
    },
    {
      name: "Orders",
      path: "/admin/orders",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="m9 14 2 2 4-4" />
        </svg>
      ),
    },
    {
      name: "Customers",
      path: "/admin/customers",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      name: "Hero Section",
      path: "/admin/hero",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        </svg>
      ),
    },
    {
      name: "HomePage Sections",
      path: "/admin/home-sections",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <rect x="3" y="3" width="18" height="6" rx="1" />
          <rect x="3" y="13" width="8" height="8" rx="1" />
          <rect x="15" y="13" width="6" height="8" rx="1" />
        </svg>
      ),
    },
    {
      name: "Announcements",
      path: "/admin/announcements",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6l-5 4H4a1 1 0 0 0-1 1Z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      ),
    },
    {
      name: "Coupons",
      path: "/admin/coupons",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
          <circle cx="7" cy="7" r="1" />
        </svg>
      ),
    },
    {
      name: "Back to Home",
      path: "/",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V10Z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-qala-cream md:flex-row">
      <SEO title="Admin Control | Qala" description="Qala administration panel." noindex />
      {/* Sidebar */}
      {isMobileMenuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-qala-espresso/60 md:hidden"
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-qala-espresso text-white shadow-2xl transition-transform duration-300 ${isDesktopSidebarOpen ? "md:static md:z-auto md:flex md:w-64 md:max-w-none md:translate-x-0 md:shadow-none" : "md:hidden"} ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="border-b border-qala-bronze/40 p-6">
          <div className="flex items-center gap-3">
            <img src={logoImg} alt="Qala Logo" className="h-10 w-10 object-contain" />
            <h2 className="text-lg font-bold uppercase tracking-wider text-qala-champagne">Admin Panel</h2>
          </div>
          <p className="mt-1 text-sm text-qala-champagne/70">
            Hello, {user?.name.split(" ")[0]}
          </p>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-2">
          {navItems.map((item) => {
            const isActive =
              location.pathname === item.path ||
              (item.path !== "/admin" &&
                location.pathname.startsWith(item.path));
            return (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-md transition text-sm font-medium ${
                  isActive
                    ? "bg-qala-bronze text-white"
                    : "text-qala-champagne/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header */}
        <header className="relative z-30 flex min-h-16 items-center justify-between gap-3 border-b border-qala-champagne bg-qala-cream px-4 py-3 sm:px-6 md:px-8">
          <button
            type="button"
            aria-label="Open admin menu"
            onClick={() => setIsMobileMenuOpen(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 md:hidden"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <button
            type="button"
            aria-label={isDesktopSidebarOpen ? "Hide sidebar" : "Show sidebar"}
            title={isDesktopSidebarOpen ? "Hide sidebar" : "Show sidebar"}
            onClick={() => setIsDesktopSidebarOpen((open) => !open)}
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 md:flex"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
              {isDesktopSidebarOpen ? (
                <path d="m16 10-2 2 2 2" />
              ) : (
                <path d="m14 10 2 2-2 2" />
              )}
            </svg>
          </button>

          <Link to="/admin" className="flex min-w-0 items-center gap-2 md:pointer-events-none md:no-underline">
            <img src={logoImg} alt="Qala Logo" className="h-9 w-9 object-contain md:hidden" />
            <h2 className="truncate text-base font-serif font-bold text-qala-espresso sm:text-xl">
            Admin Control
            </h2>
          </Link>

          {/* Inject Search Bar into Admin Header */}
          <div className="mx-8 hidden max-w-lg flex-1 lg:block">
            <SearchBar isAdmin={true} />
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-4">
            <button
              type="button"
              aria-label={isMobileSearchOpen ? "Close search" : "Open search"}
              onClick={() => setIsMobileSearchOpen((open) => !open)}
              className="flex h-10 w-10 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 lg:hidden"
            >
              {isMobileSearchOpen ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
                  <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
                  <circle cx="11" cy="11" r="6.5" />
                  <path strokeLinecap="round" d="m16 16 4.25 4.25" />
                </svg>
              )}
            </button>
            <button
              onClick={handleLogout}
              className="text-sm font-medium text-qala-bronze transition hover:text-qala-espresso"
            >
              Logout
            </button>
          </div>
        </header>

        {isMobileSearchOpen && (
          <div className="border-b border-qala-champagne bg-qala-cream px-4 py-3 lg:hidden sm:px-6">
            <SearchBar isAdmin={true} />
          </div>
        )}

        {/* Page Content */}
        <main className="min-w-0 flex-1 overflow-y-auto p-3 sm:p-5 md:p-10">
          <div className="mx-auto w-full max-w-6xl min-w-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
