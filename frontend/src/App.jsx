import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useDispatch } from "react-redux";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import AppErrorBoundary from "./components/AppErrorBoundary";
import ScrollToTop from "./components/ScrollToTop";
import ThemePreset from "./components/ThemePreset";
import { getSettingsApi } from "./features/settings/api/settingsApi";
import { setSettings, settingsFailed } from "./features/settings/settingsSlice";
import { getMeApi } from "./features/auth/api/authApi";
import {
  setCredentials,
  logoutSuccess,
  setLoading,
} from "./features/auth/authSlice";
import {
  Disclaimer,
  PrivacyPolicy,
  RefundPolicy,
  ShippingPolicy,
  TermsAndConditions,
} from './features/policies';

// Layouts
import RootLayout from "./layouts/RootLayout";

// Guards
import ProtectedRoute from "./features/auth/components/ProtectedRoute";

// Pages
import HomePage from "./pages/HomePage";
import LoginPage from "./features/auth/pages/LoginPage";
import RegisterPage from "./features/auth/pages/RegisterPage";
import ForgotPasswordPage from "./features/auth/pages/ForgotPasswordPage";
import ResetPasswordPage from "./features/auth/pages/ResetPasswordPage";
import VerifyEmailPage from "./features/auth/pages/VerifyEmailPage";
import ProfilePage from "./features/auth/pages/ProfilePage";
import ProductsPage from "./features/products/pages/ProductsPage";
import ProductDetailPage from "./features/products/pages/ProductDetailPage";
import CartPage from "./features/cart/pages/CartPage";
import CheckoutPage from "./features/checkout/pages/CheckoutPage";
import OrderSuccessPage from "./features/checkout/pages/OrderSuccessPage";
import PaymentReturnPage from "./features/payments/pages/PaymentReturnPage";
import JournalPage from "./features/blog/pages/JournalPage";
import JournalPostPage from "./features/blog/pages/JournalPostPage";
import TrackOrderPage from "./features/orders/pages/TrackOrderPage";
import BundlesPage from "./features/bundles/pages/BundlesPage";
import WishlistPage from "./features/wishlist/pages/WishlistPage";
import useWishlistSync from "./features/wishlist/hooks/useWishlistSync";
import CollectionPage from "./features/products/pages/CollectionPage";
import RecoverCartPage from "./features/abandonedCart/pages/RecoverCartPage";
import UnsubscribePage from "./features/abandonedCart/pages/UnsubscribePage";
import NotFoundPage from "./pages/NotFoundPage";
import ServerErrorPage from "./pages/ServerErrorPage";

const AdminRoutes = lazy(() => import("./features/admin/AdminRoutes"));

export default function App() {
  const dispatch = useDispatch();
  useWishlistSync();

  useEffect(() => {
    // Global authentication check on app load/refresh
    getMeApi()
      .then((res) => dispatch(setCredentials(res.data)))
      .catch(() => dispatch(logoutSuccess()))
      .finally(() => dispatch(setLoading(false)));

    // On failure the defaults in config/features.js stay in place
    getSettingsApi()
      .then((res) => dispatch(setSettings(res.data)))
      .catch(() => dispatch(settingsFailed()));
  }, [dispatch]);

  return (
    <>
      <ToastContainer
        position="bottom-right"
        autoClose={3000}
        closeOnClick
        pauseOnHover
        newestOnTop
        toastClassName="store-toast"
      />
      <BrowserRouter>
        <ThemePreset />
        <ScrollToTop />
        <AppErrorBoundary>
        <Routes>
          {/* Customer Facing Routes */}
          <Route path="/" element={<RootLayout />}>
            <Route index element={<HomePage />} />
            <Route path="collections/:slug" element={<CollectionPage />} />
            <Route path="category/:slug" element={<CollectionPage type="category" />} />
            <Route path="bundles" element={<BundlesPage />} />
            <Route path="journal" element={<JournalPage />} />
            <Route path="journal/:slug" element={<JournalPostPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password/:token" element={<ResetPasswordPage />} />
            <Route path="verify-email/:token" element={<VerifyEmailPage />} />

            {/* Policy Routes */}
            <Route path="disclaimer" element={<Disclaimer />} />
            <Route path="privacy-policy" element={<PrivacyPolicy />} />
            <Route path="refund-policy" element={<RefundPolicy />} />
            <Route path="shipping-policy" element={<ShippingPolicy />} />
            <Route path="terms-and-conditions" element={<TermsAndConditions />} />


            <Route path="products" element={<ProductsPage />} />
            <Route path="products/:id" element={<ProductDetailPage />} />
            <Route path="wishlist" element={<WishlistPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="recover-cart/:token" element={<RecoverCartPage />} />
            <Route path="unsubscribe/:token" element={<UnsubscribePage />} />
            <Route path="order-success" element={<OrderSuccessPage />} />
            <Route path="track-order" element={<TrackOrderPage />} />
            <Route path="500" element={<ServerErrorPage />} />

            {/* Protected Customer Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="profile" element={<ProfilePage />} />
              <Route path="payment/return/:orderNumber?" element={<PaymentReturnPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Admin Facing Routes */}
          <Route
            path="/admin/*"
            element={(
              <Suspense fallback={<div role="status" className="py-12 text-center text-neutral-600">Loading...</div>}>
                <AdminRoutes />
              </Suspense>
            )}
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </AppErrorBoundary>
      </BrowserRouter>
    </>
  );
}
