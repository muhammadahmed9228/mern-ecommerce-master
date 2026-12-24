import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authenticate } from "../modules/auth/session.service.js";

const getAccessToken = (req) => req.cookies?.accessToken || req.header("Authorization")?.replace("Bearer ", "");

export const verifyJWT = asyncHandler(async (req, res, next) => {
    const token = getAccessToken(req);
    if (!token) throw new ApiError(401, "Unauthorized request");

    req.user = await authenticate(token);
    if (!req.user) throw new ApiError(401, "Invalid Access Token");
    next();
});

export const authorizeAdmin = asyncHandler(async (req, res, next) => {
    if (req.user.role !== "admin") {
        throw new ApiError(403, "Access denied. Admin authorization required.");
    }
    next();
});

// Guests, and anyone whose session has ended, continue without req.user
export const optionalAuth = asyncHandler(async (req, res, next) => {
    const user = await authenticate(getAccessToken(req));
    if (user) req.user = user;
    next();
});
