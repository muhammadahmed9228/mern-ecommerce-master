import { isKnownFeature } from "../config/features.js";
import { assertFeatureEnabled } from "../modules/settings/settings.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

// Usage: router.use(requireFeature("wishlist"))
export const requireFeature = (featureName) => {
    // Fail at startup on a typo rather than silently blocking the route.
    if (!isKnownFeature(featureName)) {
        throw new Error(`requireFeature: unknown feature "${featureName}"`);
    }

    return asyncHandler(async (req, res, next) => {
        await assertFeatureEnabled(featureName);
        next();
    });
};
