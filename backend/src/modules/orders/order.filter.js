import { ApiError } from "../../utils/ApiError.js";

// Search and date filters shared by the admin order list and the export
export const buildOrderFilter = ({ search, dateRange, dateFrom, dateTo }) => {
    const filter = {};

    // Search by Order ID, Name, or Phone
    if (search) {
        // Escaped, so a phone number starting with + is searched for as typed
        const pattern = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
        filter.$or = [
            { orderNumber: pattern },
            { "customerInfo.name": pattern },
            { "customerInfo.phone": pattern }
        ];
    }

    const now = new Date();
    let rangeStart;
    let rangeEnd;

    if (dateRange === "today") {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    } else if (dateRange === "this_week") {
        const day = now.getDay();
        rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day);
        rangeEnd = new Date(rangeStart);
        rangeEnd.setDate(rangeStart.getDate() + 7);
    } else if (dateRange === "this_month") {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
        rangeEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    } else if (dateRange === "this_year") {
        rangeStart = new Date(now.getFullYear(), 0, 1);
        rangeEnd = new Date(now.getFullYear() + 1, 0, 1);
    } else if (dateRange === "custom") {
        rangeStart = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
        rangeEnd = dateTo ? new Date(`${dateTo}T00:00:00`) : null;
        if (rangeEnd) rangeEnd.setDate(rangeEnd.getDate() + 1);

        if ((rangeStart && Number.isNaN(rangeStart.getTime())) || (rangeEnd && Number.isNaN(rangeEnd.getTime()))) {
            throw new ApiError(400, "Invalid custom date range provided");
        }
        if (rangeStart && rangeEnd && rangeStart >= rangeEnd) {
            throw new ApiError(400, "Custom start date must be before the end date");
        }
    }

    if (rangeStart || rangeEnd) {
        filter.createdAt = {};
        if (rangeStart) filter.createdAt.$gte = rangeStart;
        if (rangeEnd) filter.createdAt.$lt = rangeEnd;
    }
    return filter;
};
