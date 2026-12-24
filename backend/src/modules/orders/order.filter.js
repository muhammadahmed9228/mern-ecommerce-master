import { getDateRangeFilter } from "../../utils/storeDates.js";

// Search and date filters shared by the admin order list and the export
export const buildOrderFilter = ({ search, ...dates }) => {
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

    const createdAt = getDateRangeFilter(dates);
    if (createdAt) filter.createdAt = createdAt;
    return filter;
};
