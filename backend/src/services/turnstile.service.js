import axios from "axios";
import { ApiError } from "../utils/ApiError.js";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Stops the request unless Cloudflare accepts the token. Each token works only
// once, so the storefront gets a new one after every failed attempt.
export const assertHuman = async (token) => {
    if (typeof token !== "string" || !token) throw new ApiError(400, "Security token is missing.");

    let success = false;
    try {
        const { data } = await axios.post(
            VERIFY_URL,
            { secret: process.env.TURNSTILE_SECRET_KEY, response: token },
            { timeout: 10000 }
        );
        success = data.success;
    } catch (error) {
        console.error("Turnstile check failed:", error.message);
    }
    if (!success) throw new ApiError(400, "Security verification failed. Please try again.");
};
