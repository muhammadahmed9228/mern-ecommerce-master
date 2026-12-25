import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { Order, ORDER_STATUSES } from "../orders/order.model.js";
import { User } from "../auth/user.model.js";
import { NOT_DELETED, Product } from "../products/product.model.js";

export const getDashboardStats = asyncHandler(async (req, res) => {
    // Separate queries, because each of them can use an index
    const [counts, [delivered], recentOrders, customers, products] = await Promise.all([
        Promise.all(ORDER_STATUSES.map(async (status) => [status, await Order.countDocuments({ status })])),
        Order.aggregate([
            { $match: { status: "Delivered", paymentStatus: { $ne: "refunded" } } },
            { $group: { _id: null, revenue: { $sum: "$pricing.total" } } }
        ]),
        Order.find().select("orderNumber customerInfo.name pricing.total status createdAt").sort({ createdAt: -1 }).limit(5).lean(),
        User.countDocuments({ role: "customer" }),
        Product.countDocuments({ isDeleted: NOT_DELETED })
    ]);
    const countByStatus = Object.fromEntries(counts);

    const dashboardData = {
        stats: {
            revenue: delivered?.revenue || 0,
            customers,
            products,
            orders: {
                total: counts.reduce((total, [, count]) => total + count, 0),
                pending: countByStatus.Pending,
                processing: countByStatus.Processing,
                delivered: countByStatus.Delivered,
                cancelled: countByStatus.Cancelled
            }
        },
        recentOrders
    };

    return res.status(200).json(new ApiResponse(200, dashboardData, "Dashboard stats fetched successfully"));
});
