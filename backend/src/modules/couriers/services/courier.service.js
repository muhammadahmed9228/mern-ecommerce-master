import { ApiError } from "../../../utils/ApiError.js";
import { Order, ORDER_STATUSES } from "../../orders/order.model.js";
import { BOOKING_TIMEOUT_MS, changeOrderStatus } from "../../orders/order.status.js";
import { mockProvider } from "../providers/mock.provider.js";
import { postexProvider } from "../providers/postex.provider.js";

const PROVIDERS = { postex: postexProvider, mock: mockProvider };
const BOOKABLE_STATUSES = ["Pending", "Confirmed", "Processing"];
const CITY_CACHE_MS = 12 * 60 * 60 * 1000;

const getProvider = (name) => {
    const provider = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : null;
    return provider?.isConfigured() ? provider : null;
};
const getActiveProvider = () => getProvider(process.env.COURIER_PROVIDER?.trim().toLowerCase());

export const isCourierConfigured = () => Boolean(getActiveProvider());

const requireProvider = (provider) => {
    if (!provider) throw new ApiError(503, "Courier booking isn't set up on the server yet");
    return provider;
};

// A courier's refusal is worth reading, so its message is passed on
const toApiError = (error) => (error instanceof ApiError ? error : new ApiError(502, error.message));

let cityCache = null;

export const getCourierCities = async () => {
    const provider = requireProvider(getActiveProvider());
    if (cityCache?.provider !== provider.name || cityCache.expiresAt < Date.now()) {
        const cities = await provider.getCities().catch((error) => { throw toApiError(error); });
        const unique = [...new Set(cities)].sort((a, b) => a.localeCompare(b));
        cityCache = { provider: provider.name, cities: unique, expiresAt: Date.now() + CITY_CACHE_MS };
    }
    return { courier: provider.label, cities: cityCache.cities };
};

export const clearCityCache = () => {
    cityCache = null;
};

const assertBookable = (order) => {
    if (order.trackingNumber) throw new ApiError(409, `This order is already booked with ${order.courierName} (${order.trackingNumber})`);
    if (!BOOKABLE_STATUSES.includes(order.status)) throw new ApiError(409, `A ${order.status.toLowerCase()} order can't be booked`);
    if (order.paymentMethod === "ONLINE" && order.paymentStatus !== "paid") throw new ApiError(409, "This order hasn't been paid yet");
    if (order.fulfillment?.trackingNumber) {
        throw new ApiError(409, "This order already has a tracking number. Remove it from the fulfillment details to book a courier.");
    }
};

// Marks the order as being booked. Only one request can do so. After an
// answer that never came, an admin has to confirm that nothing was booked.
const claimOrder = async (order, retry) => {
    const claimed = await Order.findOneAndUpdate(
        {
            _id: order._id,
            status: order.status,
            trackingNumber: { $in: ["", null] },
            $or: [
                { courierBookingStartedAt: null },
                ...(retry ? [{ courierBookingStartedAt: { $lt: new Date(Date.now() - BOOKING_TIMEOUT_MS) } }] : [])
            ]
        },
        { courierBookingStartedAt: new Date() }
    );
    if (claimed) return;
    throw new ApiError(409, retry
        ? "A booking for this order is still running. Please wait two minutes and try again."
        : "A booking for this order was already started. Reload the order to see how it went.");
};

// A shipment this order may already have at the courier. If the courier can't
// say, it is up to the admin, who has to look in its portal.
const findExisting = (provider, order, since) =>
    provider.findShipment({ orderNumber: order.orderNumber, since }).catch((error) => {
        console.error(`Looking for order ${order.orderNumber} at ${provider.label} failed: ${error.message}`);
        return null;
    });

