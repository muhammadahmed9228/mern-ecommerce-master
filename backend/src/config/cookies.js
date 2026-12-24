import jwt from "jsonwebtoken";

export const SAME_SITE_VALUES = ["strict", "lax", "none"];

// COOKIE_SAME_SITE: "lax" suits a shop and API on one domain (www.example.com
// and api.example.com). "none" is needed when they are on different domains,
// but some browsers block such cookies.
export const getCookieOptions = () => {
    const isProduction = process.env.NODE_ENV === "production";
    const sameSite = process.env.COOKIE_SAME_SITE?.trim().toLowerCase() || (isProduction ? "none" : "strict");
    return {
        httpOnly: true,
        secure: isProduction || sameSite === "none", // Browsers refuse "none" without it
        sameSite
    };
};

// The cookie lasts as long as its token, so logins survive closing the browser
export const getTokenCookieOptions = (token) => ({
    ...getCookieOptions(),
    maxAge: jwt.decode(token).exp * 1000 - Date.now()
});
