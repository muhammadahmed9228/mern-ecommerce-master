import { ApiResponse } from "../../../utils/ApiResponse.js";
import { asyncHandler } from "../../../utils/asyncHandler.js";
import { optionalText, requireBoolean } from "../../../utils/validate.js";
import { bookCourier, getAirwayBill, getCourierCities, syncTracking } from "../services/courier.service.js";

export const getCities = asyncHandler(async (req, res) => {
    return res.status(200).json(new ApiResponse(200, await getCourierCities(), "Cities fetched successfully"));
});

// `retry` confirms that an earlier, unanswered booking doesn't exist at the courier
export const bookOrder = asyncHandler(async (req, res) => {
    const { city, retry } = req.body || {};
    const order = await bookCourier(req.params.id, {
        city: optionalText(city, "City", 100),
        retry: retry === undefined ? false : requireBoolean(retry, "retry")
    });
    return res.status(200).json(new ApiResponse(200, order, `Booked with ${order.courierName}`));
});

export const downloadAirwayBill = asyncHandler(async (req, res) => {
    const { trackingNumber, pdf } = await getAirwayBill(req.params.id);
    res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="label-${trackingNumber.replace(/[^\w-]/g, "")}.pdf"`,
        "Cache-Control": "no-store"
    });
    return res.status(200).send(pdf);
});

export const syncOrderTracking = asyncHandler(async (req, res) => {
    const { order, statusChanged } = await syncTracking(req.params.id);
    const message = statusChanged ? `Order is now ${order.status}` : `No change. ${order.courierName} says: ${order.courierStatus}`;
    return res.status(200).json(new ApiResponse(200, order, message));
});
