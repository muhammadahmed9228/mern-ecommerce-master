import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { ANALYTICS_RANGES, getAnalytics } from "./analytics.service.js";

export const getAdminAnalytics = asyncHandler(async (req, res) => {
    const range = req.query.range || "30d";
    if (typeof range !== "string" || !Object.hasOwn(ANALYTICS_RANGES, range)) {
        throw new ApiError(400, `range must be one of: ${Object.keys(ANALYTICS_RANGES).join(", ")}`);
    }
    return res.status(200).json(new ApiResponse(200, await getAnalytics(range), "Analytics fetched successfully"));
});
