import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import mongoSanitize from "express-mongo-sanitize"; 
import { globalLimiter } from "./middleware/rateLimiter.middleware.js"; 
import { errorHandler } from "./middleware/error.middleware.js";
import { verifyCsrfToken } from "./middleware/csrf.middleware.js";
import { ApiError } from "./utils/ApiError.js";
import { ApiResponse } from "./utils/ApiResponse.js";

const app = express();

// Render/Cloudflare/AWS runs the service behind a reverse proxy.
// Set TRUST_PROXY_HOPS in your environment if there are multiple proxies (e.g. Cloudflare -> Render = 2)
app.set("trust proxy", process.env.TRUST_PROXY_HOPS ? parseInt(process.env.TRUST_PROXY_HOPS, 10) : 1);

// Public process health check for Render and uptime monitors.
app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

// Middleware
app.use(helmet());
// SEO files must remain reachable by crawlers and static hosting checks that
// do not send a browser Origin header.
app.use("/", seoRouter);
// These need the unread body
app.use("/api/v1/payments/webhook", paymentWebhookRouter);
app.use("/api/v1/whatsapp/webhook", whatsappWebhookRouter);
// Parse environment origins and trim any accidental whitespaces
const allowedOrigins = process.env.CORS_ORIGIN 
  ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim()) 
  : [];

app.use(cors({
    origin: function (origin, callback) {
        // 1. Allow non-browser requests (like Postman) ONLY in development environment
        const isDevelopment = process.env.NODE_ENV === 'development';
        
        // 2. Check if the incoming origin is authorized
        if (!origin && isDevelopment) {
            callback(null, true);
        } else if (allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new ApiError(403, "Not allowed by CORS"));
        }
    },
    credentials: true
}));

// Orders and products can be long: many lines, measurements and photos
const LARGE_BODY_PATHS = ["/api/v1/orders", "/api/v1/abandoned-carts", "/api/v1/products", "/api/v1/admin/blog"];
const parseJson = express.json({ limit: "16kb" });
const parseLargeJson = express.json({ limit: "256kb" });
app.use((req, res, next) =>
    (LARGE_BODY_PATHS.some((path) => req.path.startsWith(path)) ? parseLargeJson : parseJson)(req, res, next));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(cookieParser());
// All state-changing API requests must include the CSRF token paired with
// the cookie issued by /auth/csrf-token.
app.use(`/api/v1`, verifyCsrfToken);

// FIX: Make req.query writable for Express 5 so mongo-sanitize doesn't crash
app.use((req, res, next) => {
    Object.defineProperty(req, 'query', {
        value: { ...req.query },
        writable: true,
        configurable: true,
        enumerable: true,
    });
    next();
});

// Data Sanitization against NoSQL query injection
app.use(mongoSanitize());
// Apply global rate limiting to all /api routes
app.use("/api", globalLimiter);

// Base API Route
const API_PREFIX = "/api/v1";

// Health Check Endpoint
app.get(`${API_PREFIX}/health`, (req, res) => {
    res.status(200).json(new ApiResponse(200, null, "Server is running perfectly"));
});

// Route Imports
import authRouter from "./modules/auth/auth.routes.js";
import collectionRouter from "./modules/collections/collection.routes.js";
import productRouter from "./modules/products/product.routes.js";
import uploadRouter from "./modules/uploads/upload.routes.js";
import orderRouter from "./modules/orders/order.routes.js";
import adminRouter from "./modules/admin/admin.routes.js";
import customerRouter from "./modules/customers/customer.routes.js";
import homeRouter from "./modules/homepage/hero.routes.js";
import sectionRouter from "./modules/homepage/section.routes.js";
import announcementRouter from "./modules/announcements/announcement.routes.js";
import couponRouter from "./modules/coupons/coupon.routes.js";
import wishlistRouter from "./modules/wishlist/wishlist.routes.js";
import lookbookRouter from "./modules/lookbooks/lookbook.routes.js";
import categoryRouter from "./modules/categories/category.routes.js";
import bundleRouter from "./modules/bundles/bundle.routes.js";
import reviewRouter from "./modules/reviews/review.routes.js";
import stockAlertRouter from "./modules/stockAlerts/stockAlert.routes.js";
import abandonedCartRouter from "./modules/abandonedCarts/abandonedCart.routes.js";
import settingsRouter from "./modules/settings/settings.routes.js";
import blogRouter from "./modules/blog/routes/blog.routes.js";
import paymentRouter, { paymentWebhookRouter } from "./modules/payments/routes/payment.routes.js";
import whatsappWebhookRouter from "./modules/whatsapp/whatsapp.routes.js";
import seoRouter from "./modules/seo/seo.routes.js";

// Routes Declaration
app.use(`${API_PREFIX}/auth`, authRouter);
app.use(`${API_PREFIX}/collections`, collectionRouter);
app.use(`${API_PREFIX}/products`, productRouter);
app.use(`${API_PREFIX}/uploads`, uploadRouter);
app.use(`${API_PREFIX}/orders`, orderRouter);
app.use(`${API_PREFIX}/admin`, adminRouter);
app.use(`${API_PREFIX}/customers`, customerRouter);
app.use(`${API_PREFIX}/home`, homeRouter);
app.use(`${API_PREFIX}/home-sections`, sectionRouter);
app.use(`${API_PREFIX}/announcements`, announcementRouter);
app.use(`${API_PREFIX}/coupons`, couponRouter);
app.use(`${API_PREFIX}/settings`, settingsRouter);
app.use(`${API_PREFIX}/wishlist`, wishlistRouter);
app.use(`${API_PREFIX}/lookbooks`, lookbookRouter);
app.use(`${API_PREFIX}/categories`, categoryRouter);
app.use(`${API_PREFIX}/bundles`, bundleRouter);
app.use(`${API_PREFIX}/reviews`, reviewRouter);
app.use(`${API_PREFIX}/stock-alerts`, stockAlertRouter);
app.use(`${API_PREFIX}/abandoned-carts`, abandonedCartRouter);
app.use(`${API_PREFIX}/payments`, paymentRouter);
app.use(`${API_PREFIX}/blog`, blogRouter);

// Unknown API addresses answer in JSON, like every other error
app.use("/api", (req, res, next) => next(new ApiError(404, "This API endpoint does not exist")));

// Global Error Handler
app.use(errorHandler);

export { app };
