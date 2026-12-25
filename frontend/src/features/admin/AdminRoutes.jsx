import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import NotFoundPage from "../../pages/NotFoundPage";
import AdminRoute from "../auth/components/AdminRoute";
import AdminLoginPage from "../auth/pages/AdminLoginPage";
import AdminLayout from "./layouts/AdminLayout";
import AdminAnalyticsPage from "./pages/AdminAnalyticsPage";
import AdminAnnouncementsPage from "./pages/AdminAnnouncementsPage";
import AdminBundlesPage from "./pages/AdminBundlesPage";
import AdminCategoriesPage from "./pages/AdminCategoriesPage";
import AdminCollectionsPage from "./pages/AdminCollectionsPage";
import AdminCouponsPage from "./pages/AdminCouponsPage";
import AdminCustomersPage from "./pages/AdminCustomersPage";
import AdminHeroPage from "./pages/AdminHeroPage";
import AdminHomeSectionsPage from "./pages/AdminHomeSectionsPage";
import AdminLookbooksPage from "./pages/AdminLookbooksPage";
import AdminOrdersPage from "./pages/AdminOrdersPage";
import AdminProductsPage from "./pages/AdminProductsPage";
import AdminReviewsPage from "./pages/AdminReviewsPage";
import AdminSettingsPage from "./pages/AdminSettingsPage";
import CreateProductPage from "./pages/CreateProductPage";
import DashboardPage from "./pages/DashboardPage";
import EditProductPage from "./pages/EditProductPage";

// The text editor is large, and only this page needs it
const AdminBlogPage = lazy(() => import("./pages/AdminBlogPage"));

// Everything under /admin. App.jsx loads this file only when it is needed, so
// shoppers don't download the admin panel. Don't import it anywhere else.
export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginPage />} />
      <Route element={<AdminRoute />}>
        <Route element={<AdminLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="products/new" element={<CreateProductPage />} />
          <Route path="products/:id/edit" element={<EditProductPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="customers" element={<AdminCustomersPage />} />
          <Route path="hero" element={<AdminHeroPage />} />
          <Route path="collections" element={<AdminCollectionsPage />} />
          <Route path="home-sections" element={<AdminHomeSectionsPage />} />
          <Route path="announcements" element={<AdminAnnouncementsPage />} />
          <Route path="coupons" element={<AdminCouponsPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="bundles" element={<AdminBundlesPage />} />
          <Route path="reviews" element={<AdminReviewsPage />} />
          <Route path="lookbooks" element={<AdminLookbooksPage />} />
          <Route path="blog" element={<Suspense fallback={<div className="py-10 text-center">Loading...</div>}><AdminBlogPage /></Suspense>} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