export const bookCourier = async (orderId, { city, retry = false } = {}) => {
    const provider = requireProvider(getActiveProvider());
    const order = await Order.findById(orderId);
    if (!order) throw new ApiError(404, "Order not found");
    assertBookable(order);

    const wanted = (city || order.shippingInfo.city).trim().toLowerCase();
    const { cities } = await getCourierCities();
    const matchedCity = cities.find((name) => name.toLowerCase() === wanted);
    if (!matchedCity) throw new ApiError(400, `${provider.label} doesn't deliver to "${city || order.shippingInfo.city}". Choose a city from its list.`);

    await claimOrder(order, retry);

    // The earlier try may have worked after all
    let shipment = order.courierBookingStartedAt && await findExisting(provider, order, order.courierBookingStartedAt.getTime());
    try {
        shipment ||= await provider.createShipment({
            order,
            city: matchedCity,
            // What the rider collects: bank transfers and online orders are already settled
            codAmount: order.paymentMethod === "COD" ? order.pricing.total : 0
        });
    } catch (error) {
        console.error(`Booking order ${order.orderNumber} with ${provider.label} failed: ${error.message}`);
        if (error.isUncertain) shipment = await findExisting(provider, order, Date.now());
        if (error.isUncertain && !shipment) {
            throw new ApiError(502, `${provider.label} didn't confirm the booking. Look for order ${order.orderNumber} in its portal before trying again, so it isn't booked twice.`);
        }
        if (!shipment) {
            await Order.updateOne({ _id: order._id }, { courierBookingStartedAt: null });
            throw toApiError(error);
        }
    }

    const { trackingNumber, courierStatus } = shipment;
    try {
        const { order: updated } = await changeOrderStatus(order._id, "Shipped", (current) => {
            current.courierName = provider.label;
            current.courierProvider = provider.name;
            current.trackingNumber = trackingNumber;
            current.courierStatus = courierStatus;
            current.courierBookedAt = new Date();
            current.fulfillment.courier = provider.label;
            current.fulfillment.trackingNumber = trackingNumber;
        });
        return updated;
    } catch (error) {
        console.error(`Order ${order.orderNumber} was booked as ${trackingNumber}, but could not be saved:`, error);
        throw new ApiError(500, `${provider.label} booked this order as ${trackingNumber}, but it couldn't be saved here. Enter that tracking number in the fulfillment details.`);
    }
};

const getBookedOrder = async (orderId) => {
    const order = await Order.findById(orderId);
    if (!order) throw new ApiError(404, "Order not found");
    if (!order.trackingNumber) throw new ApiError(409, "This order hasn't been booked with a courier yet");
    return { order, provider: requireProvider(getProvider(order.courierProvider)) };
};

export const getAirwayBill = async (orderId) => {
    const { order, provider } = await getBookedOrder(orderId);
    const pdf = await provider.getLabel(order.trackingNumber).catch((error) => { throw toApiError(error); });
    // PostEx can answer with an error message instead of the file
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
        console.error(`${provider.label} sent no PDF for ${order.trackingNumber}`);
        throw new ApiError(502, `${provider.label} couldn't create the label. Please try again later.`);
    }
    return { trackingNumber: order.trackingNumber, pdf };
};

const isLater = (status, current) => ORDER_STATUSES.indexOf(status) > ORDER_STATUSES.indexOf(current);
const isFinal = (order) => ["Delivered", "Cancelled"].includes(order.status);

// The courier can only move an order forward: from Shipped to Out for
// Delivery to Delivered. Returned parcels are left for the store to decide on.
export const syncTracking = async (orderId) => {
    const { order, provider } = await getBookedOrder(orderId);
    const { status, courierStatus } = await provider.track(order.trackingNumber, order.courierStatus).catch((error) => { throw toApiError(error); });

    if (status && !isFinal(order) && isLater(status, order.status)) {
        const { order: updated } = await changeOrderStatus(order._id, status, (current) => {
            // It may have changed while the courier was asked
            if (isFinal(current) || !isLater(status, current.status)) throw new ApiError(409, "This order was just changed. Please try again.");
            current.courierStatus = courierStatus;
        });
        return { order: updated, statusChanged: true };
    }
    order.courierStatus = courierStatus;
    await order.save();
    return { order, statusChanged: false };
};
