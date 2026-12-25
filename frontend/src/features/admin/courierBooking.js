const BOOKABLE = ["Pending", "Confirmed", "Processing"];
const BOOKING_TIMEOUT_MS = 2 * 60 * 1000; // The same as in the backend's order.status.js

// What an admin can do with an order's courier booking
export const getCourierState = (order, now = Date.now()) => {
  if (order.trackingNumber) return "booked";
  if (!BOOKABLE.includes(order.status)) return "unavailable";
  if (order.paymentMethod === "ONLINE" && order.paymentStatus !== "paid") return "unpaid";
  if (order.fulfillment?.trackingNumber) return "manual";
  if (!order.courierBookingStartedAt) return "bookable";
  return now - new Date(order.courierBookingStartedAt) < BOOKING_TIMEOUT_MS ? "running" : "uncertain";
};

// Customers type their city freely, but couriers only know their own list
export const matchCity = (cities, city) =>
  cities.find((name) => name.toLowerCase() === String(city ?? "").trim().toLowerCase()) || "";

// What the courier collects at the door
export const getCollectedAmount = (order) => (order.paymentMethod === "COD" || !order.paymentMethod ? order.pricing.total : 0);
