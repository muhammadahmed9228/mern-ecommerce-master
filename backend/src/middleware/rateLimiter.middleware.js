import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { ApiError } from "../utils/ApiError.js";
import { ipKeyGenerator } from "express-rate-limit";

const GLOBAL_LIMIT = 400;
const ADMIN_LIMIT = 10000; //was 2000
const WINDOW_MS = 15 * 60 * 1000;

const getAdminToken = (req) => {
    // Cache the result on the request object since this function is called multiple times per request
    if (req.adminToken !== undefined) return req.adminToken;

    const token = req.cookies?.accessToken || req.header("Authorization")?.replace("Bearer ", "");

    if (!token || !process.env.ACCESS_TOKEN_SECRET) {
        req.adminToken = null;
        return null;
    }

    // Lightweight payload parsing to prevent CPU exhaustion (jwt.verify is expensive)
    const decoded = jwt.decode(token);
    
    // If the token isn't claiming to be an admin, skip expensive signature verification
    if (!decoded || decoded.role !== "admin" || !decoded._id) {
        req.adminToken = null;
        return null;
    }

    // It claims to be an admin, so we must verify the signature to prevent forged token exploits
    try {
        const verified = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
        const adminToken = verified.role === "admin" && verified._id ? verified : null;
        req.adminToken = adminToken;
        return adminToken;
    } catch {
        req.adminToken = null;
        return null;
    }
};

// Public/customer traffic stays at 100 requests per 15 minutes per IP.
// A signed admin token receives a higher account-based limit for dashboard work.
export const globalLimiter = rateLimit({
    windowMs: WINDOW_MS,
    limit: (req) => getAdminToken(req) ? ADMIN_LIMIT : GLOBAL_LIMIT,
    keyGenerator: (req) => {
        const adminToken = getAdminToken(req);
        return adminToken ? `admin:${adminToken._id}` : ipKeyGenerator(req.ip);
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        const message = getAdminToken(req)
            ? "Too many admin requests, please try again after 15 minutes"
            : "Too many requests from this IP, please try again after 15 minutes";
        next(new ApiError(429, message));
    },
});

// Strict Auth Limiter: 6 failed attempts per 15 minutes per IP
export const authLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 6,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many authentication attempts, please try again later"));
    },
});

// Counts wrong passwords per account, so a stolen session can't be used to
// guess the current password. Runs after verifyJWT.
export const changePasswordLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => String(req.user._id),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many attempts, please try again in 15 minutes"));
    },
});

// Refresh is intentionally separate from login attempts because normal
// session renewal can happen more frequently while several tabs are open.
export const refreshLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many session refresh attempts, please try again later"));
    },
});

export const googleAuthLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 30,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many Google authentication attempts, please try again later"));
    },
});

export const verificationLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many verification attempts, please try again later"));
    },
});

// Public order lookup: 10 failed attempts per 15 minutes per IP. Customers
// re-checking their own order are not limited.
export const trackOrderLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many attempts, please try again in 15 minutes"));
    },
});

// Public forms that store data or send email: 10 submissions per 15 minutes per
// IP. Successful ones count too.
const createFormLimiter = (message, max = 10) => rateLimit({
    windowMs: WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, message));
    },
});

export const reviewLimiter = createFormLimiter("Too many reviews submitted, please try again in 15 minutes");
export const stockAlertLimiter = createFormLimiter("Too many requests, please try again in 15 minutes");

export const passwordResetLimiter = createFormLimiter("Too many password reset requests, please try again in 15 minutes", 5);

// Generous, because customers of one mobile network can share an IP
export const createOrderLimiter = createFormLimiter("Too many orders from your network, please try again in 15 minutes", 30);

// Saved in the background while the customer fills in the checkout form
export const abandonedCartLimiter = createFormLimiter("Too many requests, please try again in 15 minutes", 40);

// Webhooks all come from the provider's few addresses, and a refused one is sent again
export const paymentWebhookLimiter = createFormLimiter("Too many requests, please try again later", 3000);
export const whatsappWebhookLimiter = createFormLimiter("Too many requests, please try again later", 3000);
export const initiatePaymentLimiter = createFormLimiter("Too many payment attempts, please try again in 15 minutes", 30);
export const verifyPaymentLimiter = createFormLimiter("Too many requests, please try again in 15 minutes", 150);

export const unsubscribeLimiter = createFormLimiter("Too many requests, please try again in 15 minutes", 20);

// Strict Coupon Apply Limiter: 10 attempts per 15 minutes per IP
export const couponApplyLimiter = rateLimit({
    windowMs: WINDOW_MS,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
        next(new ApiError(429, "Too many coupon attempts, please try again later"));
    },
});
